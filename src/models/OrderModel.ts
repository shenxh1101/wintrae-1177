import Database from 'better-sqlite3';
import { db } from '../config/database';

export interface Order {
  id?: number;
  store_id: number;
  order_no: string;
  external_order_no?: string;
  customer_name: string;
  customer_phone?: string;
  items?: unknown;
  amount?: number;
  status?: string;
  priority?: number;
  pickup_number?: string;
  queue_position?: number;
  estimated_wait_time?: number;
  time_slot?: unknown;
  callback_url?: string;
  created_at?: string;
  called_at?: string;
  arrived_at?: string;
  completed_at?: string;
  cancelled_at?: string;
  expired_at?: string;
}

let insertStmt: Database.Statement | null = null;
let findByIdStmt: Database.Statement | null = null;
let findAllStmt: Database.Statement | null = null;
let findByOrderNoStmt: Database.Statement | null = null;
let findByExternalOrderNoStmt: Database.Statement | null = null;
let findByStoreAndPickupNumberStmt: Database.Statement | null = null;
let updateStmt: Database.Statement | null = null;
let deleteStmt: Database.Statement | null = null;

function getInsertStmt(): Database.Statement {
  if (!insertStmt) {
    insertStmt = db.prepare(`
      INSERT INTO orders (
        store_id, order_no, external_order_no, customer_name, customer_phone, items, amount, status,
        priority, pickup_number, queue_position, estimated_wait_time, time_slot,
        callback_url
      )
      VALUES (
        @store_id, @order_no, @external_order_no, @customer_name, @customer_phone, @items, @amount, @status,
        @priority, @pickup_number, @queue_position, @estimated_wait_time, @time_slot,
        @callback_url
      )
    `);
  }
  return insertStmt;
}

function getFindByIdStmt(): Database.Statement {
  if (!findByIdStmt) {
    findByIdStmt = db.prepare(`
      SELECT * FROM orders WHERE id = ?
    `);
  }
  return findByIdStmt;
}

function getFindAllStmt(): Database.Statement {
  if (!findAllStmt) {
    findAllStmt = db.prepare(`
      SELECT * FROM orders ORDER BY created_at DESC
    `);
  }
  return findAllStmt;
}

function getFindByOrderNoStmt(): Database.Statement {
  if (!findByOrderNoStmt) {
    findByOrderNoStmt = db.prepare(`
      SELECT * FROM orders WHERE order_no = ?
    `);
  }
  return findByOrderNoStmt;
}

function getFindByExternalOrderNoStmt(): Database.Statement {
  if (!findByExternalOrderNoStmt) {
    findByExternalOrderNoStmt = db.prepare(`
      SELECT * FROM orders WHERE store_id = ? AND external_order_no = ?
    `);
  }
  return findByExternalOrderNoStmt;
}

function getFindByStoreAndPickupNumberStmt(): Database.Statement {
  if (!findByStoreAndPickupNumberStmt) {
    findByStoreAndPickupNumberStmt = db.prepare(`
      SELECT * FROM orders WHERE store_id = ? AND pickup_number = ?
    `);
  }
  return findByStoreAndPickupNumberStmt;
}

function getUpdateStmt(): Database.Statement {
  if (!updateStmt) {
    updateStmt = db.prepare(`
      UPDATE orders
      SET store_id = @store_id,
          order_no = @order_no,
          external_order_no = @external_order_no,
          customer_name = @customer_name,
          customer_phone = @customer_phone,
          items = @items,
          amount = @amount,
          status = @status,
          priority = @priority,
          pickup_number = @pickup_number,
          queue_position = @queue_position,
          estimated_wait_time = @estimated_wait_time,
          time_slot = @time_slot,
          callback_url = @callback_url,
          called_at = @called_at,
          arrived_at = @arrived_at,
          completed_at = @completed_at,
          cancelled_at = @cancelled_at,
          expired_at = @expired_at
      WHERE id = @id
    `);
  }
  return updateStmt;
}

function getDeleteStmt(): Database.Statement {
  if (!deleteStmt) {
    deleteStmt = db.prepare(`
      DELETE FROM orders WHERE id = ?
    `);
  }
  return deleteStmt;
}

