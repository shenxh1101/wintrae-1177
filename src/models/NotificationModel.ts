import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface NotificationLog {
  id?: number;
  order_id: number;
  type: string;
  content: string;
  recipient?: string;
  sent_at?: string;
  status?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findAllStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO notification_logs (order_id, type, content, recipient, status)
      VALUES (@order_id, @type, @content, @recipient, @status)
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

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE notification_logs
      SET order_id = @order_id,
          type = @type,
          content = @content,
          recipient = @recipient,
          status = @status
      WHERE id = @id
    `);
  }
  return updateStmt;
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
    order_id: log.order_id,
    type: log.type,
    content: log.content,
    recipient: log.recipient || null,
    status: log.status || 'sent',
  });
  return findById(result.lastInsertRowid as number) as NotificationLog;
}

function findById(id: number): NotificationLog | undefined {
  return getFindByIdStmt().get(id) as NotificationLog | undefined;
}

function findAll(): NotificationLog[] {
  return getFindAllStmt().all() as NotificationLog[];
}

function update(id: number, log: Partial<Omit<NotificationLog, 'id' | 'sent_at'>>): NotificationLog | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateStmt().run({
    id,
    order_id: log.order_id ?? existing.order_id,
    type: log.type ?? existing.type,
    content: log.content ?? existing.content,
    recipient: log.recipient ?? existing.recipient ?? null,
    status: log.status ?? existing.status ?? 'sent',
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findAll, update, remove };
export default { create, findById, findAll, update, remove };
