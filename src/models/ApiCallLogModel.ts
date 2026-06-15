import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface ApiCallLog {
  id?: number;
  store_id?: number | null;
  api_key_id?: number | null;
  endpoint: string;
  method: string;
  request_body?: string | null;
  response_body?: string | null;
  status_code?: number | null;
  ip_address?: string | null;
  user_agent?: string | null;
  duration_ms?: number | null;
  created_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByStoreIdStmt: Database.Statement | null = null;
let findByStoreIdAndDateRangeStmt: Database.Statement | null = null;
let countByStoreIdAndDateStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO api_call_logs (store_id, api_key_id, endpoint, method, request_body, response_body, status_code, ip_address, user_agent, duration_ms)
      VALUES (@store_id, @api_key_id, @endpoint, @method, @request_body, @response_body, @status_code, @ip_address, @user_agent, @duration_ms)
    `);
  }
  return insertStmt;
}

function getFindByStoreIdStmt(): Database.Statement {
  if (!findByStoreIdStmt) {
    findByStoreIdStmt = db.prepare(`
      SELECT * FROM api_call_logs 
      WHERE store_id = ? 
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `);
  }
  return findByStoreIdStmt;
}

function getFindByStoreIdAndDateRangeStmt(): Database.Statement {
  if (!findByStoreIdAndDateRangeStmt) {
    findByStoreIdAndDateRangeStmt = db.prepare(`
      SELECT * FROM api_call_logs 
      WHERE store_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `);
  }
  return findByStoreIdAndDateRangeStmt;
}

function getCountByStoreIdAndDateStmt(): Database.Statement {
  if (!countByStoreIdAndDateStmt) {
    countByStoreIdAndDateStmt = db.prepare(`
      SELECT COUNT(*) as count FROM api_call_logs WHERE store_id = ? AND DATE(created_at) = ?
    `);
  }
  return countByStoreIdAndDateStmt;
}

function create(log: Omit<ApiCallLog, 'id' | 'created_at'>): ApiCallLog {
  const result = getInsertStmt().run({
    store_id: log.store_id ?? null,
    api_key_id: log.api_key_id ?? null,
    endpoint: log.endpoint,
    method: log.method,
    request_body: log.request_body ?? null,
    response_body: log.response_body ?? null,
    status_code: log.status_code ?? null,
    ip_address: log.ip_address ?? null,
    user_agent: log.user_agent ?? null,
    duration_ms: log.duration_ms ?? null,
  });
  return { id: result.lastInsertRowid as number, ...log } as ApiCallLog;
}

function findByStoreId(storeId: number, limit = 50, offset = 0): ApiCallLog[] {
  return getFindByStoreIdStmt().all(storeId, limit, offset) as ApiCallLog[];
}

function findByStoreIdAndDateRange(storeId: number, startDate: string, endDate: string, limit = 100, offset = 0): ApiCallLog[] {
  return getFindByStoreIdAndDateRangeStmt().all(storeId, startDate, endDate, limit, offset) as ApiCallLog[];
}

function countByStoreIdAndDate(storeId: number, date: string): number {
  const result = getCountByStoreIdAndDateStmt().get(storeId, date) as { count: number };
  return result.count;
}

export { create, findByStoreId, findByStoreIdAndDateRange, countByStoreIdAndDate };
export default { create, findByStoreId, findByStoreIdAndDateRange, countByStoreIdAndDate };