function create(order: Omit<Order, 'id' | 'created_at'>): Order {
  const result = getInsertStmt().run({
    store_id: order.store_id,
    order_no: order.order_no,
    external_order_no: order.external_order_no || null,
    customer_name: order.customer_name,
    customer_phone: order.customer_phone || null,
    items: order.items ? JSON.stringify(order.items) : null,
    amount: order.amount ?? 0,
    status: order.status || 'pending',
    priority: order.priority ?? 0,
    pickup_number: order.pickup_number || null,
    queue_position: order.queue_position ?? null,
    estimated_wait_time: order.estimated_wait_time ?? null,
    time_slot: order.time_slot ? JSON.stringify(order.time_slot) : null,
    callback_url: order.callback_url || null,
  });
  return findById(result.lastInsertRowid as number) as Order;
}

function findById(id: number): Order | undefined {
  const row = getFindByIdStmt().get(id) as Order | undefined;
  if (row) {
    if (row.items) row.items = JSON.parse(row.items as unknown as string);
    if (row.time_slot) row.time_slot = JSON.parse(row.time_slot as unknown as string);
  }
  return row;
}

function findByOrderNo(orderNo: string): Order | undefined {
  const row = getFindByOrderNoStmt().get(orderNo) as Order | undefined;
  if (row) {
    if (row.items) row.items = JSON.parse(row.items as unknown as string);
    if (row.time_slot) row.time_slot = JSON.parse(row.time_slot as unknown as string);
  }
  return row;
}

function findByExternalOrderNo(storeId: number, externalOrderNo: string): Order | undefined {
  const row = getFindByExternalOrderNoStmt().get(storeId, externalOrderNo) as Order | undefined;
  if (row) {
    if (row.items) row.items = JSON.parse(row.items as unknown as string);
    if (row.time_slot) row.time_slot = JSON.parse(row.time_slot as unknown as string);
  }
  return row;
}

function findByStoreAndPickupNumber(storeId: number, pickupNumber: string): Order | undefined {
  const row = getFindByStoreAndPickupNumberStmt().get(storeId, pickupNumber) as Order | undefined;
  if (row) {
    if (row.items) row.items = JSON.parse(row.items as unknown as string);
    if (row.time_slot) row.time_slot = JSON.parse(row.time_slot as unknown as string);
  }
  return row;
}

function findAll(): Order[] {
  const rows = getFindAllStmt().all() as Order[];
  return rows.map(row => {
    if (row.items) row.items = JSON.parse(row.items as unknown as string);
    if (row.time_slot) row.time_slot = JSON.parse(row.time_slot as unknown as string);
    return row;
  });
}

function update(id: number, order: Partial<Omit<Order, 'id' | 'created_at'>>): Order | undefined {
  const existing = findById(id);
  if (!existing) return undefined;

  getUpdateStmt().run({
    id,
    store_id: order.store_id ?? existing.store_id,
    order_no: order.order_no ?? existing.order_no,
    external_order_no: order.external_order_no ?? existing.external_order_no ?? null,
    customer_name: order.customer_name ?? existing.customer_name,
    customer_phone: order.customer_phone ?? existing.customer_phone ?? null,
    items: order.items !== undefined
      ? (order.items ? JSON.stringify(order.items) : null)
      : (existing.items ? JSON.stringify(existing.items) : null),
    amount: order.amount ?? existing.amount ?? 0,
    status: order.status ?? existing.status ?? 'pending',
    priority: order.priority ?? existing.priority ?? 0,
    pickup_number: order.pickup_number ?? existing.pickup_number ?? null,
    queue_position: order.queue_position ?? existing.queue_position ?? null,
    estimated_wait_time: order.estimated_wait_time ?? existing.estimated_wait_time ?? null,
    time_slot: order.time_slot !== undefined
      ? (order.time_slot ? JSON.stringify(order.time_slot) : null)
      : (existing.time_slot ? JSON.stringify(existing.time_slot) : null),
    callback_url: order.callback_url ?? existing.callback_url ?? null,
    called_at: order.called_at ?? existing.called_at ?? null,
    arrived_at: order.arrived_at ?? existing.arrived_at ?? null,
    completed_at: order.completed_at ?? existing.completed_at ?? null,
    cancelled_at: order.cancelled_at ?? existing.cancelled_at ?? null,
    expired_at: order.expired_at ?? existing.expired_at ?? null,
  });

  return findById(id);
}

function remove(id: number): boolean {
  const result = getDeleteStmt().run(id);
  return result.changes > 0;
}

export { create, findById, findAll, findByOrderNo, findByExternalOrderNo, findByStoreAndPickupNumber, update, remove };
export default { create, findById, findAll, findByOrderNo, findByExternalOrderNo, findByStoreAndPickupNumber, update, remove };
