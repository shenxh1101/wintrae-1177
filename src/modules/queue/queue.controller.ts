import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { logger } from '../../utils/logger';
import queueService from './queue.service';
import { toQueueEntryResponse } from './queue.service';

async function callNext(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    
    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(
        successResponse(null, '无效的门店ID')
      );
      return;
    }

    const entry = queueService.callNext(storeId);
    
    if (!entry) {
      res.status(200).json(
        successResponse(null, '队列为空，没有待处理的订单')
      );
      return;
    }

    logger.info('呼叫下一位顾客', { storeId, orderId: entry.order_id, pickupNumber: entry.pickup_number });

    res.status(200).json(
      successResponse(toQueueEntryResponse(entry), '呼叫成功')
    );
  } catch (err) {
    next(err);
  }
}

async function pauseStore(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    const { reason } = req.body as { reason?: string };
    
    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(
        successResponse(null, '无效的门店ID')
      );
      return;
    }

    const store = queueService.setStorePause(storeId, true, reason);

    logger.info('门店已暂停', { storeId, reason });

    res.status(200).json(
      successResponse({
        id: String(store.id),
        name: store.name,
        status: store.status,
      }, '门店已暂停服务')
    );
  } catch (err) {
    next(err);
  }
}

async function resumeStore(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    
    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(
        successResponse(null, '无效的门店ID')
      );
      return;
    }

    const store = queueService.setStorePause(storeId, false);

    logger.info('门店已恢复', { storeId });

    res.status(200).json(
      successResponse({
        id: String(store.id),
        name: store.name,
        status: store.status,
      }, '门店已恢复服务')
    );
  } catch (err) {
    next(err);
  }
}

async function getQueueStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    
    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(
        successResponse(null, '无效的门店ID')
      );
      return;
    }

    const status = queueService.getQueueStatus(storeId);

    res.status(200).json(
      successResponse(status, '获取队列状态成功')
    );
  } catch (err) {
    next(err);
  }
}

async function processTimeouts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const count = queueService.processTimeouts();

    logger.info('超时订单处理完成', { expiredCount: count });

    res.status(200).json(
      successResponse({
        expiredCount: count,
      }, count > 0 ? `已处理 ${count} 个超时订单` : '没有超时订单')
    );
  } catch (err) {
    next(err);
  }
}

export {
  callNext,
  pauseStore,
  resumeStore,
  getQueueStatus,
  processTimeouts,
};

export default {
  callNext,
  pauseStore,
  resumeStore,
  getQueueStatus,
  processTimeouts,
};
