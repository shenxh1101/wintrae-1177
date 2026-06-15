import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface Store {
  id?: number;
  name: string;
  address?: string;
  status?: string;
  capacity?: number;
  processing_time?: number;
  api_key?: string;
  default_callback_url?: string;
  notification_channels?: string;
  created_at?: string;
  updated_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findAllStmt: Database.Statement | null = null;
let findByApiKeyStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO stores (name, address, status, capacity, processing_time, api_key, default_callback_url, notification_channels, updated_at)
      VALUES (@name, @address, @status, @capacity, @processing_time, @api_key, @default_callback_url, @notification_channels, CURRENT_TIMESTAMP)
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

function getFindByApiKeyStmt(): Database.Statement {
  if (!findByApiKeyStmt) {
    findByApiKeyStmt = db.prepare(`
      SELECT * FROM stores WHERE api_key = ?
    `);
  }
  return findByApiKeyStmt;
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
          api_key = @api_key,
          default_callback_url = @default_callback_url,
          notification_channels = @notification_channels,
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
    api_key: store.api_key || null,
    default_callback_url: store.default_callback_url || null,
    notification_channels: store.notification_channels || null,
  });
  return findById(result.lastInsertRowid as number) as Store;
}

function findById(id: number): Store | undefined {
  return getFindByIdStmt().get(id) as Store | undefined;
}

function findAll(): Store[] {
  return getFindAllStmt().all() as Store[];
}

function findByApiKey(apiKey: string): Store | undefined {
  return getFindByApiKeyStmt().get(apiKey) as Store | undefined;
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
    api_key: store.api_key ?? existing.api_key ?? null,
    default_callback_url: store.default_callback_url ?? existing.default_callback_url ?? null,
    notification_channels: store.notification_channels ?? existing.notification_channels ?? null,
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findAll, findByApiKey, update, remove };
export default { create, findById, findAll, findByApiKey, update, remove };
