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
  db.exec('DELETE FROM orders');
  db.exec('DELETE FROM statistics');
  db.exec('DELETE FROM time_slots');
  db.exec('DELETE FROM stores');
  
  db.exec(`DELETE FROM sqlite_sequence WHERE name IN (
    'notification_logs', 'queue_entries', 'orders', 'statistics', 'time_slots', 'stores'
  )`);
}
