import { Request, Response, NextFunction } from 'express';
import ApiCallLogModel from '../models/ApiCallLogModel';
import OrderModel from '../models/OrderModel';
import { logger } from '../utils/logger';

function extractOrderIdFromUrl(url: string): number | null {
  const patterns = [
    /\/orders\/(\d+)/,
    /\/order\/(\d+)/,
  ];
  
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      const id = parseInt(match[1], 10);
      if (!isNaN(id) && id > 0) return id;
    }
  }
  return null;
}

function extractStoreId(req: Request): number | null {
  const url = req.originalUrl;
  
  const patterns = [
    /\/stores\/(\d+)/,
    /\/store\/(\d+)/,
    /\/storeId[=/](\d+)/,
  ];
  
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      const id = parseInt(match[1], 10);
      if (!isNaN(id) && id > 0) return id;
    }
  }
  
  if (req.body && req.body.storeId) {
    const id = parseInt(req.body.storeId, 10);
    if (!isNaN(id) && id > 0) return id;
  }
  
  if (req.query.storeId) {
    const id = parseInt(req.query.storeId as string, 10);
    if (!isNaN(id) && id > 0) return id;
  }
  
  if (req.params.storeId) {
    const storeIdParam = Array.isArray(req.params.storeId) ? req.params.storeId[0] : req.params.storeId;
    const id = parseInt(storeIdParam, 10);
    if (!isNaN(id) && id > 0) return id;
  }
  
  const orderId = extractOrderIdFromUrl(url);
  if (orderId) {
    try {
      const order = OrderModel.findById(orderId);
      if (order && order.store_id) {
        return order.store_id;
      }
    } catch {
    }
  }
  
  return null;
}

function sanitizeBody(body: unknown): string | undefined {
  if (!body) return undefined;
  
  try {
    const obj = typeof body === 'string' ? JSON.parse(body) : body;
    
    const sensitiveFields = ['password', 'token', 'secret', 'api_key', 'api_secret', 'credit_card', 'phone'];
    
    const sanitize = (value: unknown): unknown => {
      if (Array.isArray(value)) {
        return value.map(sanitize);
      }
      if (value && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
          if (sensitiveFields.some(f => key.toLowerCase().includes(f))) {
            result[key] = '***MASKED***';
          } else {
            result[key] = sanitize(val);
          }
        }
        return result;
      }
      return value;
    };
    
    return JSON.stringify(sanitize(obj));
  } catch {
    return typeof body === 'string' ? body : JSON.stringify(body);
  }
}

function apiCallLogger(req: Request, res: Response, next: NextFunction): void {
  if (req.path === '/health') {
    next();
    return;
  }

  const startTime = Date.now();
  const storeId = extractStoreId(req);
  const endpoint = req.baseUrl + req.path;
  const method = req.method;
  const ipAddress = req.ip || req.socket.remoteAddress;
  const userAgent = req.get('user-agent');
  
  const requestBody = sanitizeBody(req.body);

  const originalSend = res.send.bind(res);
  let responseBody: string | undefined;

  res.send = function (body: unknown): Response {
    if (body !== undefined) {
      responseBody = sanitizeBody(body);
    }
    return originalSend(body);
  };

  res.on('finish', () => {
    try {
      const durationMs = Date.now() - startTime;
      
      ApiCallLogModel.create({
        store_id: storeId,
        endpoint,
        method,
        request_body: requestBody,
        response_body: responseBody,
        status_code: res.statusCode,
        ip_address: ipAddress,
        user_agent: userAgent,
        duration_ms: durationMs,
      });
    } catch (err) {
      logger.warn('记录API调用日志失败', { error: err instanceof Error ? err.message : String(err) });
    }
  });

  next();
}

export { apiCallLogger };
export default apiCallLogger;
