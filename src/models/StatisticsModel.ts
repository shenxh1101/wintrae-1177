import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface Statistics {
  id?: number;
  store_id: number;
  date: string;
  total_orders?: number;
  completed_orders?: number;
  cancelled_orders?: number;
  expired_orders?: number;
  avg_wait_time?: number;
  last_wait_time?: number;
  peak_hours?: unknown;
  created_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findAllStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO statistics (
        store_id, date, total_orders, completed_orders, cancelled_orders,
        expired_orders, avg_wait_time, peak_hours
      )
      VALUES (
        @store_id, @date, @total_orders, @completed_orders, @cancelled_orders,
        @expired_orders, @avg_wait_time, @peak_hours
      )
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM statistics WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindAllStmt(): Database.Statement {
  if (!findAllStmt) {
    findAllStmt = db.prepare(`
      SELECT * FROM statistics ORDER BY date DESC
    `);
  }
  return findAllStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE statistics
      SET store_id = @store_id,
          date = @date,
          total_orders = @total_orders,
          completed_orders = @completed_orders,
          cancelled_orders = @cancelled_orders,
          expired_orders = @expired_orders,
          avg_wait_time = @avg_wait_time,
          peak_hours = @peak_hours
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function getDeleteStmt(): Database.Statement {
  if (!deleteStmt) {
    deleteStmt = db.prepare(`
      DELETE FROM statistics WHERE id = ?
    `);
  }
  return deleteStmt;
}

function create(stats: Omit<Statistics, 'id' | 'created_at'>): Statistics {
  const result = getInsertStmt().run({
    store_id: stats.store_id,
    date: stats.date,
    total_orders: stats.total_orders ?? 0,
    completed_orders: stats.completed_orders ?? 0,
    cancelled_orders: stats.cancelled_orders ?? 0,
    expired_orders: stats.expired_orders ?? 0,
    avg_wait_time: stats.avg_wait_time ?? 0,
    peak_hours: stats.peak_hours ? JSON.stringify(stats.peak_hours) : null,
  });
  return findById(result.lastInsertRowid as number) as Statistics;
}

function findById(id: number): Statistics | undefined {
  const row = getFindByIdStmt().get(id) as Statistics | undefined;
  if (row && row.peak_hours) {
    row.peak_hours = JSON.parse(row.peak_hours as unknown as string);
  }
  return row;
}

function findAll(): Statistics[] {
  const rows = getFindAllStmt().all() as Statistics[];
  return rows.map(row => {
    if (row.peak_hours) row.peak_hours = JSON.parse(row.peak_hours as unknown as string);
    return row;
  });
}

function update(id: number, stats: Partial<Omit<Statistics, 'id' | 'created_at'>>): Statistics | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateStmt().run({
    id,
    store_id: stats.store_id ?? existing.store_id,
    date: stats.date ?? existing.date,
    total_orders: stats.total_orders ?? existing.total_orders ?? 0,
    completed_orders: stats.completed_orders ?? existing.completed_orders ?? 0,
    cancelled_orders: stats.cancelled_orders ?? existing.cancelled_orders ?? 0,
    expired_orders: stats.expired_orders ?? existing.expired_orders ?? 0,
    avg_wait_time: stats.avg_wait_time ?? existing.avg_wait_time ?? 0,
    peak_hours: stats.peak_hours !== undefined
      ? (stats.peak_hours ? JSON.stringify(stats.peak_hours) : null)
      : (existing.peak_hours ? JSON.stringify(existing.peak_hours) : null),
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findAll, update, remove };
export default { create, findById, findAll, update, remove };
