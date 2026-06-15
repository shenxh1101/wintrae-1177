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

async function jumpQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    const { orderId, targetPosition } = req.body as { orderId: string | number; targetPosition: string | number };

    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(successResponse(null, '无效的门店ID'));
      return;
    }

    const parsedOrderId = typeof orderId === 'string' ? parseInt(orderId, 10) : orderId;
    const parsedTargetPosition = typeof targetPosition === 'string' ? parseInt(targetPosition, 10) : targetPosition;

    if (isNaN(parsedOrderId) || parsedOrderId <= 0) {
      res.status(400).json(successResponse(null, '无效的订单ID'));
      return;
    }

    if (isNaN(parsedTargetPosition) || parsedTargetPosition <= 0) {
      res.status(400).json(successResponse(null, '无效的目标位置'));
      return;
    }

    const entry = queueService.jumpQueue(storeId, parsedOrderId, parsedTargetPosition);

    logger.info('手动插队', { storeId, orderId: parsedOrderId, targetPosition: parsedTargetPosition });

    res.status(200).json(
      successResponse(toQueueEntryResponse(entry), '插队成功')
    );
  } catch (err) {
    next(err);
  }
}

async function updateOrderPriority(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    const { orderId, priority } = req.body as { orderId: string | number; priority: string | number };

    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(successResponse(null, '无效的门店ID'));
      return;
    }

    const parsedOrderId = typeof orderId === 'string' ? parseInt(orderId, 10) : orderId;

    if (isNaN(parsedOrderId) || parsedOrderId <= 0) {
      res.status(400).json(successResponse(null, '无效的订单ID'));
      return;
    }

    let parsedPriority: number;
    if (typeof priority === 'string') {
      const priorityMap: Record<string, number> = { normal: 0, priority: 1, vip: 2 };
      if (priorityMap[priority.toLowerCase()] !== undefined) {
        parsedPriority = priorityMap[priority.toLowerCase()];
      } else {
        parsedPriority = parseInt(priority, 10);
      }
    } else {
      parsedPriority = priority;
    }

    if (isNaN(parsedPriority) || parsedPriority < 0 || parsedPriority > 2) {
      res.status(400).json(successResponse(null, '无效的优先级，有效值：normal/priority/vip 或 0/1/2'));
      return;
    }

    const entry = queueService.updateOrderPriority(storeId, parsedOrderId, parsedPriority);

    logger.info('更新订单优先级', { storeId, orderId: parsedOrderId, priority: parsedPriority });

    res.status(200).json(
      successResponse(toQueueEntryResponse(entry), '优先级更新成功')
    );
  } catch (err) {
    next(err);
  }
}

async function callSpecificPickupNumber(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    const { pickupNumber } = req.body as { pickupNumber: string };

    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(successResponse(null, '无效的门店ID'));
      return;
    }

    if (!pickupNumber || typeof pickupNumber !== 'string') {
      res.status(400).json(successResponse(null, '无效的取货号'));
      return;
    }

    const entry = queueService.callSpecificPickupNumber(storeId, pickupNumber);

    if (!entry) {
      res.status(200).json(successResponse(null, '未找到对应订单'));
      return;
    }

    logger.info('指定取货号叫号', { storeId, pickupNumber, orderId: entry.order_id });

    res.status(200).json(
      successResponse(toQueueEntryResponse(entry), '叫号成功')
    );
  } catch (err) {
    next(err);
  }
}

async function moveOrderForwardForComplaint(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    const { orderId, positions } = req.body as { orderId: string | number; positions: string | number };

    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(successResponse(null, '无效的门店ID'));
      return;
    }

    const parsedOrderId = typeof orderId === 'string' ? parseInt(orderId, 10) : orderId;
    const parsedPositions = typeof positions === 'string' ? parseInt(positions, 10) : positions;

    if (isNaN(parsedOrderId) || parsedOrderId <= 0) {
      res.status(400).json(successResponse(null, '无效的订单ID'));
      return;
    }

    if (isNaN(parsedPositions) || parsedPositions <= 0) {
      res.status(400).json(successResponse(null, '无效的移动位数'));
      return;
    }

    const entry = queueService.moveOrderForwardForComplaint(storeId, parsedOrderId, parsedPositions);

    logger.info('客诉挪队', { storeId, orderId: parsedOrderId, positions: parsedPositions });

    res.status(200).json(
      successResponse(toQueueEntryResponse(entry), '客诉处理完成，位置已更新')
    );
  } catch (err) {
    next(err);
  }
}

async function getAllQueueOperations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const storeId = parseInt(idParam, 10);
    const pageParam = req.query.page as string | undefined;
    const pageSizeParam = req.query.pageSize as string | undefined;

    if (isNaN(storeId) || storeId <= 0) {
      res.status(400).json(successResponse(null, '无效的门店ID'));
      return;
    }

    const page = pageParam ? parseInt(pageParam, 10) : 1;
    const pageSize = pageSizeParam ? parseInt(pageSizeParam, 10) : 50;

    const result = queueService.getAllQueueOperations(storeId, page, pageSize);

    res.status(200).json(
      successResponse(result, '获取操作日志成功')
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
  jumpQueue,
  updateOrderPriority,
  callSpecificPickupNumber,
  moveOrderForwardForComplaint,
  getAllQueueOperations,
};

export default {
  callNext,
  pauseStore,
  resumeStore,
  getQueueStatus,
  processTimeouts,
  jumpQueue,
  updateOrderPriority,
  callSpecificPickupNumber,
  moveOrderForwardForComplaint,
  getAllQueueOperations,
};
