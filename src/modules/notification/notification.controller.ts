import { Request, Response, NextFunction } from 'express';
import { successResponse, errorResponse } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { NotificationType } from '../../types';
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
    const { orderId, type, data } = req.body;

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

    const log = await notificationService.sendNotification(
      orderIdNum,
      type as NotificationType,
      data as Record<string, unknown>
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

export { sendNotification, getNotificationHistory, getStoreNotifications };

export default {
  sendNotification,
  getNotificationHistory,
  getStoreNotifications,
};
