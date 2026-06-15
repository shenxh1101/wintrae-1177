import Database from 'better-sqlite3';
import axios from 'axios';
import { NotificationType, NotificationChannel, NotificationFilterParams, CallbackLogResponse, PaginationResponse } from '../../types';
import NotificationModel, { NotificationLog } from '../../models/NotificationModel';
import CallbackLogModel, { CallbackLog } from '../../models/CallbackLogModel';
import OrderModel from '../../models/OrderModel';
import StoreModel from '../../models/StoreModel';
import { logger } from '../../utils/logger';
import { db } from '../../config/database';

let findByOrderIdStmt: Database.Statement | null = null;
let findByStoreIdAndDateStmt: Database.Statement | null = null;
let findByStoreIdStmt: Database.Statement | null = null;

function getFindByOrderIdStmt(): Database.Statement {
  if (!findByOrderIdStmt) {
    findByOrderIdStmt = db.prepare(`
      SELECT * FROM notification_logs 
      WHERE order_id = ? 
      ORDER BY sent_at DESC 
      LIMIT ?
    `);
  }
  return findByOrderIdStmt;
}

function getFindByStoreIdAndDateStmt(): Database.Statement {
  if (!findByStoreIdAndDateStmt) {
    findByStoreIdAndDateStmt = db.prepare(`
      SELECT nl.* 
      FROM notification_logs nl
      JOIN orders o ON nl.order_id = o.id
      WHERE o.store_id = ? AND DATE(nl.sent_at) = ?
      ORDER BY nl.sent_at DESC
    `);
  }
  return findByStoreIdAndDateStmt;
}

function getFindByStoreIdStmt(): Database.Statement {
  if (!findByStoreIdStmt) {
    findByStoreIdStmt = db.prepare(`
      SELECT nl.* 
      FROM notification_logs nl
      JOIN orders o ON nl.order_id = o.id
      WHERE o.store_id = ?
      ORDER BY nl.sent_at DESC
    `);
  }
  return findByStoreIdStmt;
}

function generateMessage(
  type: NotificationType,
  data: {
    pickupNumber?: string;
    storeName?: string;
    newTimeSlot?: string;
    reason?: string;
  }
): string {
  switch (type) {
    case 'almost_there':
      return `您前面还有1位，请做好准备，取货号：${data.pickupNumber}`;
    case 'your_turn':
      return `请到${data.storeName}取货，您的取货号是${data.pickupNumber}，请在15分钟内到达`;
    case 'rescheduled':
      return `您的订单已改约至${data.newTimeSlot}，新取货号：${data.pickupNumber}`;
    case 'cancelled':
      return `您的订单已取消，原因：${data.reason}`;
    case 'completed':
      return '订单已完成，感谢您的光临！';
    case 'expired':
      return '您的订单已超时失效，如有疑问请联系门店';
    case 'queue_updated':
      return `队列状态已更新，取货号：${data.pickupNumber}`;
    default:
      return '';
  }
}

async function sendNotification(
  orderId: number,
  type: NotificationType,
  data?: Record<string, unknown>,
  channel: NotificationChannel = 'in_app'
): Promise<NotificationLog> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new Error(`Order not found: ${orderId}`);
  }

  const validChannels: NotificationChannel[] = ['sms', 'in_app', 'email'];
  if (!validChannels.includes(channel)) {
    throw new Error(`Invalid channel: ${channel}`);
  }

  const store = StoreModel.findById(order.store_id as number);
  const messageData = {
    pickupNumber: order.pickup_number,
    storeName: store?.name,
    newTimeSlot: data?.newTimeSlot as string,
    reason: data?.reason as string,
  };

  const content = generateMessage(type, messageData);

  const log = NotificationModel.create({
    store_id: order.store_id ?? null,
    order_id: orderId,
    type,
    channel,
    content,
    recipient: order.customer_phone,
    status: 'pending',
  });

  logger.info('Sending notification', { orderId, type, channel, content });

  if (order.callback_url) {
    const callbackData = {
      orderId,
      type,
      channel,
      content,
      data,
      timestamp: new Date().toISOString(),
    };
    const callbackSuccess = await sendCallback(order.callback_url, callbackData);
    NotificationModel.update(log.id as number, {
      status: callbackSuccess ? 'sent' : 'failed',
    });
    log.status = callbackSuccess ? 'sent' : 'failed';
  } else {
    NotificationModel.update(log.id as number, { status: 'sent' });
    log.status = 'sent';
  }

  return log;
}

function notifyAlmostThere(orderId: number): void {
  sendNotification(orderId, 'almost_there').catch((err) => {
    logger.error('Failed to send almost_there notification', { orderId, error: err.message });
  });
}

