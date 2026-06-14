import Database from 'better-sqlite3';
import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';
import * as OrderModel from '../../models/OrderModel';
import * as QueueModel from '../../models/QueueModel';
import * as StatisticsModel from '../../models/StatisticsModel';
import * as StoreModel from '../../models/StoreModel';
import * as NotificationModel from '../../models/NotificationModel';
import type {
  OrderStatus,
  OrderResponse,
  DashboardResponse,
  StatisticsResponse,
  PaginationResponse,
  StoreResponse,
  CreateStoreRequest,
  UpdateStoreRequest,
  OrderItem,
} from '../../types/index';
import type { Order } from '../../models/OrderModel';
import type { Statistics } from '../../models/StatisticsModel';

function formatDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

function toOrderResponse(order: Order): OrderResponse {
  return {
    id: String(order.id),
    storeId: String(order.store_id),
    orderNo: order.order_no,
    customerName: order.customer_name,
    customerPhone: order.customer_phone || '',
    items: (order.items as OrderItem[]) || [],
    amount: order.amount || 0,
    status: order.status as OrderStatus,
    priority: order.priority === 2 ? 'vip' : order.priority === 1 ? 'priority' : 'normal',
    pickupNumber: order.pickup_number || '',
    queuePosition: order.queue_position || 0,
    estimatedWaitTime: order.estimated_wait_time || 0,
    timeSlot: order.time_slot ? String(order.time_slot) : undefined,
    callbackUrl: order.callback_url || undefined,
    createdAt: order.created_at ? new Date(order.created_at).toISOString() : new Date().toISOString(),
    calledAt: order.called_at ? new Date(order.called_at).toISOString() : undefined,
    arrivedAt: order.arrived_at ? new Date(order.arrived_at).toISOString() : undefined,
    completedAt: order.completed_at ? new Date(order.completed_at).toISOString() : undefined,
    cancelledAt: order.cancelled_at ? new Date(order.cancelled_at).toISOString() : undefined,
    expiredAt: order.expired_at ? new Date(order.expired_at).toISOString() : undefined,
  };
}

function toStoreResponse(store: StoreModel.Store): StoreResponse {
  return {
    id: String(store.id),
    name: store.name,
    address: store.address || '',
    status: store.status as 'open' | 'paused' | 'closed',
    capacity: store.capacity || 10,
    processingTime: store.processing_time || 5,
    createdAt: store.created_at ? new Date(store.created_at).toISOString() : new Date().toISOString(),
    updatedAt: store.updated_at ? new Date(store.updated_at).toISOString() : new Date().toISOString(),
  };
}

function toStatisticsResponse(stats: StatisticsModel.Statistics): StatisticsResponse {
  return {
    date: stats.date,
    storeId: String(stats.store_id),
    totalOrders: stats.total_orders || 0,
    completedOrders: stats.completed_orders || 0,
    cancelledOrders: stats.cancelled_orders || 0,
    expiredOrders: stats.expired_orders || 0,
    averageWaitTime: stats.avg_wait_time || 0,
    peakHour: stats.peak_hours ? JSON.stringify(stats.peak_hours) : undefined,
  };
}

let findByStoreAndStatusStmt: Database.Statement | null = null;
let countByStoreAndStatusStmt: Database.Statement | null = null;
let findAllStoresPagedStmt: Database.Statement | null = null;
let countStoresStmt: Database.Statement | null = null;
let findByStoreAndDateStmt: Database.Statement | null = null;
let findByStoreAndDateRangeStmt: Database.Statement | null = null;
let findOrdersByStoreAndDateStmt: Database.Statement | null = null;
let findQueueByStoreStmt: Database.Statement | null = null;
let findQueueByOrderIdStmt: Database.Statement | null = null;
let deleteQueueByOrderIdStmt: Database.Statement | null = null;
let findLastCalledByStoreStmt: Database.Statement | null = null;

function getFindByStoreAndStatusStmt(): Database.Statement {
  if (!findByStoreAndStatusStmt) {
    findByStoreAndStatusStmt = db.prepare(`
      SELECT * FROM orders 
      WHERE store_id = ? AND status = ? 
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `);
  }
  return findByStoreAndStatusStmt;
}

function getCountByStoreAndStatusStmt(): Database.Statement {
  if (!countByStoreAndStatusStmt) {
    countByStoreAndStatusStmt = db.prepare(`
      SELECT COUNT(*) as count FROM orders WHERE store_id = ? AND status = ?
    `);
  }
  return countByStoreAndStatusStmt;
}

