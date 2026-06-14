import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface QueueEntry {
  id?: number;
  store_id: number;
  order_id: number;
  pickup_number: string;
  priority?: number;
  position: number;
  status?: string;
  created_at?: string;
  called_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findAllStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;
let findByOrderIdStmt: Database.Statement | null = null;
let findWaitingByStoreIdStmt: Database.Statement | null = null;
let countWaitingByStoreIdStmt: Database.Statement | null = null;
let deleteByOrderIdStmt: Database.Statement | null = null;
let updatePositionsAfterStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO queue_entries (store_id, order_id, pickup_number, priority, position, status)
      VALUES (@store_id, @order_id, @pickup_number, @priority, @position, @status)
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM queue_entries WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindAllStmt(): Database.Statement {
  if (!findAllStmt) {
    findAllStmt = db.prepare(`
      SELECT * FROM queue_entries ORDER BY created_at DESC
    `);
  }
  return findAllStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE queue_entries
      SET store_id = @store_id,
          order_id = @order_id,
          pickup_number = @pickup_number,
          priority = @priority,
          position = @position,
          status = @status,
          called_at = @called_at
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function getDeleteStmt(): Database.Statement {
  if (!deleteStmt) {
    deleteStmt = db.prepare(`
      DELETE FROM queue_entries WHERE id = ?
    `);
  }
  return deleteStmt;
}

function getFindByOrderIdStmt(): Database.Statement {
  if (!findByOrderIdStmt) {
    findByOrderIdStmt = db.prepare(`
      SELECT * FROM queue_entries WHERE order_id = ?
    `);
  }
  return findByOrderIdStmt;
}

function getFindWaitingByStoreIdStmt(): Database.Statement {
  if (!findWaitingByStoreIdStmt) {
    findWaitingByStoreIdStmt = db.prepare(`
      SELECT * FROM queue_entries 
      WHERE store_id = ? AND status = 'waiting' 
      ORDER BY priority DESC, created_at ASC
    `);
  }
  return findWaitingByStoreIdStmt;
}

function getCountWaitingByStoreIdStmt(): Database.Statement {
  if (!countWaitingByStoreIdStmt) {
    countWaitingByStoreIdStmt = db.prepare(`
      SELECT COUNT(*) as count FROM queue_entries 
      WHERE store_id = ? AND status = 'waiting'
    `);
  }
  return countWaitingByStoreIdStmt;
}

function getDeleteByOrderIdStmt(): Database.Statement {
  if (!deleteByOrderIdStmt) {
    deleteByOrderIdStmt = db.prepare(`
      DELETE FROM queue_entries WHERE order_id = ?
    `);
  }
  return deleteByOrderIdStmt;
}

function getUpdatePositionsAfterStmt(): Database.Statement {
  if (!updatePositionsAfterStmt) {
    updatePositionsAfterStmt = db.prepare(`
      UPDATE queue_entries 
      SET position = position - 1 
      WHERE store_id = ? AND position > ? AND status = 'waiting'
    `);
  }
  return updatePositionsAfterStmt;
}

function create(entry: Omit<QueueEntry, 'id' | 'created_at' | 'called_at'>): QueueEntry {
  const result = getInsertStmt().run({
    store_id: entry.store_id,
    order_id: entry.order_id,
    pickup_number: entry.pickup_number,
    priority: entry.priority ?? 0,
    position: entry.position,
    status: entry.status || 'waiting',
  });
  return findById(result.lastInsertRowid as number) as QueueEntry;
}

function findById(id: number): QueueEntry | undefined {
  return getFindByIdStmt().get(id) as QueueEntry | undefined;
}

function findAll(): QueueEntry[] {
  return getFindAllStmt().all() as QueueEntry[];
}

function update(id: number, entry: Partial<Omit<QueueEntry, 'id' | 'created_at'>>): QueueEntry | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateStmt().run({
    id,
    store_id: entry.store_id ?? existing.store_id,
    order_id: entry.order_id ?? existing.order_id,
    pickup_number: entry.pickup_number ?? existing.pickup_number,
    priority: entry.priority ?? existing.priority ?? 0,
    position: entry.position ?? existing.position,
    status: entry.status ?? existing.status ?? 'waiting',
    called_at: entry.called_at ?? existing.called_at ?? null,
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

function findByOrderId(orderId: number): QueueEntry | undefined {
  return getFindByOrderIdStmt().get(orderId) as QueueEntry | undefined;
}

function findWaitingByStoreId(storeId: number): QueueEntry[] {
  return getFindWaitingByStoreIdStmt().all(storeId) as QueueEntry[];
}

function countWaitingByStoreId(storeId: number): number {
  const result = getCountWaitingByStoreIdStmt().get(storeId) as { count: number };
  return result.count;
}

function removeByOrderId(orderId: number): boolean {
  const result = getDeleteByOrderIdStmt().run(orderId);
  return result.changes > 0;
}

function updatePositionsAfter(storeId: number, position: number): void {
  getUpdatePositionsAfterStmt().run(storeId, position);
}

export { create, findById, findAll, update, remove, findByOrderId, findWaitingByStoreId, countWaitingByStoreId, removeByOrderId, updatePositionsAfter };
export default { create, findById, findAll, update, remove, findByOrderId, findWaitingByStoreId, countWaitingByStoreId, removeByOrderId, updatePositionsAfter };
