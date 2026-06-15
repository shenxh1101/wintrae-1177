import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';
import * as storeAdminService from './store-admin.service';

export async function createStoreApiKey(
  req: Request<{ storeId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const storeIdParam = req.params.storeId;
    if (Array.isArray(storeIdParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(storeIdParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { name, expiresAt } = req.body;

    if (name !== undefined && (typeof name !== 'string' || name.trim() === '')) {
      throw new AppError(400, '密钥名称格式不正确', 'INVALID_API_KEY_NAME');
    }

    if (expiresAt !== undefined && typeof expiresAt !== 'string') {
      throw new AppError(400, '过期时间格式不正确', 'INVALID_EXPIRES_AT');
    }

    const result = await storeAdminService.createApiKey(storeId, name, expiresAt);

    logger.info('门店API密钥创建成功', { storeId, keyId: result.id });

    res.status(201).json(successResponse(result, 'API密钥创建成功'));
  } catch (err) {
    next(err);
  }
}

export async function listStoreApiKeys(
  req: Request<{ storeId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const storeIdParam = req.params.storeId;
    if (Array.isArray(storeIdParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(storeIdParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const result = await storeAdminService.listApiKeys(storeId);

    logger.info('查询门店API密钥列表', { storeId, count: result.length });

    res.json(successResponse(result, '查询成功'));
  } catch (err) {
    next(err);
  }
}

export async function revokeStoreApiKey(
  req: Request<{ storeId: string; keyId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const storeIdParam = req.params.storeId;
    if (Array.isArray(storeIdParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(storeIdParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const keyIdParam = req.params.keyId;
    if (Array.isArray(keyIdParam)) {
      throw new AppError(400, '无效的密钥ID', 'INVALID_API_KEY_ID');
    }
    const keyId = parseInt(keyIdParam, 10);
    if (isNaN(keyId)) {
      throw new AppError(400, '无效的密钥ID', 'INVALID_API_KEY_ID');
    }

    const result = await storeAdminService.revokeApiKey(keyId);

    logger.info('门店API密钥已吊销', { storeId, keyId });

    res.json(successResponse(result, 'API密钥已吊销'));
  } catch (err) {
    next(err);
  }
}

export async function getStoreApiCallLogs(
  req: Request<{ storeId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const storeIdParam = req.params.storeId;
    if (Array.isArray(storeIdParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(storeIdParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { startDate, endDate, page, pageSize } = req.query;

    if (startDate !== undefined && typeof startDate !== 'string') {
      throw new AppError(400, '开始日期参数格式不正确', 'INVALID_START_DATE');
    }
    if (endDate !== undefined && typeof endDate !== 'string') {
      throw new AppError(400, '结束日期参数格式不正确', 'INVALID_END_DATE');
    }

    const pageNum = page ? parseInt(page as string, 10) : 1;
    const pageSizeNum = pageSize ? parseInt(pageSize as string, 10) : 20;

    if (isNaN(pageNum) || pageNum < 1) {
      throw new AppError(400, '无效的页码', 'INVALID_PAGE');
    }
    if (isNaN(pageSizeNum) || pageSizeNum < 1 || pageSizeNum > 100) {
      throw new AppError(400, '无效的每页数量', 'INVALID_PAGE_SIZE');
    }

    const result = await storeAdminService.getApiCallLogs(
      storeId,
      startDate,
      endDate,
      pageNum,
      pageSizeNum
    );

    logger.info('查询门店API调用日志', { storeId, startDate, endDate, page: pageNum, pageSize: pageSizeNum });

    res.json(successResponse(result, '查询成功'));
  } catch (err) {
    next(err);
  }
}

export async function updateStoreConfig(
  req: Request<{ storeId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const storeIdParam = req.params.storeId;
    if (Array.isArray(storeIdParam)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }
    const storeId = parseInt(storeIdParam, 10);
    if (isNaN(storeId)) {
      throw new AppError(400, '无效的门店ID', 'INVALID_STORE_ID');
    }

    const { defaultCallbackUrl, notificationChannels } = req.body;

    if (defaultCallbackUrl !== undefined && typeof defaultCallbackUrl !== 'string') {
      throw new AppError(400, '默认回调URL格式不正确', 'INVALID_CALLBACK_URL');
    }

    if (notificationChannels !== undefined && !Array.isArray(notificationChannels)) {
      throw new AppError(400, '通知渠道必须是数组', 'INVALID_NOTIFICATION_CHANNELS');
    }

    const config: {
      default_callback_url?: string;
      notification_channels?: string[];
    } = {};

    if (defaultCallbackUrl !== undefined) {
      config.default_callback_url = defaultCallbackUrl;
    }
    if (notificationChannels !== undefined) {
      config.notification_channels = notificationChannels;
    }

    if (Object.keys(config).length === 0) {
      throw new AppError(400, '没有提供有效的更新数据', 'NO_UPDATE_DATA');
    }

    const result = await storeAdminService.updateStoreConfig(storeId, config);

    logger.info('门店配置更新成功', { storeId });

    res.json(successResponse(result, '门店配置更新成功'));
  } catch (err) {
    next(err);
  }
}

export default {
  createStoreApiKey,
  listStoreApiKeys,
  revokeStoreApiKey,
  getStoreApiCallLogs,
  updateStoreConfig,
};
