import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';
import { generatePickupNumber } from '../../utils/pickupNumber';
import { calculateWaitTime } from '../../utils/queueCalculator';
import StoreModel from '../../models/StoreModel';
import OrderModel, { Order } from '../../models/OrderModel';
import QueueModel from '../../models/QueueModel';
import NotificationModel from '../../models/NotificationModel';
import { updateDailyStats, recordPeakHour } from '../../modules/operation/operation.service';
import queueService from '../../modules/queue/queue.service';
import {
  CreateOrderRequest,
  OrderResponse,
  OrderProgressResponse,
  TimeSlotData,
  OrderStatus,
  OrderPriority,
  OrderItem,
} from '../../types';

interface OrderSequence {
  current: number;
  lastResetDate: string;
}

const orderSequenceStore = new Map<string, OrderSequence>();

function getOrderDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

function getStorePrefix(storeId: number): string {
  const prefixMap: Record<number, string> = {
    1: 'A',
    2: 'B',
    3: 'C',
    4: 'D',
    5: 'E',
  };
  return prefixMap[storeId] || 'A';
}

function generateOrderNo(): string {
  const dateKey = getOrderDateKey();
  const sequenceData = orderSequenceStore.get(dateKey);

  if (!sequenceData || sequenceData.lastResetDate !== dateKey) {
    orderSequenceStore.set(dateKey, {
      current: 1,
      lastResetDate: dateKey,
    });
  } else {
    sequenceData.current += 1;
  }

  const current = orderSequenceStore.get(dateKey)!.current;
  const sequence = String(current).padStart(5, '0');
  return `ORD-${dateKey}-${sequence}`;
}

function getPriorityValue(priority?: OrderPriority): number {
  const priorityMap: Record<OrderPriority, number> = {
    normal: 0,
    priority: 1,
    vip: 2,
  };
  return priorityMap[priority || 'normal'];
}

function getPriorityFromValue(value: number): OrderPriority {
  const priorityMap: Record<number, OrderPriority> = {
    0: 'normal',
    1: 'priority',
    2: 'vip',
  };
  return priorityMap[value] || 'normal';
}

function convertToOrderResponse(order: Order): OrderResponse {
  return {
    id: String(order.id!),
    storeId: String(order.store_id),
    orderNo: order.order_no,
    customerName: order.customer_name,
    customerPhone: order.customer_phone || '',
    items: (order.items as OrderItem[]) || [],
    amount: order.amount || 0,
    status: order.status as OrderStatus,
    priority: getPriorityFromValue(order.priority || 0),
    pickupNumber: order.pickup_number || '',
    queuePosition: order.queue_position || 0,
    estimatedWaitTime: order.estimated_wait_time || 0,
    timeSlot: order.time_slot ? String(order.time_slot) : undefined,
    callbackUrl: order.callback_url || undefined,
    createdAt: order.created_at || new Date().toISOString(),
    calledAt: order.called_at || undefined,
    arrivedAt: order.arrived_at || undefined,
    completedAt: order.completed_at || undefined,
    cancelledAt: order.cancelled_at || undefined,
    expiredAt: order.expired_at || undefined,
  };
}

async function sendCallback(callbackUrl: string, data: unknown): Promise<void> {
  try {
    await fetch(callbackUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    logger.info('回调通知已发送', { callbackUrl });
  } catch (error) {
    logger.error('回调通知发送失败', { callbackUrl, error });
  }
}

function createNotification(
  orderId: number,
  type: string,
  content: string,
  recipient: string
): void {
  NotificationModel.create({
    order_id: orderId,
    type,
    content,
    recipient,
    status: 'sent',
  });
}

export async function createOrder(req: CreateOrderRequest): Promise<OrderResponse> {
  const storeId = parseInt(req.storeId, 10);

  const store = StoreModel.findById(storeId);
  if (!store) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  if (store.status !== 'open') {
    throw new AppError(400, '门店未营业', 'STORE_CLOSED');
  }

  const orderNo = generateOrderNo();
  const storePrefix = getStorePrefix(storeId);
  const pickupNumber = generatePickupNumber(storePrefix);
  const priorityValue = getPriorityValue(req.priority);

  const order = OrderModel.create({
    store_id: storeId,
    order_no: orderNo,
    customer_name: req.customerName,
    customer_phone: req.customerPhone,
    items: req.items,
    amount: req.amount,
    status: 'queued',
    priority: priorityValue,
    pickup_number: pickupNumber,
    queue_position: 0,
    estimated_wait_time: 0,
    time_slot: req.timeSlot,
    callback_url: req.callbackUrl,
  });

  const queueEntry = queueService.addToQueue(storeId, order.id!, priorityValue);

  const processingTime = store.processing_time || 5;
  const waitResult = calculateWaitTime({
    queuePosition: queueEntry.position,
    processingTimePerItem: processingTime * 60,
    concurrentHandlers: Math.max(1, Math.floor((store.capacity || 10) / 2)),
  });

  const updatedOrder = OrderModel.update(order.id!, {
    queue_position: queueEntry.position,
    estimated_wait_time: waitResult.estimatedWaitMinutes,
  })!;

  createNotification(
    order.id!,
    'queue_updated',
    `您的订单已创建，取件号：${pickupNumber}，队列位置：${queueEntry.position}，预计等待：${waitResult.formattedWaitTime}`,
    req.customerPhone
  );

  if (req.callbackUrl) {
    const response = convertToOrderResponse(updatedOrder);
    setImmediate(() => sendCallback(req.callbackUrl!, response));
  }

  const today = new Date().toISOString().split('T')[0];
  updateDailyStats(storeId, today, {
    total_orders: 1,
  });
  recordPeakHour(storeId, new Date().getHours());

  logger.info('订单创建成功', { orderId: order.id, orderNo, pickupNumber });

  return convertToOrderResponse(updatedOrder);
}

export async function queryProgress(orderId: number): Promise<OrderProgressResponse> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, '订单不存在', 'ORDER_NOT_FOUND');
  }

  const queueEntry = QueueModel.findByOrderId(orderId);
  const waitingEntries = QueueModel.findWaitingByStoreId(order.store_id);

  const currentPosition = queueEntry && queueEntry.status === 'waiting'
    ? waitingEntries.findIndex(e => e.id === queueEntry.id) + 1
    : 0;

  const aheadCount = Math.max(0, currentPosition - 1);

  const store = StoreModel.findById(order.store_id);
  const processingTime = store?.processing_time || 5;
  const concurrentHandlers = store ? Math.max(1, Math.floor((store.capacity || 10) / 2)) : 1;

  const waitResult = calculateWaitTime({
    queuePosition: currentPosition,
    processingTimePerItem: processingTime * 60,
    concurrentHandlers,
  });

  if (queueEntry && queueEntry.status === 'waiting') {
    OrderModel.update(orderId, {
      queue_position: currentPosition,
      estimated_wait_time: waitResult.estimatedWaitMinutes,
    });
  }

  logger.info('查询订单进度', { orderId, currentPosition, aheadCount });

  return {
    orderId: String(order.id!),
    orderNo: order.order_no,
    status: order.status as OrderStatus,
    pickupNumber: order.pickup_number || '',
    queuePosition: currentPosition,
    estimatedWaitTime: waitResult.estimatedWaitMinutes,
    aheadCount,
    formattedWaitTime: waitResult.formattedWaitTime,
  };
}

