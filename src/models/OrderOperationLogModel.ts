import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface OrderOperationLog {
  id?: number;
  order_id: number;
  operation: string;
  operator?: string;
  old_status?: string;
  new_status?: string;
  details?: string;
  created_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByOrderIdStmt: Database.Statement | null = null;
let findByOperationStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO order_operation_logs (order_id, operation, operator, old_status, new_status, details)
      VALUES (@order_id, @operation, @operator, @old_status, @new_status, @details)
    `);
  }
  return insertStmt;
}

function getFindByOrderIdStmt(): Database.Statement {
  if (!findByOrderIdStmt) {
    findByOrderIdStmt = db.prepare(`
      SELECT * FROM order_operation_logs WHERE order_id = ? ORDER BY created_at DESC LIMIT ?
    `);
  }
  return findByOrderIdStmt;
}

function getFindByOperationStmt(): Database.Statement {
  if (!findByOperationStmt) {
    findByOperationStmt = db.prepare(`
      SELECT * FROM order_operation_logs 
      WHERE order_id = ? AND operation = ? 
      ORDER BY created_at DESC 
      LIMIT 1
    `);
  }
  return findByOperationStmt;
}

function create(log: Omit<OrderOperationLog, 'id' | 'created_at'>): OrderOperationLog {
  const result = getInsertStmt().run({
    order_id: log.order_id,
    operation: log.operation,
    operator: log.operator ?? null,
    old_status: log.old_status ?? null,
    new_status: log.new_status ?? null,
    details: log.details ?? null,
  });
  return { id: result.lastInsertRowid as number, ...log } as OrderOperationLog;
}

function findByOrderId(orderId: number, limit = 50): OrderOperationLog[] {
  return getFindByOrderIdStmt().all(orderId, limit) as OrderOperationLog[];
}

function findLastOperation(orderId: number, operation: string): OrderOperationLog | undefined {
  return getFindByOperationStmt().get(orderId, operation) as OrderOperationLog | undefined;
}

export { create, findByOrderId, findLastOperation };
export default { create, findByOrderId, findLastOperation };
