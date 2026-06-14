import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface TimeSlot {
  id?: number;
  store_id: number;
  date: string;
  start_time: string;
  end_time: string;
  capacity?: number;
  used?: number;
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
      INSERT INTO time_slots (store_id, date, start_time, end_time, capacity, used)
      VALUES (@store_id, @date, @start_time, @end_time, @capacity, @used)
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM time_slots WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindAllStmt(): Database.Statement {
  if (!findAllStmt) {
    findAllStmt = db.prepare(`
      SELECT * FROM time_slots ORDER BY date, start_time
    `);
  }
  return findAllStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE time_slots
      SET store_id = @store_id,
          date = @date,
          start_time = @start_time,
          end_time = @end_time,
          capacity = @capacity,
          used = @used
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function getDeleteStmt(): Database.Statement {
  if (!deleteStmt) {
    deleteStmt = db.prepare(`
      DELETE FROM time_slots WHERE id = ?
    `);
  }
  return deleteStmt;
}

function create(slot: Omit<TimeSlot, 'id' | 'created_at'>): TimeSlot {
  const result = getInsertStmt().run({
    store_id: slot.store_id,
    date: slot.date,
    start_time: slot.start_time,
    end_time: slot.end_time,
    capacity: slot.capacity ?? 10,
    used: slot.used ?? 0,
  });
  return findById(result.lastInsertRowid as number) as TimeSlot;
}

function findById(id: number): TimeSlot | undefined {
  return getFindByIdStmt().get(id) as TimeSlot | undefined;
}

function findAll(): TimeSlot[] {
  return getFindAllStmt().all() as TimeSlot[];
}

function update(id: number, slot: Partial<Omit<TimeSlot, 'id' | 'created_at'>>): TimeSlot | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateStmt().run({
    id,
    store_id: slot.store_id ?? existing.store_id,
    date: slot.date ?? existing.date,
    start_time: slot.start_time ?? existing.start_time,
    end_time: slot.end_time ?? existing.end_time,
    capacity: slot.capacity ?? existing.capacity ?? 10,
    used: slot.used ?? existing.used ?? 0,
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findAll, update, remove };
export default { create, findById, findAll, update, remove };
