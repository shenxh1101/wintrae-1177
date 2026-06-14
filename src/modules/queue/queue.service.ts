import Database from 'better-sqlite3';
import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';
import { calculateWaitTime } from '../../utils/queueCalculator';
import queueModel, { QueueEntry as DbQueueEntry } from '../../models/QueueModel';
import orderModel, { Order as DbOrder } from '../../models/OrderModel';
import storeModel, { Store as DbStore } from '../../models/StoreModel';
import notificationModel from '../../models/NotificationModel';
import type { QueueEntryResponse, QueueStatusResponse } from '../../types';
import axios from 'axios';

const CALL_TIMEOUT_MINUTES = 15;

interface QueueEntry extends DbQueueEntry {
  id: number;
}

interface Order extends DbOrder {
  id: number;
}

interface Store extends DbStore {
  id: number;
}

let findWaitingByStoreStmt: Database.Statement | null = null;
let findByOrderIdStmt: Database.Statement | null = null;
let findFirstWaitingStmt: Database.Statement | null = null;
let countWaitingByStoreStmt: Database.Statement | null = null;
let findCalledByStoreStmt: Database.Statement | null = null;
let countCalledTodayStmt: Database.Statement | null = null;
let findExpiredCalledStmt: Database.Statement | null = null;

function getFindWaitingByStoreStmt(): Database.Statement {
  if (!findWaitingByStoreStmt) {
    findWaitingByStoreStmt = db.prepare(`
      SELECT * FROM queue_entries 
      WHERE store_id = ? AND status = 'waiting'
      ORDER BY priority DESC, created_at ASC
    `);
  }
  return findWaitingByStoreStmt;
}

function getFindByOrderIdStmt(): Database.Statement {
  if (!findByOrderIdStmt) {
    findByOrderIdStmt = db.prepare(`
      SELECT * FROM queue_entries WHERE order_id = ?
    `);
  }
  return findByOrderIdStmt;
}

function getFindFirstWaitingStmt(): Database.Statement {
  if (!findFirstWaitingStmt) {
    findFirstWaitingStmt = db.prepare(`
      SELECT * FROM queue_entries 
      WHERE store_id = ? AND status = 'waiting'
      ORDER BY priority DESC, created_at ASC
      LIMIT 1
    `);
  }
  return findFirstWaitingStmt;
}

function getCountWaitingByStoreStmt(): Database.Statement {
  if (!countWaitingByStoreStmt) {
    countWaitingByStoreStmt = db.prepare(`
      SELECT COUNT(*) as count FROM queue_entries 
      WHERE store_id = ? AND status = 'waiting'
    `);
  }
  return countWaitingByStoreStmt;
}

function getFindCalledByStoreStmt(): Database.Statement {
  if (!findCalledByStoreStmt) {
    findCalledByStoreStmt = db.prepare(`
      SELECT * FROM queue_entries 
      WHERE store_id = ? AND status = 'called'
      ORDER BY called_at DESC
      LIMIT 1
    `);
  }
  return findCalledByStoreStmt;
}

function getCountCalledTodayStmt(): Database.Statement {
  if (!countCalledTodayStmt) {
    countCalledTodayStmt = db.prepare(`
      SELECT COUNT(*) as count FROM queue_entries 
      WHERE store_id = ? AND status = 'called'
        AND DATE(called_at) = DATE('now')
    `);
  }
  return countCalledTodayStmt;
}

function getFindExpiredCalledStmt(): Database.Statement {
  if (!findExpiredCalledStmt) {
    findExpiredCalledStmt = db.prepare(`
      SELECT * FROM queue_entries 
      WHERE status = 'called'
        AND called_at < DATETIME('now', '-' || ? || ' minutes')
    `);
  }
  return findExpiredCalledStmt;
}

function toQueueEntryResponse(entry: DbQueueEntry): QueueEntryResponse {
  return {
    id: String(entry.id!),
    storeId: String(entry.store_id),
    orderId: String(entry.order_id),
    pickupNumber: entry.pickup_number,
    priority: entry.priority === 2 ? 'vip' : entry.priority === 1 ? 'priority' : 'normal',
    position: entry.position,
    status: entry.status as any,
    createdAt: entry.created_at ? new Date(entry.created_at).toISOString() : new Date().toISOString(),
    calledAt: entry.called_at ? new Date(entry.called_at).toISOString() : undefined,
  };
}

