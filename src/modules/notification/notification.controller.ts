import { Request, Response, NextFunction } from 'express';
import { successResponse, errorResponse } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { NotificationType, NotificationChannel } from '../../types';
import notificationService from './notification.service';
import { logger } from '../../utils/logger';

function getQueryString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string') return value[0];
  return undefined;
}

function getParamString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string') return value[0];
  return '';
}

async function sendNotification(req: Request, res: Response): Promise<void> {
  try {
    const { orderId, type, data, channel } = req.body;

    const orderIdNum = parseInt(orderId as string, 10);
    if (isNaN(orderIdNum)) {
      throw new AppError(400, 'orderId 必须是有效的数字', 'INVALID_ORDER_ID');
    }

    const validTypes: NotificationType[] = [
      'queue_updated',
      'your_turn',
      'almost_there',
      'rescheduled',
      'cancelled',
      'completed',
      'expired',
    ];
    if (!validTypes.includes(type as NotificationType)) {
      throw new AppError(
        400,
        `type 必须是以下值之一: ${validTypes.join(', ')}`,
        'INVALID_NOTIFICATION_TYPE'
      );
    }

    let channelParam: NotificationChannel = 'in_app';
    if (channel !== undefined) {
      const validChannels: NotificationChannel[] = ['sms', 'in_app', 'email'];
      if (!validChannels.includes(channel as NotificationChannel)) {
        throw new AppError(400, 'channel 必须是 sms、in_app 或 email', 'INVALID_CHANNEL');
      }
      channelParam = channel as NotificationChannel;
    }

    const log = await notificationService.sendNotification(
      orderIdNum,
      type as NotificationType,
      data as Record<string, unknown>,
      channelParam
    );

    res.status(200).json(successResponse(log, '通知发送成功'));
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    logger.error('发送通知失败', { error: err instanceof Error ? err.message : String(err) });
    res
      .status(500)
      .json(errorResponse(500, '发送通知失败', { error: err instanceof Error ? err.message : String(err) }));
  }
}

async function getNotificationHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { limit } = req.query;

    const idStr = getParamString(id);
    const orderId = parseInt(idStr, 10);
    if (isNaN(orderId)) {
      throw new AppError(400, 'orderId 必须是有效的数字', 'INVALID_ORDER_ID');
    }

    let limitNum = 50;
    const limitStr = getQueryString(limit);
    if (limitStr !== undefined) {
      limitNum = parseInt(limitStr, 10);
      if (isNaN(limitNum) || limitNum < 1 || limitNum > 200) {
        throw new AppError(400, 'limit 必须是 1-200 之间的数字', 'INVALID_LIMIT');
      }
    }

    const history = notificationService.getNotificationHistory(orderId, limitNum);
    res.status(200).json(successResponse(history, '获取通知历史成功'));
  } catch (err) {
    next(err);
  }
}

async function getStoreNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { date } = req.query;

    const idStr = getParamString(id);
    const storeId = parseInt(idStr, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, 'storeId 必须是有效的数字', 'INVALID_STORE_ID');
    }

    const dateStr = getQueryString(date);
    if (dateStr !== undefined) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(dateStr)) {
        throw new AppError(400, 'date 格式必须是 YYYY-MM-DD', 'INVALID_DATE_FORMAT');
      }
    }

    const notifications = notificationService.getStoreNotifications(storeId, dateStr);
    res.status(200).json(successResponse(notifications, '获取门店通知成功'));
  } catch (err) {
    next(err);
  }
}

async function retryCallbacks(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await notificationService.retryFailedCallbacks();
    res.status(200).json(successResponse(result, '回调重试任务已执行'));
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    logger.error('重试回调失败', { error: err instanceof Error ? err.message : String(err) });
    res
      .status(500)
      .json(errorResponse(500, '重试回调失败', { error: err instanceof Error ? err.message : String(err) }));
  }
}