function notifyYourTurn(orderId: number): void {
  sendNotification(orderId, 'your_turn').catch((err) => {
    logger.error('Failed to send your_turn notification', { orderId, error: err.message });
  });
}

function notifyRescheduled(orderId: number, newTimeSlot: string): void {
  sendNotification(orderId, 'rescheduled', { newTimeSlot }).catch((err) => {
    logger.error('Failed to send rescheduled notification', { orderId, error: err.message });
  });
}

function notifyCancelled(orderId: number, reason: string): void {
  sendNotification(orderId, 'cancelled', { reason }).catch((err) => {
    logger.error('Failed to send cancelled notification', { orderId, error: err.message });
  });
}

function notifyCompleted(orderId: number): void {
  sendNotification(orderId, 'completed').catch((err) => {
    logger.error('Failed to send completed notification', { orderId, error: err.message });
  });
}

function notifyExpired(orderId: number): void {
  sendNotification(orderId, 'expired').catch((err) => {
    logger.error('Failed to send expired notification', { orderId, error: err.message });
  });
}

async function sendCallback(url: string, data: Record<string, unknown>): Promise<boolean> {
  let attempts = 0;
  const maxAttempts = 2;

  while (attempts < maxAttempts) {
    try {
      await axios.post(url, data, { timeout: 5000 });
      logger.info('Callback sent successfully', { url, attempt: attempts + 1 });
      return true;
    } catch (err) {
      attempts++;
      logger.warn('Callback attempt failed', {
        url,
        attempt: attempts,
        error: err instanceof Error ? err.message : String(err),
      });
      if (attempts < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  logger.error('Callback failed after all attempts', { url });
  return false;
}

async function sendNotificationWithCallback(
  orderId: number,
  type: NotificationType,
  data?: Record<string, unknown>,
  channel: NotificationChannel = 'in_app'
): Promise<NotificationLog> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new Error(`Order not found: ${orderId}`);
  }

  const validChannels: NotificationChannel[] = ['sms', 'in_app', 'email'];
  if (!validChannels.includes(channel)) {
    throw new Error(`Invalid channel: ${channel}`);
  }

  const store = StoreModel.findById(order.store_id as number);
  const messageData = {
    pickupNumber: order.pickup_number,
    storeName: store?.name,
    newTimeSlot: data?.newTimeSlot as string,
    reason: data?.reason as string,
  };

  const content = generateMessage(type, messageData);

  const log = NotificationModel.create({
    store_id: order.store_id ?? null,
    order_id: orderId,
    type,
    channel,
    content,
    recipient: order.customer_phone,
    status: 'pending',
  });

  logger.info('Sending notification with callback', { orderId, type, channel, content });

  if (order.callback_url) {
    const callbackData = {
      orderId,
      type,
      channel,
      content,
      data,
      timestamp: new Date().toISOString(),
    };

    const callbackLog = CallbackLogModel.create({
      store_id: order.store_id ?? undefined,
      order_id: orderId,
      url: order.callback_url,
      payload: JSON.stringify(callbackData),
      status: 'pending',
      retry_count: 0,
    });

    try {
      const response = await axios.post(order.callback_url, callbackData, { timeout: 5000 });
      CallbackLogModel.update(callbackLog.id as number, {
        status: 'success',
        http_status: response.status,
        completed_at: new Date().toISOString(),
      });
      NotificationModel.update(log.id as number, { status: 'sent' });
      log.status = 'sent';
      logger.info('Notification callback sent successfully', { orderId, callbackLogId: callbackLog.id });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const nextRetryAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      CallbackLogModel.update(callbackLog.id as number, {
        status: 'failed',
        retry_count: 1,
        error_message: errorMessage,
        next_retry_at: nextRetryAt,
      });
      NotificationModel.update(log.id as number, {
        status: 'failed',
        error_message: errorMessage,
      });
      log.status = 'failed';
      logger.error('Notification callback failed', {
        orderId,
        callbackLogId: callbackLog.id,
        error: errorMessage,
      });
    }
  } else {
    NotificationModel.update(log.id as number, { status: 'sent' });
    log.status = 'sent';
  }

  return log;
}

async function retryFailedCallbacks(): Promise<{ success: number; failed: number; total: number }> {
  const pendingCallbacks = CallbackLogModel.findPendingForRetry();
  let successCount = 0;
  let failedCount = 0;

  logger.info('Starting retry for failed callbacks', { total: pendingCallbacks.length });

  for (const callbackLog of pendingCallbacks) {
    if (callbackLog.retry_count && callbackLog.retry_count >= 3) {
      continue;
    }

    const newRetryCount = (callbackLog.retry_count || 0) + 1;

    try {
      let payload: Record<string, unknown> = {};
      if (callbackLog.payload) {
        try {
          payload = JSON.parse(callbackLog.payload);
        } catch (parseErr) {
          logger.warn('Failed to parse callback payload', { callbackLogId: callbackLog.id });
        }
      }

      const response = await axios.post(callbackLog.url, payload, { timeout: 5000 });
      CallbackLogModel.update(callbackLog.id as number, {
        status: 'success',
        http_status: response.status,
        retry_count: newRetryCount,
        completed_at: new Date().toISOString(),
        next_retry_at: undefined,
        error_message: undefined,
      });
      successCount++;
      logger.info('Callback retry succeeded', { callbackLogId: callbackLog.id, attempt: newRetryCount });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const nextRetryAt = newRetryCount < 3
        ? new Date(Date.now() + 5 * 60 * 1000).toISOString()
        : undefined;

      CallbackLogModel.update(callbackLog.id as number, {
        status: 'failed',
        retry_count: newRetryCount,
        error_message: errorMessage,
        next_retry_at: nextRetryAt,
      });
      failedCount++;
      logger.warn('Callback retry failed', {
        callbackLogId: callbackLog.id,
        attempt: newRetryCount,
        error: errorMessage,
      });
    }
  }

  logger.info('Callback retry completed', {
    total: pendingCallbacks.length,
    success: successCount,
    failed: failedCount,
  });

  return {
    total: pendingCallbacks.length,
    success: successCount,
    failed: failedCount,
  };
}

function getCallbackLogs(
  storeId: number,
  page = 1,
  pageSize = 20,
  startDate?: string,
  endDate?: string
): PaginationResponse<CallbackLogResponse> {
  const offset = (page - 1) * pageSize;
  let logs: CallbackLog[];
  let total: number;

  if (startDate && endDate) {
    logs = CallbackLogModel.findByStoreIdAndDateRange(storeId, startDate, endDate, pageSize, offset);
    total = CallbackLogModel.countByStoreIdAndDateRange(storeId, startDate, endDate);
  } else {
    logs = CallbackLogModel.findByStoreId(storeId, pageSize, offset);
    total = CallbackLogModel.countByStoreId(storeId);
  }
  const totalPages = Math.ceil(total / pageSize);

  const data: CallbackLogResponse[] = logs.map((log: CallbackLog) => ({
    id: log.id as number,
    storeId: log.store_id,
    orderId: log.order_id,
    url: log.url,
    payload: log.payload,
    status: log.status || 'pending',
    httpStatus: log.http_status,
    retryCount: log.retry_count || 0,
    nextRetryAt: log.next_retry_at,
    errorMessage: log.error_message,
    createdAt: log.created_at || '',
    completedAt: log.completed_at,
  }));

  return {
    data,
    total,
    page,
    pageSize,
    totalPages,
  };
}

function filterNotifications(params: NotificationFilterParams): NotificationLog[] {
  const { storeId, startDate, endDate, channel, type, status, limit = 100 } = params;

  const validStart = startDate || '1970-01-01';
  const validEnd = endDate || new Date().toISOString().split('T')[0];

  let notifications = NotificationModel.findByStoreIdAndDateRange(storeId, validStart, validEnd, limit, 0);

  if (channel) {
    notifications = notifications.filter((n: NotificationLog) => n.channel === channel);
  }
  if (type) {
    notifications = notifications.filter((n: NotificationLog) => n.type === type);
  }
  if (status) {
    notifications = notifications.filter((n: NotificationLog) => n.status === status);
  }

  return notifications;
}

function getNotificationHistory(orderId: number, limit = 50): NotificationLog[] {
  return getFindByOrderIdStmt().all(orderId, limit) as NotificationLog[];
}

function getStoreNotifications(storeId: number, date?: string): NotificationLog[] {
  if (date) {
    return getFindByStoreIdAndDateStmt().all(storeId, date) as NotificationLog[];
  }
  return getFindByStoreIdStmt().all(storeId) as NotificationLog[];
}

export {
  sendNotification,
  sendNotificationWithCallback,
  retryFailedCallbacks,
  getCallbackLogs,
  filterNotifications,
  notifyAlmostThere,
  notifyYourTurn,
  notifyRescheduled,
  notifyCancelled,
  notifyCompleted,
  notifyExpired,
  sendCallback,
  getNotificationHistory,
  getStoreNotifications,
};

export default {
  sendNotification,
  sendNotificationWithCallback,
  retryFailedCallbacks,
  getCallbackLogs,
  filterNotifications,
  notifyAlmostThere,
  notifyYourTurn,
  notifyRescheduled,
  notifyCancelled,
  notifyCompleted,
  notifyExpired,
  sendCallback,
  getNotificationHistory,
  getStoreNotifications,
};
