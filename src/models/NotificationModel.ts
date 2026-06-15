import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface NotificationLog {
  id?: number;
  store_id?: number | null;
  order_id: number;
  type: string;
  channel: string;
  content: string;
  recipient?: string | null;
  sent_at?: string;
  status?: string;
  retry_count?: number | null;
  error_message?: string | null;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findAllStmt: Database.Statement | null = null;
let findByStoreIdAndDateRangeStmt: Database.Statement | null = null;
let countByStoreIdAndDateStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let updateRetryStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO notification_logs (store_id, order_id, type, channel, content, recipient, status, retry_count, error_message)
      VALUES (@store_id, @order_id, @type, @channel, @content, @recipient, @status, @retry_count, @error_message)
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM notification_logs WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindAllStmt(): Database.Statement {
  if (!findAllStmt) {
    findAllStmt = db.prepare(`
      SELECT * FROM notification_logs ORDER BY sent_at DESC
    `);
  }
  return findAllStmt;
}

function getFindByStoreIdAndDateRangeStmt(): Database.Statement {
  if (!findByStoreIdAndDateRangeStmt) {
    findByStoreIdAndDateRangeStmt = db.prepare(`
      SELECT * FROM notification_logs 
      WHERE store_id = ? AND DATE(sent_at) >= ? AND DATE(sent_at) <= ?
      ORDER BY sent_at DESC 
      LIMIT ? OFFSET ?
    `);
  }
  return findByStoreIdAndDateRangeStmt;
}

function getCountByStoreIdAndDateStmt(): Database.Statement {
  if (!countByStoreIdAndDateStmt) {
    countByStoreIdAndDateStmt = db.prepare(`
      SELECT COUNT(*) as count FROM notification_logs WHERE store_id = ? AND DATE(sent_at) = ?
    `);
  }
  return countByStoreIdAndDateStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE notification_logs
      SET store_id = @store_id,
          order_id = @order_id,
          type = @type,
          channel = @channel,
          content = @content,
          recipient = @recipient,
          status = @status,
          retry_count = @retry_count,
          error_message = @error_message
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function getUpdateRetryStmt(): Database.Statement {
  if (!updateRetryStmt) {
    updateRetryStmt = db.prepare(`
      UPDATE notification_logs
      SET status = @status,
          retry_count = @retry_count,
          error_message = @error_message
      WHERE id = @id
    `);
  }
  return updateRetryStmt;
}

function getDeleteStmt(): Database.Statement {
  if (!deleteStmt) {
    deleteStmt = db.prepare(`
      DELETE FROM notification_logs WHERE id = ?
    `);
  }
  return deleteStmt;
}

function create(log: Omit<NotificationLog, 'id' | 'sent_at'>): NotificationLog {
  const result = getInsertStmt().run({
    store_id: log.store_id ?? null,
    order_id: log.order_id,
    type: log.type,
    channel: log.channel,
    content: log.content,
    recipient: log.recipient ?? null,
    status: log.status || 'sent',
    retry_count: log.retry_count ?? 0,
    error_message: log.error_message ?? null,
  });
  return findById(result.lastInsertRowid as number) as NotificationLog;
}

function findById(id: number): NotificationLog | undefined {
  return getFindByIdStmt().get(id) as NotificationLog | undefined;
}

function findAll(): NotificationLog[] {
  return getFindAllStmt().all() as NotificationLog[];
}

function findByStoreIdAndDateRange(storeId: number, startDate: string, endDate: string, limit = 100, offset = 0): NotificationLog[] {
  return getFindByStoreIdAndDateRangeStmt().all(storeId, startDate, endDate, limit, offset) as NotificationLog[];
}

function countByStoreIdAndDate(storeId: number, date: string): number {
  const result = getCountByStoreIdAndDateStmt().get(storeId, date) as { count: number };
  return result.count;
}

function update(id: number, log: Partial<Omit<NotificationLog, 'id' | 'sent_at'>>): NotificationLog | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateStmt().run({
    id,
    store_id: log.store_id ?? existing.store_id ?? null,
    order_id: log.order_id ?? existing.order_id,
    type: log.type ?? existing.type,
    channel: log.channel ?? existing.channel,
    content: log.content ?? existing.content,
    recipient: log.recipient ?? existing.recipient ?? null,
    status: log.status ?? existing.status ?? 'sent',
    retry_count: log.retry_count ?? existing.retry_count ?? 0,
    error_message: log.error_message ?? existing.error_message ?? null,
  });

  return findById(id);
}

function updateRetry(id: number, data: Partial<Pick<NotificationLog, 'status' | 'retry_count' | 'error_message'>>): NotificationLog | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateRetryStmt().run({
    id,
    status: data.status ?? existing.status ?? 'sent',
    retry_count: data.retry_count ?? existing.retry_count ?? 0,
    error_message: data.error_message ?? existing.error_message ?? null,
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findAll, findByStoreIdAndDateRange, countByStoreIdAndDate, update, updateRetry, remove };
export default { create, findById, findAll, findByStoreIdAndDateRange, countByStoreIdAndDate, update, updateRetry, remove };
