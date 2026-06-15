import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';
import * as operationService from './operation.service';
import type { OrderStatus } from '../../types/index';

export async function verifyOrder(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = req.params.id;
    if (Array.isArray(idParam)) {
      throw new AppError(400, '无效的订单ID', 'INVALID_ORDER_ID');
    }
    const orderId = parseInt(idParam, 10);
    if (isNaN(orderId)) {
      throw new AppError(400, '无效的订单ID', 'INVALID_ORDER_ID');
    }

    const result = await operationService.verifyOrder(orderId);

    res.json(successResponse(result, '订单核销成功'));
  } catch (err) {
    next(err);
  }
}

export async function getStoreDashboard(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = req.params.id;
    if (Array.isArray(idParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(idParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { date } = req.query;
    if (date && typeof date !== 'string') {
      throw new AppError(400, '日期参数格式不正确', 'INVALID_DATE_PARAM');
    }

    const result = await operationService.getStoreDashboard(storeId, date);

    res.json(successResponse(result, '获取仪表盘数据成功'));
  } catch (err) {
    next(err);
  }
}

export async function getStatistics(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { storeId, startDate, endDate } = req.query;

    if (!storeId || typeof storeId !== 'string') {
      throw new AppError(400, '缺少门店ID参数', 'MISSING_STORE_ID');
    }
    if (!startDate || typeof startDate !== 'string') {
      throw new AppError(400, '缺少开始日期参数', 'MISSING_START_DATE');
    }
    if (!endDate || typeof endDate !== 'string') {
      throw new AppError(400, '缺少结束日期参数', 'MISSING_END_DATE');
    }

    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const result = await operationService.getStatistics(storeIdNum, startDate, endDate);

    res.json(successResponse(result, '获取统计数据成功'));
  } catch (err) {
    next(err);
  }
}

export async function getOrdersByStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { storeId, status, page, pageSize } = req.query;

    if (!storeId || typeof storeId !== 'string') {
      throw new AppError(400, '缺少门店ID参数', 'MISSING_STORE_ID');
    }
    if (!status || typeof status !== 'string') {
      throw new AppError(400, '缺少订单状态参数', 'MISSING_ORDER_STATUS');
    }

    const validStatuses: OrderStatus[] = ['pending', 'queued', 'called', 'arrived', 'completed', 'cancelled', 'expired'];
    if (!validStatuses.includes(status as OrderStatus)) {
      throw new AppError(400, '无效的订单状态', 'INVALID_ORDER_STATUS');
    }

    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const pageNum = page ? parseInt(page as string, 10) : 1;
    const pageSizeNum = pageSize ? parseInt(pageSize as string, 10) : 10;

    if (isNaN(pageNum) || pageNum < 1) {
      throw new AppError(400, '无效的页码', 'INVALID_PAGE');
    }
    if (isNaN(pageSizeNum) || pageSizeNum < 1 || pageSizeNum > 100) {
      throw new AppError(400, '无效的每页数量', 'INVALID_PAGE_SIZE');
    }

    const result = await operationService.getOrdersByStatus(
      storeIdNum,
      status as OrderStatus,
      pageNum,
      pageSizeNum
    );

    res.json(successResponse(result, '获取订单列表成功'));
  } catch (err) {
    next(err);
  }
}

export async function getStoreList(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { page, pageSize } = req.query;

    const pageNum = page ? parseInt(page as string, 10) : 1;
    const pageSizeNum = pageSize ? parseInt(pageSize as string, 10) : 10;

    if (isNaN(pageNum) || pageNum < 1) {
      throw new AppError(400, '无效的页码', 'INVALID_PAGE');
    }
    if (isNaN(pageSizeNum) || pageSizeNum < 1 || pageSizeNum > 100) {
      throw new AppError(400, '无效的每页数量', 'INVALID_PAGE_SIZE');
    }

    const result = await operationService.getStoreList(pageNum, pageSizeNum);

    res.json(successResponse(result, '获取门店列表成功'));
  } catch (err) {
    next(err);
  }
}

export async function createStore(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { name, address, capacity, processingTime } = req.body;

    if (!name || typeof name !== 'string') {
      throw new AppError(400, '缺少门店名称', 'MISSING_STORE_NAME');
    }
    if (capacity === undefined || typeof capacity !== 'number' || capacity < 1) {
      throw new AppError(400, '无效的门店容量', 'INVALID_CAPACITY');
    }
    if (processingTime === undefined || typeof processingTime !== 'number' || processingTime < 1) {
      throw new AppError(400, '无效的处理时间', 'INVALID_PROCESSING_TIME');
    }

    const result = await operationService.createStore({
      name,
      address: address || '',
      capacity,
      processingTime,
    });

    logger.info('门店创建成功', { storeId: result.id, name });

    res.status(201).json(successResponse(result, '门店创建成功'));
  } catch (err) {
    next(err);
  }
}

