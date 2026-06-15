import { db, initTables } from '../src/config/database';

beforeAll(() => {
  initTables();
  clearDatabase();
});

afterAll(() => {
  clearDatabase();
});

function clearDatabase() {
  db.exec('DELETE FROM notification_logs');
  db.exec('DELETE FROM queue_entries');
  db.exec('DELETE FROM order_operation_logs');
  db.exec('DELETE FROM queue_operation_logs');
  db.exec('DELETE FROM callback_logs');
  db.exec('DELETE FROM orders');
  db.exec('DELETE FROM statistics');
  db.exec('DELETE FROM time_slots');
  db.exec('DELETE FROM api_call_logs');
  db.exec('DELETE FROM store_api_keys');
  db.exec('DELETE FROM stores');
  
  db.exec(`DELETE FROM sqlite_sequence WHERE name IN (
    'notification_logs', 'queue_entries', 'orders', 'statistics', 'time_slots', 'stores',
    'order_operation_logs', 'queue_operation_logs', 'callback_logs', 'api_call_logs', 'store_api_keys'
  )`);
}