function getFindAllStoresPagedStmt(): Database.Statement {
  if (!findAllStoresPagedStmt) {
    findAllStoresPagedStmt = db.prepare(`
      SELECT * FROM stores ORDER BY created_at DESC LIMIT ? OFFSET ?
    `);
  }
  return findAllStoresPagedStmt;
}

function getCountStoresStmt(): Database.Statement {
  if (!countStoresStmt) {
    countStoresStmt = db.prepare(`
      SELECT COUNT(*) as count FROM stores
    `);
  }
  return countStoresStmt;
}

function getFindByStoreAndDateStmt(): Database.Statement {
  if (!findByStoreAndDateStmt) {
    findByStoreAndDateStmt = db.prepare(`
      SELECT * FROM statistics WHERE store_id = ? AND date = ?
    `);
  }
  return findByStoreAndDateStmt;
}

function getFindByStoreAndDateRangeStmt(): Database.Statement {
  if (!findByStoreAndDateRangeStmt) {
    findByStoreAndDateRangeStmt = db.prepare(`
      SELECT * FROM statistics WHERE store_id = ? AND date >= ? AND date <= ? ORDER BY date ASC
    `);
  }
  return findByStoreAndDateRangeStmt;
}

function getFindOrdersByStoreAndDateStmt(): Database.Statement {
  if (!findOrdersByStoreAndDateStmt) {
    findOrdersByStoreAndDateStmt = db.prepare(`
      SELECT * FROM orders WHERE store_id = ? AND DATE(created_at) = ?
    `);
  }
  return findOrdersByStoreAndDateStmt;
}

function getFindQueueByStoreStmt(): Database.Statement {
  if (!findQueueByStoreStmt) {
    findQueueByStoreStmt = db.prepare(`
      SELECT * FROM queue_entries WHERE store_id = ? ORDER BY position ASC
    `);
  }
  return findQueueByStoreStmt;
}

function getFindQueueByOrderIdStmt(): Database.Statement {
  if (!findQueueByOrderIdStmt) {
    findQueueByOrderIdStmt = db.prepare(`
      SELECT * FROM queue_entries WHERE order_id = ?
    `);
  }
  return findQueueByOrderIdStmt;
}

function getDeleteQueueByOrderIdStmt(): Database.Statement {
  if (!deleteQueueByOrderIdStmt) {
    deleteQueueByOrderIdStmt = db.prepare(`
      DELETE FROM queue_entries WHERE order_id = ?
    `);
  }
  return deleteQueueByOrderIdStmt;
}

function getFindLastCalledByStoreStmt(): Database.Statement {
  if (!findLastCalledByStoreStmt) {
    findLastCalledByStoreStmt = db.prepare(`
      SELECT o.pickup_number 
      FROM orders o 
      WHERE o.store_id = ? AND o.status IN ('called', 'arrived') 
      ORDER BY o.called_at DESC 
      LIMIT 1
    `);
  }
  return findLastCalledByStoreStmt;
}

export async function verifyOrder(orderId: number): Promise<OrderResponse> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, '订单不存在', 'ORDER_NOT_FOUND');
  }

  if (order.status !== 'called' && order.status !== 'arrived') {
    throw new AppError(400, '订单状态不正确，只能核销已叫号或已到达的订单', 'INVALID_ORDER_STATUS');
  }

  const now = new Date();
  const completedAt = now.toISOString();

  const updatedOrder = OrderModel.update(orderId, {
    status: 'completed',
    completed_at: completedAt,
  });

  if (!updatedOrder) {
    throw new AppError(500, '订单更新失败', 'ORDER_UPDATE_FAILED');
  }

  const queueEntry = getFindQueueByOrderIdStmt().get(orderId) as QueueModel.QueueEntry | undefined;
  if (queueEntry) {
    getDeleteQueueByOrderIdStmt().run(orderId);
  }

  const date = formatDate(now);
  await updateDailyStats(order.store_id, date, {
    completed_orders: 1,
  });

  const hour = now.getHours();
  recordPeakHour(order.store_id, hour);

  NotificationModel.create({
    order_id: orderId,
    type: 'completed',
    content: `您的订单 ${order.order_no} 已完成核销`,
    recipient: order.customer_phone || '',
    status: 'sent',
  });

  if (order.callback_url) {
    try {
      fetch(order.callback_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          status: 'completed',
          completedAt,
        }),
      }).catch((err) => {
        logger.warn('回调请求失败', { url: order.callback_url, error: err.message });
      });
    } catch (err) {
      logger.warn('回调触发失败', { url: order.callback_url, error: (err as Error).message });
    }
  }

  logger.info('订单核销成功', { orderId, storeId: order.store_id });

  return toOrderResponse(updatedOrder);
}

