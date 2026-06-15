import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface CallbackLog {
  id?: number;
  store_id?: number;
  order_id: number;
  url: string;
  payload?: string;
  status?: string;
  http_status?: number;
  retry_count?: number;
  next_retry_at?: string;
  error_message?: string;
  created_at?: string;
  completed_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findByOrderIdStmt: Database.Statement | null = null;
let findByStoreIdStmt: Database.Statement | null = null;
let findByStoreIdAndDateRangeStmt: Database.Statement | null = null;
let countByStoreIdStmt: Database.Statement | null = null;
let countByStoreIdAndDateRangeStmt: Database.Statement | null = null;
let findPendingForRetryStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO callback_logs (store_id, order_id, url, payload, status, http_status, retry_count, next_retry_at, error_message, completed_at)
      VALUES (@store_id, @order_id, @url, @payload, @status, @http_status, @retry_count, @next_retry_at, @error_message, @completed_at)
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM callback_logs WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindByOrderIdStmt(): Database.Statement {
  if (!findByOrderIdStmt) {
    findByOrderIdStmt = db.prepare(`
      SELECT * FROM callback_logs WHERE order_id = ? ORDER BY created_at DESC
    `);
  }
  return findByOrderIdStmt;
}

function getFindByStoreIdStmt(): Database.Statement {
  if (!findByStoreIdStmt) {
    findByStoreIdStmt = db.prepare(`
      SELECT * FROM callback_logs WHERE store_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?
    `);
  }
  return findByStoreIdStmt;
}

function getCountByStoreIdStmt(): Database.Statement {
  if (!countByStoreIdStmt) {
    countByStoreIdStmt = db.prepare(`
      SELECT COUNT(*) as count FROM callback_logs WHERE store_id = ?
    `);
  }
  return countByStoreIdStmt;
}

function getFindByStoreIdAndDateRangeStmt(): Database.Statement {
  if (!findByStoreIdAndDateRangeStmt) {
    findByStoreIdAndDateRangeStmt = db.prepare(`
      SELECT * FROM callback_logs 
      WHERE store_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `);
  }
  return findByStoreIdAndDateRangeStmt;
}

function getCountByStoreIdAndDateRangeStmt(): Database.Statement {
  if (!countByStoreIdAndDateRangeStmt) {
    countByStoreIdAndDateRangeStmt = db.prepare(`
      SELECT COUNT(*) as count FROM callback_logs 
      WHERE store_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?
    `);
  }
  return countByStoreIdAndDateRangeStmt;
}

function getFindPendingForRetryStmt(): Database.Statement {
  if (!findPendingForRetryStmt) {
    findPendingForRetryStmt = db.prepare(`
      SELECT * FROM callback_logs 
      WHERE status IN ('pending', 'failed') 
        AND retry_count < 3
        AND (next_retry_at IS NULL OR next_retry_at <= CURRENT_TIMESTAMP)
      ORDER BY created_at ASC
      LIMIT 50
    `);
  }
  return findPendingForRetryStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE callback_logs
      SET status = @status,
          http_status = @http_status,
          retry_count = @retry_count,
          next_retry_at = @next_retry_at,
          error_message = @error_message,
          completed_at = @completed_at
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function create(log: Omit<CallbackLog, 'id' | 'created_at'>): CallbackLog {
  const result = getInsertStmt().run({
    store_id: log.store_id ?? null,
    order_id: log.order_id,
    url: log.url,
    payload: log.payload ?? null,
    status: log.status || 'pending',
    http_status: log.http_status ?? null,
    retry_count: log.retry_count ?? 0,
    next_retry_at: log.next_retry_at ?? null,
    error_message: log.error_message ?? null,
    completed_at: log.completed_at ?? null,
  });
  return findById(result.lastInsertRowid as number) as CallbackLog;
}

function findById(id: number): CallbackLog | undefined {
  return getFindByIdStmt().get(id) as CallbackLog | undefined;
}

function findByOrderId(orderId: number): CallbackLog[] {
  return getFindByOrderIdStmt().all(orderId) as CallbackLog[];
}

function findByStoreId(storeId: number, limit = 50, offset = 0): CallbackLog[] {
  return getFindByStoreIdStmt().all(storeId, limit, offset) as CallbackLog[];
}

function findByStoreIdAndDateRange(storeId: number, startDate: string, endDate: string, limit = 50, offset = 0): CallbackLog[] {
  return getFindByStoreIdAndDateRangeStmt().all(storeId, startDate, endDate, limit, offset) as CallbackLog[];
}

function countByStoreId(storeId: number): number {
  const result = getCountByStoreIdStmt().get(storeId) as { count: number };
  return result.count;
}

function countByStoreIdAndDateRange(storeId: number, startDate: string, endDate: string): number {
  const result = getCountByStoreIdAndDateRangeStmt().get(storeId, startDate, endDate) as { count: number };
  return result.count;
}

function findPendingForRetry(): CallbackLog[] {
  return getFindPendingForRetryStmt().all() as CallbackLog[];
}

function update(id: number, data: Partial<Pick<CallbackLog, 'status' | 'http_status' | 'retry_count' | 'next_retry_at' | 'error_message' | 'completed_at'>>): CallbackLog | undefined {
  const existing = findById(id);
  if (!existing) return undefined;
  
  getUpdateStmt().run({
    id,
    status: data.status ?? existing.status ?? 'pending',
    http_status: data.http_status ?? existing.http_status ?? null,
    retry_count: data.retry_count ?? existing.retry_count ?? 0,
    next_retry_at: data.next_retry_at ?? existing.next_retry_at ?? null,
    error_message: data.error_message ?? existing.error_message ?? null,
    completed_at: data.completed_at ?? existing.completed_at ?? null,
  });
  
  return findById(id);
}

export { create, findById, findByOrderId, findByStoreId, findByStoreIdAndDateRange, countByStoreId, countByStoreIdAndDateRange, findPendingForRetry, update };
export default { create, findById, findByOrderId, findByStoreId, findByStoreIdAndDateRange, countByStoreId, countByStoreIdAndDateRange, findPendingForRetry, update };