async function sendNotification(orderId: number, type: string, content: string, recipient?: string): Promise<void> {
  try {
    notificationModel.create({
      order_id: orderId,
      type,
      content,
      recipient: recipient || undefined,
      status: 'sent',
    });
    logger.info('通知已发送', { orderId, type, content });
  } catch (err) {
    logger.error('发送通知失败', { orderId, type, error: err });
  }
}

async function triggerCallback(callbackUrl: string, payload: Record<string, unknown>): Promise<void> {
  try {
    await axios.post(callbackUrl, payload, { timeout: 5000 });
    logger.info('回调已触发', { callbackUrl, payload });
  } catch (err) {
    logger.error('触发回调失败', { callbackUrl, error: err });
  }
}

function addToQueue(storeId: number, orderId: number, priority: number): QueueEntry {
  const store = storeModel.findById(storeId);
  if (!store) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  const order = orderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, '订单不存在', 'ORDER_NOT_FOUND');
  }

  const existing = getFindByOrderIdStmt().get(orderId) as DbQueueEntry | undefined;
  if (existing && existing.status === 'waiting') {
    throw new AppError(400, '订单已在队列中', 'ORDER_ALREADY_IN_QUEUE');
  }

  const waitingEntries = getFindWaitingByStoreStmt().all(storeId) as DbQueueEntry[];
  
  let insertPosition = 1;
  for (const entry of waitingEntries) {
    const entryPriority = entry.priority ?? 0;
    if (priority > entryPriority) {
      break;
    }
    insertPosition++;
  }

  const priorityValue = priority >= 2 ? 2 : priority <= 0 ? 0 : priority;

  const newEntry = queueModel.create({
    store_id: storeId,
    order_id: orderId,
    pickup_number: order.pickup_number || `A${Date.now()}`,
    priority: priorityValue,
    position: insertPosition,
    status: 'waiting',
  }) as QueueEntry;

  orderModel.update(orderId, {
    status: 'queued',
    queue_position: insertPosition,
  });

  updatePositions(storeId);

  sendNotification(
    orderId,
    'queue_updated',
    `您已加入排队，当前位置：${insertPosition}`,
    order.customer_phone
  );

  if (order.callback_url) {
    triggerCallback(order.callback_url, {
      orderId,
      status: 'queued',
      position: insertPosition,
      event: 'queue_updated',
    });
  }

  return newEntry;
}

function callNext(storeId: number): QueueEntry | null {
  const store = storeModel.findById(storeId);
  if (!store) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  if (store.status === 'paused') {
    throw new AppError(400, '门店已暂停服务', 'STORE_PAUSED');
  }

  const entry = getFindFirstWaitingStmt().get(storeId) as QueueEntry | undefined;
  if (!entry) {
    return null;
  }

  const calledAt = new Date().toISOString();
  
  queueModel.update(entry.id!, {
    status: 'called',
    called_at: calledAt,
  });

  orderModel.update(entry.order_id, {
    status: 'called',
    called_at: calledAt,
  });

  const order = orderModel.findById(entry.order_id) as Order;

  sendNotification(
    entry.order_id,
    'your_turn',
    `请取餐！您的取餐号：${entry.pickup_number}`,
    order?.customer_phone
  );

  if (order?.callback_url) {
    triggerCallback(order.callback_url, {
      orderId: entry.order_id,
      status: 'called',
      pickupNumber: entry.pickup_number,
      calledAt,
      event: 'your_turn',
    });
  }

  updatePositions(storeId);

  return { ...entry, status: 'called', called_at: calledAt } as QueueEntry;
}

function removeFromQueue(orderId: number): boolean {
  const entry = getFindByOrderIdStmt().get(orderId) as QueueEntry | undefined;
  if (!entry) {
    return false;
  }

  const storeId = entry.store_id;
  
  queueModel.remove(entry.id!);

  orderModel.update(orderId, {
    status: 'cancelled',
    queue_position: undefined,
  });

  updatePositions(storeId);

  const order = orderModel.findById(orderId);
  if (order?.callback_url) {
    triggerCallback(order.callback_url, {
      orderId,
      status: 'cancelled',
      event: 'cancelled',
    });
  }

  return true;
}

function updatePositions(storeId: number): void {
  const entries = getFindWaitingByStoreStmt().all(storeId) as QueueEntry[];
  
  entries.forEach((entry, index) => {
    const newPosition = index + 1;
    if (entry.position !== newPosition) {
      queueModel.update(entry.id!, { position: newPosition });
      orderModel.update(entry.order_id, { queue_position: newPosition });
    }
  });
}