export async function updateStore(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = req.params.id;
    if (Array.isArray(idParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(idParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { name, address, status, capacity, processingTime } = req.body;

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim() === '') {
        throw new AppError(400, '无效的门店名称', 'INVALID_STORE_NAME');
      }
      updateData.name = name;
    }
    if (address !== undefined) {
      if (typeof address !== 'string') {
        throw new AppError(400, '无效的地址', 'INVALID_ADDRESS');
      }
      updateData.address = address;
    }
    if (status !== undefined) {
      const validStatuses = ['open', 'paused', 'closed'];
      if (!validStatuses.includes(status)) {
        throw new AppError(400, '无效的门店状态', 'INVALID_STORE_STATUS');
      }
      updateData.status = status;
    }
    if (capacity !== undefined) {
      if (typeof capacity !== 'number' || capacity < 1) {
        throw new AppError(400, '无效的门店容量', 'INVALID_CAPACITY');
      }
      updateData.capacity = capacity;
    }
    if (processingTime !== undefined) {
      if (typeof processingTime !== 'number' || processingTime < 1) {
        throw new AppError(400, '无效的处理时间', 'INVALID_PROCESSING_TIME');
      }
      updateData.processingTime = processingTime;
    }

    if (Object.keys(updateData).length === 0) {
      throw new AppError(400, '没有提供有效的更新数据', 'NO_UPDATE_DATA');
    }

    const result = await operationService.updateStore(storeId, updateData);

    res.json(successResponse(result, '门店更新成功'));
  } catch (err) {
    next(err);
  }
}

export async function getWeeklyStatistics(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = req.params.storeId;
    if (Array.isArray(idParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(idParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { startDate, endDate } = req.query;
    if (!startDate || typeof startDate !== 'string') {
      throw new AppError(400, '缺少开始日期参数', 'MISSING_START_DATE');
    }
    if (!endDate || typeof endDate !== 'string') {
      throw new AppError(400, '缺少结束日期参数', 'MISSING_END_DATE');
    }

    const result = await operationService.getWeeklyStatistics(storeId, startDate, endDate);

    res.json(successResponse(result, '获取周/月统计数据成功'));
  } catch (err) {
    next(err);
  }
}

export async function getStoreComparisonStatistics(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { startDate, endDate } = req.query;
    if (!startDate || typeof startDate !== 'string') {
      throw new AppError(400, '缺少开始日期参数', 'MISSING_START_DATE');
    }
    if (!endDate || typeof endDate !== 'string') {
      throw new AppError(400, '缺少结束日期参数', 'MISSING_END_DATE');
    }

    const result = await operationService.getStoreComparisonStatistics(startDate, endDate);

    res.json(successResponse(result, '获取门店对比统计成功'));
  } catch (err) {
    next(err);
  }
}

export async function checkPeakWarning(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = req.params.storeId;
    if (Array.isArray(idParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(idParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const result = await operationService.checkPeakWarning(storeId);

    res.json(successResponse(result, '获取峰值预警成功'));
  } catch (err) {
    next(err);
  }
}

export async function exportStatisticsReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = req.params.storeId;
    if (Array.isArray(idParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(idParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { startDate, endDate, format } = req.query;
    if (!startDate || typeof startDate !== 'string') {
      throw new AppError(400, '缺少开始日期参数', 'MISSING_START_DATE');
    }
    if (!endDate || typeof endDate !== 'string') {
      throw new AppError(400, '缺少结束日期参数', 'MISSING_END_DATE');
    }
    if (format && typeof format !== 'string') {
      throw new AppError(400, '格式参数不正确', 'INVALID_FORMAT');
    }

    const result = await operationService.exportStatisticsReport(
      storeId,
      startDate,
      endDate,
      format || 'csv'
    );

    res.json(successResponse(result, '导出统计报表成功'));
  } catch (err) {
    next(err);
  }
}

export async function getMonthlyTrend(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const idParam = req.params.storeId;
    if (Array.isArray(idParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(idParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { year, month } = req.query;
    if (!year || typeof year !== 'string') {
      throw new AppError(400, '缺少年份参数', 'MISSING_YEAR');
    }
    if (!month || typeof month !== 'string') {
      throw new AppError(400, '缺少月份参数', 'MISSING_MONTH');
    }

    const yearNum = parseInt(year, 10);
    const monthNum = parseInt(month, 10);

    if (isNaN(yearNum) || yearNum < 2000 || yearNum > 2100) {
      throw new AppError(400, '无效的年份', 'INVALID_YEAR');
    }
    if (isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
      throw new AppError(400, '无效的月份', 'INVALID_MONTH');
    }

    const result = await operationService.getMonthlyTrend(storeId, yearNum, monthNum);

    res.json(successResponse(result, '获取月度趋势成功'));
  } catch (err) {
    next(err);
  }
}

export default {
  verifyOrder,
  getStoreDashboard,
  getStatistics,
  getOrdersByStatus,
  getStoreList,
  createStore,
  updateStore,
  getWeeklyStatistics,
  getStoreComparisonStatistics,
  checkPeakWarning,
  exportStatisticsReport,
  getMonthlyTrend,
};