export async function getStoreDashboard(storeId: number, date?: string): Promise<DashboardResponse> {
  const targetDate = date || formatDate(new Date());

  let stats = getFindByStoreAndDateStmt().get(storeId, targetDate) as StatisticsModel.Statistics | undefined;
  if (stats) stats = parseStatsRow(stats);

  const orders = getFindOrdersByStoreAndDateStmt().all(storeId, targetDate) as Order[];

  const totalOrders = orders.length;
  const completedOrders = orders.filter((o) => o.status === 'completed').length;
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled').length;
  const expiredOrders = orders.filter((o) => o.status === 'expired').length;

  const completedWithWaitTime = orders.filter(
    (o) => o.status === 'completed' && o.called_at && o.completed_at
  );
  let avgWaitTime = 0;
  if (completedWithWaitTime.length > 0) {
    const totalWait = completedWithWaitTime.reduce((sum, o) => {
      const called = new Date(o.called_at!).getTime();
      const completed = new Date(o.completed_at!).getTime();
      return sum + (completed - called) / 60000;
    }, 0);
    avgWaitTime = Math.round((totalWait / completedWithWaitTime.length) * 100) / 100;
  }

  const queueEntries = getFindQueueByStoreStmt().all(storeId) as QueueModel.QueueEntry[];
  const currentQueueLength = queueEntries.length;

  const lastCalled = getFindLastCalledByStoreStmt().get(storeId) as { pickup_number: string } | undefined;
  const currentCalledNumber = lastCalled?.pickup_number;

  const peakHoursData = stats?.peak_hours as Record<string, number> | undefined;
  const peakHours: { hour: string; count: number }[] = [];
  if (peakHoursData) {
    for (let h = 0; h < 24; h++) {
      const hourKey = String(h).padStart(2, '0');
      peakHours.push({
        hour: `${hourKey}:00`,
        count: peakHoursData[h] || 0,
      });
    }
  } else {
    for (let h = 0; h < 24; h++) {
      const hourKey = String(h).padStart(2, '0');
      peakHours.push({
        hour: `${hourKey}:00`,
        count: 0,
      });
    }
  }

  const statusCounts: Record<string, number> = {
    pending: 0,
    queued: 0,
    called: 0,
    arrived: 0,
    completed: 0,
    cancelled: 0,
    expired: 0,
  };
  orders.forEach((o) => {
    if (o.status) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    }
  });
  const statusDistribution = Object.entries(statusCounts).map(([status, count]) => ({
    status,
    count,
  }));

  return {
    date: targetDate,
    totalOrders,
    completedOrders,
    cancelledOrders,
    expiredOrders,
    avgWaitTime,
    currentQueueLength,
    currentCalledNumber,
    peakHours,
    statusDistribution,
  };
}

export async function getStatistics(
  storeId: number,
  startDate: string,
  endDate: string
): Promise<StatisticsResponse[]> {
  const statsList = getFindByStoreAndDateRangeStmt().all(storeId, startDate, endDate) as StatisticsModel.Statistics[];

  return statsList.map((row) => parseStatsRow(row)).map(toStatisticsResponse);
}

function parseStatsRow(row: StatisticsModel.Statistics): StatisticsModel.Statistics {
  if (row && row.peak_hours && typeof row.peak_hours === 'string') {
    row.peak_hours = JSON.parse(row.peak_hours);
  }
  return row;
}

export function recordPeakHour(storeId: number, hour: number): void {
  const date = formatDate(new Date());
  let stats = getFindByStoreAndDateStmt().get(storeId, date) as StatisticsModel.Statistics | undefined;
  if (stats) stats = parseStatsRow(stats);

  let peakHours: Record<string, number> = {};
  if (stats?.peak_hours) {
    peakHours = stats.peak_hours as Record<string, number>;
  }

  peakHours[hour] = (peakHours[hour] || 0) + 1;

  if (stats) {
    StatisticsModel.update(stats.id!, {
      peak_hours: peakHours,
    });
  } else {
    StatisticsModel.create({
      store_id: storeId,
      date,
      total_orders: 0,
      completed_orders: 0,
      cancelled_orders: 0,
      expired_orders: 0,
      avg_wait_time: 0,
      peak_hours: peakHours,
    });
  }
}

