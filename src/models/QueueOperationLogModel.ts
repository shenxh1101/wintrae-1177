import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface QueueOperationLog {
  id?: number;
  store_id: number;
  order_id?: number;
  operation: string;
  operator?: string;
  old_position?: number;
  new_position?: number;
  old_priority?: number;
  new_priority?: number;
  details?: string;
  created_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByStoreIdStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO queue_operation_logs (store_id, order_id, operation, operator, old_position, new_position, old_priority, new_priority, details)
      VALUES (@store_id, @order_id, @operation, @operator, @old_position, @new_position, @old_priority, @new_priority, @details)
    `);
  }
  return insertStmt;
}

function getFindByStoreIdStmt(): Database.Statement {
  if (!findByStoreIdStmt) {
    findByStoreIdStmt = db.prepare(`
      SELECT * FROM queue_operation_logs WHERE store_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?
    `);
  }
  return findByStoreIdStmt;
}

function create(log: Omit<QueueOperationLog, 'id' | 'created_at'>): QueueOperationLog {
  const result = getInsertStmt().run({
    store_id: log.store_id,
    order_id: log.order_id ?? null,
    operation: log.operation,
    operator: log.operator ?? null,
    old_position: log.old_position ?? null,
    new_position: log.new_position ?? null,
    old_priority: log.old_priority ?? null,
    new_priority: log.new_priority ?? null,
    details: log.details ?? null,
  });
  return { id: result.lastInsertRowid as number, ...log } as QueueOperationLog;
}

function findByStoreId(storeId: number, limit = 50, offset = 0): QueueOperationLog[] {
  return getFindByStoreIdStmt().all(storeId, limit, offset) as QueueOperationLog[];
}

export { create, findByStoreId };
export default { create, findByStoreId };