function setStorePause(storeId: number, paused: boolean, reason?: string): Store {
  const store = storeModel.findById(storeId);
  if (!store) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  const newStatus = paused ? 'paused' : 'open';
  
  const updatedStore = storeModel.update(storeId, {
    status: newStatus,
  }) as Store;

  if (paused) {
    const waitingEntries = getFindWaitingByStoreStmt().all(storeId) as QueueEntry[];
    
    for (const entry of waitingEntries) {
      const order = orderModel.findById(entry.order_id);
      
      sendNotification(
        entry.order_id,
        'rescheduled',
        `门店暂时暂停服务${reason ? `：${reason}` : ''}，请稍后等待通知`,
        order?.customer_phone
      );

      if (order?.callback_url) {
        triggerCallback(order.callback_url, {
          orderId: entry.order_id,
          status: 'queued',
          storeStatus: 'paused',
          reason,
          event: 'store_paused',
        });
      }
    }
  } else {
    const waitingEntries = getFindWaitingByStoreStmt().all(storeId) as QueueEntry[];
    
    for (const entry of waitingEntries) {
      const order = orderModel.findById(entry.order_id);
      
      sendNotification(
        entry.order_id,
        'queue_updated',
        '门店已恢复服务，正在继续处理订单',
        order?.customer_phone
      );

      if (order?.callback_url) {
        triggerCallback(order.callback_url, {
          orderId: entry.order_id,
          status: 'queued',
          storeStatus: 'open',
          event: 'store_resumed',
        });
      }
    }
  }

  return updatedStore;
}

function processTimeouts(): number {
  const expiredEntries = getFindExpiredCalledStmt().all(CALL_TIMEOUT_MINUTES) as QueueEntry[];
  const expiredAt = new Date().toISOString();

  for (const entry of expiredEntries) {
    queueModel.remove(entry.id!);

    orderModel.update(entry.order_id, {
      status: 'expired',
      expired_at: expiredAt,
    });

    const order = orderModel.findById(entry.order_id);

    sendNotification(
      entry.order_id,
      'expired',
      `您的订单已超时（${CALL_TIMEOUT_MINUTES}分钟未取餐），已自动取消`,
      order?.customer_phone
    );

    if (order?.callback_url) {
      triggerCallback(order.callback_url, {
        orderId: entry.order_id,
        status: 'expired',
        pickupNumber: entry.pickup_number,
        expiredAt,
        event: 'expired',
      });
    }
  }

  return expiredEntries.length;
}

function getQueueStatus(storeId: number): QueueStatusResponse {
  const store = storeModel.findById(storeId);
  if (!store) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  const waitingCountResult = getCountWaitingByStoreStmt().get(storeId) as { count: number };
  const totalWaiting = waitingCountResult.count;

  const calledTodayResult = getCountCalledTodayStmt().get(storeId) as { count: number };
  const calledToday = calledTodayResult.count;

  const currentCalled = getFindCalledByStoreStmt().get(storeId) as QueueEntry | undefined;

  const waitingEntries = getFindWaitingByStoreStmt().all(storeId) as QueueEntry[];

  let avgWaitTime = 0;
  if (totalWaiting > 0) {
    const processingTime = (store.processing_time || 5) * 60;
    const midPosition = Math.ceil(totalWaiting / 2);
    const calcResult = calculateWaitTime({
      queuePosition: midPosition,
      processingTimePerItem: processingTime,
      concurrentHandlers: 1,
    });
    avgWaitTime = calcResult.estimatedWaitMinutes;
  }

  const entries = waitingEntries.map(toQueueEntryResponse);

  return {
    storeId: String(storeId),
    storeName: store.name,
    currentQueueLength: totalWaiting,
    averageWaitTime: avgWaitTime,
    nextPickupNumber: currentCalled?.pickup_number,
    entries,
  };
}

export {
  addToQueue,
  callNext,
  removeFromQueue,
  updatePositions,
  setStorePause,
  processTimeouts,
  getQueueStatus,
  toQueueEntryResponse,
  CALL_TIMEOUT_MINUTES,
};

export default {
  addToQueue,
  callNext,
  removeFromQueue,
  updatePositions,
  setStorePause,
  processTimeouts,
  getQueueStatus,
};
