import Database from 'better-sqlite3';
import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';
import StoreModel from '../../models/StoreModel';
import StoreApiKeyModel from '../../models/StoreApiKeyModel';
import ApiCallLogModel from '../../models/ApiCallLogModel';
import type { StoreApiKey } from '../../models/StoreApiKeyModel';
import type { ApiCallLog } from '../../models/ApiCallLogModel';
import type { PaginationResponse } from '../../types/index';

interface StoreApiKeyResponse {
  id: string;
  storeId: string;
  apiKey: string;
  secret: string;
  name?: string;
  status: string;
  expiresAt?: string;
  createdAt: string;
  lastUsedAt?: string;
}

interface ApiCallLogResponse {
  id: string;
  storeId?: string;
  apiKeyId?: string;
  endpoint: string;
  method: string;
  requestBody?: string;
  responseBody?: string;
  statusCode?: number;
  ipAddress?: string;
  userAgent?: string;
  durationMs?: number;
  createdAt: string;
}

interface StoreConfigResponse {
  id: string;
  defaultCallbackUrl?: string;
  notificationChannels?: string[];
}

let countApiCallLogsByStoreIdStmt: Database.Statement | null = null;
let countApiCallLogsByStoreIdAndDateRangeStmt: Database.Statement | null = null;

function getCountApiCallLogsByStoreIdStmt(): Database.Statement {
  if (!countApiCallLogsByStoreIdStmt) {
    countApiCallLogsByStoreIdStmt = db.prepare(`
      SELECT COUNT(*) as count FROM api_call_logs WHERE store_id = ?
    `);
  }
  return countApiCallLogsByStoreIdStmt;
}

function getCountApiCallLogsByStoreIdAndDateRangeStmt(): Database.Statement {
  if (!countApiCallLogsByStoreIdAndDateRangeStmt) {
    countApiCallLogsByStoreIdAndDateRangeStmt = db.prepare(`
      SELECT COUNT(*) as count FROM api_call_logs 
      WHERE store_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?
    `);
  }
  return countApiCallLogsByStoreIdAndDateRangeStmt;
}

function toStoreApiKeyResponse(key: StoreApiKey): StoreApiKeyResponse {
  return {
    id: String(key.id!),
    storeId: String(key.store_id),
    apiKey: key.api_key,
    secret: key.secret,
    name: key.name || undefined,
    status: key.status || 'active',
    expiresAt: key.expires_at || undefined,
    createdAt: key.created_at || new Date().toISOString(),
    lastUsedAt: key.last_used_at || undefined,
  };
}

function toApiCallLogResponse(log: ApiCallLog): ApiCallLogResponse {
  return {
    id: String(log.id!),
    storeId: log.store_id ? String(log.store_id) : undefined,
    apiKeyId: log.api_key_id ? String(log.api_key_id) : undefined,
    endpoint: log.endpoint,
    method: log.method,
    requestBody: log.request_body || undefined,
    responseBody: log.response_body || undefined,
    statusCode: log.status_code ?? undefined,
    ipAddress: log.ip_address || undefined,
    userAgent: log.user_agent || undefined,
    durationMs: log.duration_ms ?? undefined,
    createdAt: log.created_at || new Date().toISOString(),
  };
}

function parseNotificationChannels(channels?: string): string[] | undefined {
  if (!channels) return undefined;
  try {
    return JSON.parse(channels);
  } catch {
    return [channels];
  }
}

function validateStoreExists(storeId: number): void {
  const store = StoreModel.findById(storeId);
  if (!store) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }
}

export async function createApiKey(
  storeId: number,
  name?: string,
  expiresAt?: string
): Promise<StoreApiKeyResponse> {
  validateStoreExists(storeId);

  const apiKey = StoreApiKeyModel.create({
    store_id: storeId,
    name,
    expires_at: expiresAt,
  });

  logger.info('API密钥创建成功', { storeId, keyId: apiKey.id });

  return toStoreApiKeyResponse(apiKey);
}

