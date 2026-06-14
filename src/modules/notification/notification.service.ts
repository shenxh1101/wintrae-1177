import Database from 'better-sqlite3';
import axios from 'axios';
import { NotificationType } from '../../types';
import NotificationModel, { NotificationLog } from '../../models/NotificationModel';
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
  data?: Record<string, unknown>
): Promise<NotificationLog> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new Error(`Order not found: ${orderId}`);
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
    order_id: orderId,
    type,
    content,
    recipient: order.customer_phone,
    status: 'pending',
  });

  logger.info('Sending notification', { orderId, type, content });

  if (order.callback_url) {
    const callbackData = {
      orderId,
      type,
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