export async function rescheduleOrder(
  orderId: number,
  timeSlot: TimeSlotData
): Promise<OrderResponse> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, '订单不存在', 'ORDER_NOT_FOUND');
  }

  if (order.status === 'completed' || order.status === 'cancelled' || order.status === 'expired') {
    throw new AppError(400, '订单状态不允许重新安排', 'INVALID_ORDER_STATUS');
  }

  const queueEntry = QueueModel.findByOrderId(orderId);
  if (queueEntry && queueEntry.status === 'waiting') {
    QueueModel.removeByOrderId(orderId);
    QueueModel.updatePositionsAfter(order.store_id, queueEntry.position);
  }

  const updatedOrder = OrderModel.update(orderId, {
    time_slot: timeSlot,
    status: 'queued',
  });

  if (!updatedOrder) {
    throw new AppError(500, '更新订单失败', 'ORDER_UPDATE_FAILED');
  }

  const waitingCount = QueueModel.countWaitingByStoreId(order.store_id);
  const newPosition = waitingCount + 1;

  const store = StoreModel.findById(order.store_id);
  const processingTime = store?.processing_time || 5;
  const concurrentHandlers = store ? Math.max(1, Math.floor((store.capacity || 10) / 2)) : 1;
  const waitResult = calculateWaitTime({
    queuePosition: newPosition,
    processingTimePerItem: processingTime * 60,
    concurrentHandlers,
  });

  OrderModel.update(orderId, {
    queue_position: newPosition,
    estimated_wait_time: waitResult.estimatedWaitMinutes,
  });

  QueueModel.create({
    store_id: order.store_id,
    order_id: orderId,
    pickup_number: order.pickup_number || '',
    priority: order.priority || 0,
    position: newPosition,
    status: 'waiting',
  });

  createNotification(
    orderId,
    'rescheduled',
    `您的订单已重新安排到 ${timeSlot.date} ${timeSlot.startTime}-${timeSlot.endTime}，新队列位置：${newPosition}`,
    order.customer_phone || ''
  );

  if (order.callback_url) {
    const response = convertToOrderResponse({ ...updatedOrder, queue_position: newPosition, estimated_wait_time: waitResult.estimatedWaitMinutes });
    setImmediate(() => sendCallback(order.callback_url!, response));
  }

  logger.info('订单重新安排成功', { orderId, newPosition, timeSlot });

  return convertToOrderResponse({ ...updatedOrder, queue_position: newPosition, estimated_wait_time: waitResult.estimatedWaitMinutes });
}

export async function cancelOrder(
  orderId: number,
  reason: string
): Promise<{ success: boolean }> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, '订单不存在', 'ORDER_NOT_FOUND');
  }

  if (order.status === 'completed' || order.status === 'cancelled' || order.status === 'expired') {
    throw new AppError(400, '订单状态不允许取消', 'INVALID_ORDER_STATUS');
  }

  const queueEntry = QueueModel.findByOrderId(orderId);
  if (queueEntry && queueEntry.status === 'waiting') {
    QueueModel.removeByOrderId(orderId);
    QueueModel.updatePositionsAfter(order.store_id, queueEntry.position);
  }

  OrderModel.update(orderId, {
    status: 'cancelled',
    cancelled_at: new Date().toISOString(),
  });

  createNotification(
    orderId,
    'cancelled',
    `您的订单已取消，原因：${reason}`,
    order.customer_phone || ''
  );

  if (order.callback_url) {
    setImmediate(() => sendCallback(order.callback_url!, {
      orderId: String(orderId),
      status: 'cancelled',
      reason,
    }));
  }

  logger.info('订单取消成功', { orderId, reason });

  return { success: true };
}

export default {
  createOrder,
  queryProgress,
  rescheduleOrder,
  cancelOrder,
};