export async function listApiKeys(storeId: number): Promise<StoreApiKeyResponse[]> {
  validateStoreExists(storeId);

  const keys = StoreApiKeyModel.findByStoreId(storeId);

  logger.info('查询API密钥列表', { storeId, count: keys.length });

  return keys.map(toStoreApiKeyResponse);
}

export async function revokeApiKey(id: number): Promise<StoreApiKeyResponse> {
  const existing = StoreApiKeyModel.findById(id);
  if (!existing) {
    throw new AppError(404, 'API密钥不存在', 'API_KEY_NOT_FOUND');
  }

  validateStoreExists(existing.store_id);

  const updated = StoreApiKeyModel.update(id, { status: 'inactive' });
  if (!updated) {
    throw new AppError(500, 'API密钥吊销失败', 'API_KEY_REVOKE_FAILED');
  }

  logger.info('API密钥已吊销', { keyId: id, storeId: existing.store_id });

  return toStoreApiKeyResponse(updated);
}

export async function getApiCallLogs(
  storeId: number,
  startDate?: string,
  endDate?: string,
  page = 1,
  pageSize = 20
): Promise<PaginationResponse<ApiCallLogResponse>> {
  validateStoreExists(storeId);

  if (page < 1) {
    throw new AppError(400, '页码必须大于0', 'INVALID_PAGE');
  }
  if (pageSize < 1 || pageSize > 100) {
    throw new AppError(400, '每页数量必须在1到100之间', 'INVALID_PAGE_SIZE');
  }

  const offset = (page - 1) * pageSize;

  let logs: ApiCallLog[];
  let total: number;

  if (startDate && endDate) {
    logs = ApiCallLogModel.findByStoreIdAndDateRange(storeId, startDate, endDate, pageSize, offset);
    const countResult = getCountApiCallLogsByStoreIdAndDateRangeStmt().get(storeId, startDate, endDate) as { count: number };
    total = countResult.count;
  } else {
    logs = ApiCallLogModel.findByStoreId(storeId, pageSize, offset);
    const countResult = getCountApiCallLogsByStoreIdStmt().get(storeId) as { count: number };
    total = countResult.count;
  }

  const totalPages = Math.ceil(total / pageSize);

  logger.info('查询API调用日志', { storeId, startDate, endDate, page, pageSize, total });

  return {
    data: logs.map(toApiCallLogResponse),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function updateStoreConfig(
  storeId: number,
  config: {
    default_callback_url?: string;
    notification_channels?: string[];
  }
): Promise<StoreConfigResponse> {
  validateStoreExists(storeId);

  if (config.default_callback_url !== undefined && typeof config.default_callback_url !== 'string') {
    throw new AppError(400, '默认回调URL格式不正确', 'INVALID_CALLBACK_URL');
  }

  if (config.notification_channels !== undefined && !Array.isArray(config.notification_channels)) {
    throw new AppError(400, '通知渠道必须是数组', 'INVALID_NOTIFICATION_CHANNELS');
  }

  const updateData: Partial<{
    default_callback_url: string;
    notification_channels: string;
  }> = {};

  if (config.default_callback_url !== undefined) {
    updateData.default_callback_url = config.default_callback_url;
  }

  if (config.notification_channels !== undefined) {
    updateData.notification_channels = JSON.stringify(config.notification_channels);
  }

  const updated = StoreModel.update(storeId, updateData);
  if (!updated) {
    throw new AppError(500, '门店配置更新失败', 'STORE_CONFIG_UPDATE_FAILED');
  }

  logger.info('门店配置更新成功', { storeId });

  return {
    id: String(storeId),
    defaultCallbackUrl: updated.default_callback_url || undefined,
    notificationChannels: parseNotificationChannels(updated.notification_channels),
  };
}

export default {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  getApiCallLogs,
  updateStoreConfig,
};
