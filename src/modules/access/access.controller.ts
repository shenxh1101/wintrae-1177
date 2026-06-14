import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { logger } from '../../utils/logger';
import * as accessService from './access.service';
import { CreateOrderRequest, RescheduleOrderRequest, CancelOrderRequest } from '../../types';

export async function createOrder(
  req: Request<unknown, unknown, CreateOrderRequest>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    logger.info('收到创建订单请求', { body: req.body });
    const result = await accessService.createOrder(req.body);
    res.status(201).json(successResponse(result, '订单创建成功'));
  } catch (error) {
    next(error);
  }
}

export async function queryProgress(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orderId = parseInt(req.params.id, 10);
    logger.info('收到查询订单进度请求', { orderId });
    const result = await accessService.queryProgress(orderId);
    res.status(200).json(successResponse(result, '查询成功'));
  } catch (error) {
    next(error);
  }
}

export async function rescheduleOrder(
  req: Request<{ id: string }, unknown, RescheduleOrderRequest>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orderId = parseInt(req.params.id, 10);
    logger.info('收到重新安排订单请求', { orderId, body: req.body });
    const result = await accessService.rescheduleOrder(orderId, req.body.timeSlot);
    res.status(200).json(successResponse(result, '订单重新安排成功'));
  } catch (error) {
    next(error);
  }
}

export async function cancelOrder(
  req: Request<{ id: string }, unknown, CancelOrderRequest>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orderId = parseInt(req.params.id, 10);
    logger.info('收到取消订单请求', { orderId, body: req.body });
    const result = await accessService.cancelOrder(orderId, req.body.reason);
    res.status(200).json(successResponse(result, '订单取消成功'));
  } catch (error) {
    next(error);
  }
}

export default {
  createOrder,
  queryProgress,
  rescheduleOrder,
  cancelOrder,
};
