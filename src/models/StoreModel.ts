import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface Store {
  id?: number;
  name: string;
  address?: string;
  status?: string;
  capacity?: number;
  processing_time?: number;
  created_at?: string;
  updated_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findAllStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO stores (name, address, status, capacity, processing_time, updated_at)
      VALUES (@name, @address, @status, @capacity, @processing_time, CURRENT_TIMESTAMP)
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM stores WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindAllStmt(): Database.Statement {
  if (!findAllStmt) {
    findAllStmt = db.prepare(`
      SELECT * FROM stores ORDER BY created_at DESC
    `);
  }
  return findAllStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE stores
      SET name = @name,
          address = @address,
          status = @status,
          capacity = @capacity,
          processing_time = @processing_time,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function getDeleteStmt(): Database.Statement {
  if (!deleteStmt) {
    deleteStmt = db.prepare(`
      DELETE FROM stores WHERE id = ?
    `);
  }
  return deleteStmt;
}

function create(store: Omit<Store, 'id' | 'created_at' | 'updated_at'>): Store {
  const result = getInsertStmt().run({
    name: store.name,
    address: store.address || null,
    status: store.status || 'open',
    capacity: store.capacity || 10,
    processing_time: store.processing_time || 5,
  });
  return findById(result.lastInsertRowid as number) as Store;
}

function findById(id: number): Store | undefined {
  return getFindByIdStmt().get(id) as Store | undefined;
}

function findAll(): Store[] {
  return getFindAllStmt().all() as Store[];
}

function update(id: number, store: Partial<Omit<Store, 'id' | 'created_at' | 'updated_at'>>): Store | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateStmt().run({
    id,
    name: store.name ?? existing.name,
    address: store.address ?? existing.address ?? null,
    status: store.status ?? existing.status ?? 'open',
    capacity: store.capacity ?? existing.capacity ?? 10,
    processing_time: store.processing_time ?? existing.processing_time ?? 5,
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findAll, update, remove };
export default { create, findById, findAll, update, remove };