async function getStoreCallbackLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { storeId } = req.params;
    const { page, pageSize, startDate, endDate } = req.query;

    const storeIdStr = getParamString(storeId);
    const storeIdNum = parseInt(storeIdStr, 10);
    if (isNaN(storeIdNum)) {
      throw new AppError(400, 'storeId 必须是有效的数字', 'INVALID_STORE_ID');
    }

    let pageNum = 1;
    const pageStr = getQueryString(page);
    if (pageStr !== undefined) {
      pageNum = parseInt(pageStr, 10);
      if (isNaN(pageNum) || pageNum < 1) {
        throw new AppError(400, 'page 必须是大于 0 的数字', 'INVALID_PAGE');
      }
    }

    let pageSizeNum = 20;
    const pageSizeStr = getQueryString(pageSize);
    if (pageSizeStr !== undefined) {
      pageSizeNum = parseInt(pageSizeStr, 10);
      if (isNaN(pageSizeNum) || pageSizeNum < 1 || pageSizeNum > 200) {
        throw new AppError(400, 'pageSize 必须是 1-200 之间的数字', 'INVALID_PAGE_SIZE');
      }
    }

    const startDateStr = getQueryString(startDate);
    const endDateStr = getQueryString(endDate);
    
    if (startDateStr !== undefined) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(startDateStr)) {
        throw new AppError(400, 'startDate 格式必须是 YYYY-MM-DD', 'INVALID_DATE_FORMAT');
      }
    }
    
    if (endDateStr !== undefined) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(endDateStr)) {
        throw new AppError(400, 'endDate 格式必须是 YYYY-MM-DD', 'INVALID_DATE_FORMAT');
      }
    }

    const logs = notificationService.getCallbackLogs(storeIdNum, pageNum, pageSizeNum, startDateStr, endDateStr);
    res.status(200).json(successResponse(logs, '获取回调日志成功'));
  } catch (err) {
    next(err);
  }
}

async function filterStoreNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { storeId } = req.params;
    const { startDate, endDate, channel, type, status, limit } = req.query;

    const storeIdStr = getParamString(storeId);
    const storeIdNum = parseInt(storeIdStr, 10);
    if (isNaN(storeIdNum)) {
      throw new AppError(400, 'storeId 必须是有效的数字', 'INVALID_STORE_ID');
    }

    const startDateStr = getQueryString(startDate);
    if (startDateStr !== undefined) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(startDateStr)) {
        throw new AppError(400, 'startDate 格式必须是 YYYY-MM-DD', 'INVALID_DATE_FORMAT');
      }
    }

    const endDateStr = getQueryString(endDate);
    if (endDateStr !== undefined) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(endDateStr)) {
        throw new AppError(400, 'endDate 格式必须是 YYYY-MM-DD', 'INVALID_DATE_FORMAT');
      }
    }

    const channelStr = getQueryString(channel);
    if (channelStr !== undefined) {
      const validChannels: NotificationChannel[] = ['sms', 'in_app', 'email'];
      if (!validChannels.includes(channelStr as NotificationChannel)) {
        throw new AppError(400, 'channel 必须是 sms、in_app 或 email', 'INVALID_CHANNEL');
      }
    }

    const typeStr = getQueryString(type);
    if (typeStr !== undefined) {
      const validTypes: NotificationType[] = [
        'queue_updated',
        'your_turn',
        'almost_there',
        'rescheduled',
        'cancelled',
        'completed',
        'expired',
      ];
      if (!validTypes.includes(typeStr as NotificationType)) {
        throw new AppError(400, 'type 参数无效', 'INVALID_NOTIFICATION_TYPE');
      }
    }

    const statusStr = getQueryString(status);
    if (statusStr !== undefined) {
      const validStatus = ['pending', 'sent', 'failed'];
      if (!validStatus.includes(statusStr)) {
        throw new AppError(400, 'status 必须是 pending、sent 或 failed', 'INVALID_STATUS');
      }
    }

    let limitNum = 100;
    const limitStr = getQueryString(limit);
    if (limitStr !== undefined) {
      limitNum = parseInt(limitStr, 10);
      if (isNaN(limitNum) || limitNum < 1 || limitNum > 500) {
        throw new AppError(400, 'limit 必须是 1-500 之间的数字', 'INVALID_LIMIT');
      }
    }

    const notifications = notificationService.filterNotifications({
      storeId: storeIdNum,
      startDate: startDateStr,
      endDate: endDateStr,
      channel: channelStr as NotificationChannel,
      type: typeStr as NotificationType,
      status: statusStr as 'pending' | 'sent' | 'failed',
      limit: limitNum,
    });

    res.status(200).json(successResponse(notifications, '筛选通知成功'));
  } catch (err) {
    next(err);
  }
}

export {
  sendNotification,
  getNotificationHistory,
  getStoreNotifications,
  retryCallbacks,
  getStoreCallbackLogs,
  filterStoreNotifications,
};

export default {
  sendNotification,
  getNotificationHistory,
  getStoreNotifications,
  retryCallbacks,
  getStoreCallbackLogs,
  filterStoreNotifications,
};
