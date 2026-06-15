import axios from 'axios';
import { logger } from './logger';
import StoreModel from '../models/StoreModel';
import OrderModel from '../models/OrderModel';
import NotificationModel from '../models/NotificationModel';
import CallbackLogModel from '../models/CallbackLogModel';
import type { NotificationType, NotificationChannel } from '../types';

function getStoreNotificationChannels(storeId: number): NotificationChannel[] {
  const store = StoreModel.findById(storeId);
  if (!store || !store.notification_channels) {
    return ['in_app'];
  }
  
  try {
    const channels = JSON.parse(store.notification_channels);
    if (Array.isArray(channels) && channels.length > 0) {
      return channels as NotificationChannel[];
    }
  } catch {
    // ignore parse error
  }
  
  return ['in_app'];
}

function getCallbackUrl(orderId: number): string | undefined {
  const order = OrderModel.findById(orderId);
  if (!order) return undefined;
  
  if (order.callback_url) {
    return order.callback_url;
  }
  
  const store = StoreModel.findById(order.store_id as number);
  if (store?.default_callback_url) {
    return store.default_callback_url;
  }
  
  return undefined;
}

function generateMessage(
  type: NotificationType,
  data: {
    pickupNumber?: string;
    storeName?: string;
    newTimeSlot?: string;
    reason?: string;
    position?: number;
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
      if (data.position !== undefined) {
        return `您的位置已更新，当前位置：${data.position}，取货号：${data.pickupNumber}`;
      }
      return `队列状态已更新，取货号：${data.pickupNumber}`;
    default:
      return '';
  }
}

async function sendBusinessNotification(
  orderId: number,
  type: NotificationType,
  data?: Record<string, unknown>,
  customContent?: string
): Promise<void> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    logger.warn('发送通知失败：订单不存在', { orderId });
    return;
  }

  const storeId = order.store_id as number;
  const store = StoreModel.findById(storeId);
  const channels = getStoreNotificationChannels(storeId);
  const recipient = order.customer_phone || '';

  const messageData = {
    pickupNumber: order.pickup_number,
    storeName: store?.name,
    newTimeSlot: data?.newTimeSlot as string,
    reason: data?.reason as string,
    position: data?.position as number,
  };

  const content = customContent || generateMessage(type, messageData);

  for (const channel of channels) {
    try {
      NotificationModel.create({
        store_id: storeId,
        order_id: orderId,
        type,
        channel,
        content,
        recipient,
        status: 'sent',
      });
      logger.info('业务通知已发送', { orderId, type, channel, content });
    } catch (err) {
      logger.error('发送业务通知失败', { orderId, type, channel, error: err instanceof Error ? err.message : String(err) });
    }
  }
}

async function triggerBusinessCallback(
  orderId: number,
  event: string,
  payload: Record<string, unknown>
): Promise<{ success: boolean; callbackLogId?: number }> {
  const callbackUrl = getCallbackUrl(orderId);
  
  if (!callbackUrl) {
    logger.debug('没有配置回调地址，跳过回调', { orderId, event });
    return { success: true };
  }

  const order = OrderModel.findById(orderId);
  const storeId = order?.store_id as number;

  const fullPayload = {
    ...payload,
    orderId: String(orderId),
    event,
    timestamp: new Date().toISOString(),
  };

  const callbackLog = CallbackLogModel.create({
    store_id: storeId,
    order_id: orderId,
    url: callbackUrl,
    payload: JSON.stringify(fullPayload),
    status: 'pending',
    retry_count: 0,
  });

  try {
    const response = await axios.post(callbackUrl, fullPayload, { timeout: 5000 });
    
    CallbackLogModel.update(callbackLog.id as number, {
      status: 'success',
      http_status: response.status,
      completed_at: new Date().toISOString(),
    });

    logger.info('业务回调成功', { orderId, event, callbackLogId: callbackLog.id, status: response.status });
    return { success: true, callbackLogId: callbackLog.id as number };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    const nextRetryAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    
    CallbackLogModel.update(callbackLog.id as number, {
      status: 'failed',
      retry_count: 1,
      error_message: errorMessage,
      next_retry_at: nextRetryAt,
    });

    logger.warn('业务回调失败，已记录待重试', { orderId, event, callbackLogId: callbackLog.id, error: errorMessage });
    return { success: false, callbackLogId: callbackLog.id as number };
  }
}

function notifyOrderCreated(orderId: number, position: number): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'queue_updated', { position });
      const order = OrderModel.findById(orderId);
      if (order) {
        await triggerBusinessCallback(orderId, 'order_created', {
          status: 'queued',
          pickupNumber: order.pickup_number,
          position,
          estimatedWaitTime: order.estimated_wait_time,
        });
      }
    } catch (err) {
      logger.error('处理订单创建通知回调失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function notifyOrderCalled(orderId: number): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'your_turn');
      const order = OrderModel.findById(orderId);
      if (order) {
        await triggerBusinessCallback(orderId, 'order_called', {
          status: 'called',
          pickupNumber: order.pickup_number,
          calledAt: order.called_at,
        });
      }
    } catch (err) {
      logger.error('处理订单叫号通知回调失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function notifyQueueUpdated(orderId: number, position: number): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'queue_updated', { position });
      await triggerBusinessCallback(orderId, 'queue_updated', {
        status: 'queued',
        position,
      });
    } catch (err) {
      logger.error('处理队列更新通知回调失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function notifyOrderCancelled(orderId: number, reason: string): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'cancelled', { reason });
      await triggerBusinessCallback(orderId, 'order_cancelled', {
        status: 'cancelled',
        reason,
      });
    } catch (err) {
      logger.error('处理订单取消通知回调失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function notifyOrderCompleted(orderId: number): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'completed');
      const order = OrderModel.findById(orderId);
      if (order) {
        await triggerBusinessCallback(orderId, 'order_completed', {
          status: 'completed',
          completedAt: order.completed_at,
        });
      }
    } catch (err) {
      logger.error('处理订单完成通知回调失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function notifyOrderExpired(orderId: number): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'expired');
      const order = OrderModel.findById(orderId);
      if (order) {
        await triggerBusinessCallback(orderId, 'order_expired', {
          status: 'expired',
          expiredAt: order.expired_at,
        });
      }
    } catch (err) {
      logger.error('处理订单过期通知回调失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function notifyAlmostThere(orderId: number): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'almost_there');
    } catch (err) {
      logger.error('处理即将到号通知失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function notifyRescheduled(orderId: number, newTimeSlot: string): void {
  setImmediate(async () => {
    try {
      await sendBusinessNotification(orderId, 'rescheduled', { newTimeSlot });
      const order = OrderModel.findById(orderId);
      if (order) {
        await triggerBusinessCallback(orderId, 'order_rescheduled', {
          status: 'queued',
          newTimeSlot,
          position: order.queue_position,
        });
      }
    } catch (err) {
      logger.error('处理改约通知回调失败', { orderId, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

export {
  sendBusinessNotification,
  triggerBusinessCallback,
  notifyOrderCreated,
  notifyOrderCalled,
  notifyQueueUpdated,
  notifyOrderCancelled,
  notifyOrderCompleted,
  notifyOrderExpired,
  notifyAlmostThere,
  notifyRescheduled,
  getStoreNotificationChannels,
  getCallbackUrl,
};

export default {
  sendBusinessNotification,
  triggerBusinessCallback,
  notifyOrderCreated,
  notifyOrderCalled,
  notifyQueueUpdated,
  notifyOrderCancelled,
  notifyOrderCompleted,
  notifyOrderExpired,
  notifyAlmostThere,
  notifyRescheduled,
};
