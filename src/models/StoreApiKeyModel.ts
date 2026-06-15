import Database from 'better-sqlite3';
import { db } from '../config/database';
import crypto from 'crypto';

export interface StoreApiKey {
  id?: number;
  store_id: number;
  api_key: string;
  secret: string;
  name?: string;
  status?: string;
  expires_at?: string;
  created_at?: string;
  last_used_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findByApiKeyStmt: Database.Statement | null = null;
let findByStoreIdStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let updateLastUsedStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;

function generateApiKey(): string {
  return 'pk_' + crypto.randomBytes(16).toString('hex');
}

function generateSecret(): string {
  return crypto.randomBytes(32).toString('base64');
}

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO store_api_keys (store_id, api_key, secret, name, status, expires_at)
      VALUES (@store_id, @api_key, @secret, @name, @status, @expires_at)
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM store_api_keys WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindByApiKeyStmt(): Database.Statement {
  if (!findByApiKeyStmt) {
    findByApiKeyStmt = db.prepare(`
      SELECT * FROM store_api_keys WHERE api_key = ?
    `);
  }
  return findByApiKeyStmt;
}

function getFindByStoreIdStmt(): Database.Statement {
  if (!findByStoreIdStmt) {
    findByStoreIdStmt = db.prepare(`
      SELECT * FROM store_api_keys WHERE store_id = ? ORDER BY created_at DESC
    `);
  }
  return findByStoreIdStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE store_api_keys
      SET name = @name,
          status = @status,
          expires_at = @expires_at
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function getUpdateLastUsedStmt(): Database.Statement {
  if (!updateLastUsedStmt) {
    updateLastUsedStmt = db.prepare(`
      UPDATE store_api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?
    `);
  }
  return updateLastUsedStmt;
}

function getDeleteStmt(): Database.Statement {
  if (!deleteStmt) {
    deleteStmt = db.prepare(`
      DELETE FROM store_api_keys WHERE id = ?
    `);
  }
  return deleteStmt;
}

function create(data: {
  store_id: number;
  name?: string;
  expires_at?: string;
}): StoreApiKey {
  const apiKey = generateApiKey();
  const secret = generateSecret();
  
  const result = getInsertStmt().run({
    store_id: data.store_id,
    api_key: apiKey,
    secret: secret,
    name: data.name || null,
    status: 'active',
    expires_at: data.expires_at || null,
  });
  
  return findById(result.lastInsertRowid as number) as StoreApiKey;
}

function findById(id: number): StoreApiKey | undefined {
  return getFindByIdStmt().get(id) as StoreApiKey | undefined;
}

function findByApiKey(apiKey: string): StoreApiKey | undefined {
  return getFindByApiKeyStmt().get(apiKey) as StoreApiKey | undefined;
}

function findByStoreId(storeId: number): StoreApiKey[] {
  return getFindByStoreIdStmt().all(storeId) as StoreApiKey[];
}

function update(id: number, data: Partial<Pick<StoreApiKey, 'name' | 'status' | 'expires_at'>>): StoreApiKey | undefined {
  const existing = findById(id);
  if (!existing) return undefined;
  
  getUpdateStmt().run({
    id,
    name: data.name ?? existing.name ?? null,
    status: data.status ?? existing.status ?? 'active',
    expires_at: data.expires_at ?? existing.expires_at ?? null,
  });
  
  return findById(id);
}

function updateLastUsed(id: number): void {
  getUpdateLastUsedStmt().run(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findByApiKey, findByStoreId, update, updateLastUsed, remove };
export default { create, findById, findByApiKey, findByStoreId, update, updateLastUsed, remove };