export async function updateDailyStats(
  storeId: number,
  date: string,
  updates: Partial<Statistics>
): Promise<void> {
  let stats = getFindByStoreAndDateStmt().get(storeId, date) as StatisticsModel.Statistics | undefined;
  if (stats) stats = parseStatsRow(stats);

  if (stats) {
    const mergedUpdates: Partial<Statistics> = {};
    if (updates.total_orders !== undefined) {
      mergedUpdates.total_orders = (stats.total_orders || 0) + updates.total_orders;
    }
    if (updates.completed_orders !== undefined) {
      mergedUpdates.completed_orders = (stats.completed_orders || 0) + updates.completed_orders;
    }
    if (updates.cancelled_orders !== undefined) {
      mergedUpdates.cancelled_orders = (stats.cancelled_orders || 0) + updates.cancelled_orders;
    }
    if (updates.expired_orders !== undefined) {
      mergedUpdates.expired_orders = (stats.expired_orders || 0) + updates.expired_orders;
    }
    if (updates.avg_wait_time !== undefined) {
      mergedUpdates.avg_wait_time = updates.avg_wait_time;
    }
    if (updates.peak_hours !== undefined) {
      mergedUpdates.peak_hours = updates.peak_hours;
    }
    StatisticsModel.update(stats.id!, mergedUpdates);
  } else {
    StatisticsModel.create({
      store_id: storeId,
      date,
      total_orders: updates.total_orders || 0,
      completed_orders: updates.completed_orders || 0,
      cancelled_orders: updates.cancelled_orders || 0,
      expired_orders: updates.expired_orders || 0,
      avg_wait_time: updates.avg_wait_time || 0,
      peak_hours: updates.peak_hours || {},
    });
  }
}

export async function getOrdersByStatus(
  storeId: number,
  status: OrderStatus,
  page = 1,
  pageSize = 10
): Promise<PaginationResponse<OrderResponse>> {
  const offset = (page - 1) * pageSize;

  const countResult = getCountByStoreAndStatusStmt().get(storeId, status) as { count: number };
  const total = countResult.count;

  const orders = getFindByStoreAndStatusStmt().all(storeId, status, pageSize, offset) as Order[];

  const totalPages = Math.ceil(total / pageSize);

  return {
    data: orders.map(toOrderResponse),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getStoreList(
  page = 1,
  pageSize = 10
): Promise<PaginationResponse<StoreResponse>> {
  const offset = (page - 1) * pageSize;

  const countResult = getCountStoresStmt().get() as { count: number };
  const total = countResult.count;

  const stores = getFindAllStoresPagedStmt().all(pageSize, offset) as StoreModel.Store[];

  const totalPages = Math.ceil(total / pageSize);

  return {
    data: stores.map(toStoreResponse),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function createStore(data: CreateStoreRequest): Promise<StoreResponse> {
  const store = StoreModel.create({
    name: data.name,
    address: data.address,
    capacity: data.capacity,
    processing_time: data.processingTime,
    status: 'open',
  });

  logger.info('门店创建成功', { storeId: store.id, name: store.name });

  return toStoreResponse(store);
}

export async function updateStore(
  storeId: number,
  data: UpdateStoreRequest
): Promise<StoreResponse> {
  const existing = StoreModel.findById(storeId);
  if (!existing) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  const updateData: Partial<StoreModel.Store> = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.address !== undefined) updateData.address = data.address;
  if (data.status !== undefined) updateData.status = data.status;
  if (data.capacity !== undefined) updateData.capacity = data.capacity;
  if (data.processingTime !== undefined) updateData.processing_time = data.processingTime;

  const updated = StoreModel.update(storeId, updateData);
  if (!updated) {
    throw new AppError(500, '门店更新失败', 'STORE_UPDATE_FAILED');
  }

  logger.info('门店更新成功', { storeId });

  return toStoreResponse(updated);
}

export default {
  verifyOrder,
  getStoreDashboard,
  getStatistics,
  recordPeakHour,
  updateDailyStats,
  getOrdersByStatus,
  getStoreList,
  createStore,
  updateStore,
};
