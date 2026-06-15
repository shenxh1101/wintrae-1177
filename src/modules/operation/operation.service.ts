import Database from 'better-sqlite3';
import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';
import { notifyOrderCompleted } from '../../utils/businessCallback';
import * as OrderModel from '../../models/OrderModel';
import * as QueueModel from '../../models/QueueModel';
import * as StatisticsModel from '../../models/StatisticsModel';
import * as StoreModel from '../../models/StoreModel';
import * as OrderOperationLogModel from '../../models/OrderOperationLogModel';
import type {
  OrderStatus,
  OrderResponse,
  DashboardResponse,
  StatisticsResponse,
  PaginationResponse,
  StoreResponse,
  CreateStoreRequest,
  UpdateStoreRequest,
  OrderItem,
  WeeklyStatisticsResponse,
  StoreComparisonStat,
  PeakWarningResponse,
  ExportReportResponse,
  MonthlyTrendResponse,
  MonthlyTrendItem,
} from '../../types/index';
import type { Order } from '../../models/OrderModel';
import type { Statistics } from '../../models/StatisticsModel';

function formatDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

function toOrderResponse(order: Order): OrderResponse {
  return {
    id: String(order.id),
    storeId: String(order.store_id),
    orderNo: order.order_no,
    externalOrderNo: order.external_order_no || undefined,
    customerName: order.customer_name,
    customerPhone: order.customer_phone || '',
    items: (order.items as OrderItem[]) || [],
    amount: order.amount || 0,
    status: order.status as OrderStatus,
    priority: order.priority === 2 ? 'vip' : order.priority === 1 ? 'priority' : 'normal',
    pickupNumber: order.pickup_number || '',
    queuePosition: order.queue_position || 0,
    estimatedWaitTime: order.estimated_wait_time || 0,
    timeSlot: order.time_slot ? String(order.time_slot) : undefined,
    callbackUrl: order.callback_url || undefined,
    createdAt: order.created_at ? new Date(order.created_at).toISOString() : new Date().toISOString(),
    calledAt: order.called_at ? new Date(order.called_at).toISOString() : undefined,
    arrivedAt: order.arrived_at ? new Date(order.arrived_at).toISOString() : undefined,
    completedAt: order.completed_at ? new Date(order.completed_at).toISOString() : undefined,
    cancelledAt: order.cancelled_at ? new Date(order.cancelled_at).toISOString() : undefined,
    expiredAt: order.expired_at ? new Date(order.expired_at).toISOString() : undefined,
  };
}

function toStoreResponse(store: StoreModel.Store): StoreResponse {
  return {
    id: String(store.id),
    name: store.name,
    address: store.address || '',
    status: store.status as 'open' | 'paused' | 'closed',
    capacity: store.capacity || 10,
    processingTime: store.processing_time || 5,
    createdAt: store.created_at ? new Date(store.created_at).toISOString() : new Date().toISOString(),
    updatedAt: store.updated_at ? new Date(store.updated_at).toISOString() : new Date().toISOString(),
  };
}

function toStatisticsResponse(stats: StatisticsModel.Statistics): StatisticsResponse {
  return {
    date: stats.date,
    storeId: String(stats.store_id),
    totalOrders: stats.total_orders || 0,
    completedOrders: stats.completed_orders || 0,
    cancelledOrders: stats.cancelled_orders || 0,
    expiredOrders: stats.expired_orders || 0,
    averageWaitTime: stats.avg_wait_time || 0,
    peakHour: stats.peak_hours ? JSON.stringify(stats.peak_hours) : undefined,
  };
}

let findByStoreAndStatusStmt: Database.Statement | null = null;
let countByStoreAndStatusStmt: Database.Statement | null = null;
let findAllStoresPagedStmt: Database.Statement | null = null;
let countStoresStmt: Database.Statement | null = null;
let findByStoreAndDateStmt: Database.Statement | null = null;
let findByStoreAndDateRangeStmt: Database.Statement | null = null;
let findOrdersByStoreAndDateStmt: Database.Statement | null = null;
let findQueueByStoreStmt: Database.Statement | null = null;
let findQueueByOrderIdStmt: Database.Statement | null = null;
let deleteQueueByOrderIdStmt: Database.Statement | null = null;
let findLastCalledByStoreStmt: Database.Statement | null = null;
let findAllStoresStmt: Database.Statement | null = null;
let findStatsByDateRangeStmt: Database.Statement | null = null;
let countQueueByStoreStmt: Database.Statement | null = null;
let countOrdersByStoreAndTimeRangeStmt: Database.Statement | null = null;

function getFindByStoreAndStatusStmt(): Database.Statement {
  if (!findByStoreAndStatusStmt) {
    findByStoreAndStatusStmt = db.prepare(`
      SELECT * FROM orders 
      WHERE store_id = ? AND status = ? 
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `);
  }
  return findByStoreAndStatusStmt;
}

function getCountByStoreAndStatusStmt(): Database.Statement {
  if (!countByStoreAndStatusStmt) {
    countByStoreAndStatusStmt = db.prepare(`
      SELECT COUNT(*) as count FROM orders WHERE store_id = ? AND status = ?
    `);
  }
  return countByStoreAndStatusStmt;
}

function getFindAllStoresPagedStmt(): Database.Statement {
  if (!findAllStoresPagedStmt) {
    findAllStoresPagedStmt = db.prepare(`
      SELECT * FROM stores ORDER BY created_at DESC LIMIT ? OFFSET ?
    `);
  }
  return findAllStoresPagedStmt;
}

function getCountStoresStmt(): Database.Statement {
  if (!countStoresStmt) {
    countStoresStmt = db.prepare(`
      SELECT COUNT(*) as count FROM stores
    `);
  }
  return countStoresStmt;
}

function getFindByStoreAndDateStmt(): Database.Statement {
  if (!findByStoreAndDateStmt) {
    findByStoreAndDateStmt = db.prepare(`
      SELECT * FROM statistics WHERE store_id = ? AND date = ?
    `);
  }
  return findByStoreAndDateStmt;
}

function getFindByStoreAndDateRangeStmt(): Database.Statement {
  if (!findByStoreAndDateRangeStmt) {
    findByStoreAndDateRangeStmt = db.prepare(`
      SELECT * FROM statistics WHERE store_id = ? AND date >= ? AND date <= ? ORDER BY date ASC
    `);
  }
  return findByStoreAndDateRangeStmt;
}

function getFindOrdersByStoreAndDateStmt(): Database.Statement {
  if (!findOrdersByStoreAndDateStmt) {
    findOrdersByStoreAndDateStmt = db.prepare(`
      SELECT * FROM orders WHERE store_id = ? AND DATE(created_at) = ?
    `);
  }
  return findOrdersByStoreAndDateStmt;
}

function getFindQueueByStoreStmt(): Database.Statement {
  if (!findQueueByStoreStmt) {
    findQueueByStoreStmt = db.prepare(`
      SELECT * FROM queue_entries WHERE store_id = ? ORDER BY position ASC
    `);
  }
  return findQueueByStoreStmt;
}

function getFindQueueByOrderIdStmt(): Database.Statement {
  if (!findQueueByOrderIdStmt) {
    findQueueByOrderIdStmt = db.prepare(`
      SELECT * FROM queue_entries WHERE order_id = ?
    `);
  }
  return findQueueByOrderIdStmt;
}

function getDeleteQueueByOrderIdStmt(): Database.Statement {
  if (!deleteQueueByOrderIdStmt) {
    deleteQueueByOrderIdStmt = db.prepare(`
      DELETE FROM queue_entries WHERE order_id = ?
    `);
  }
  return deleteQueueByOrderIdStmt;
}

function getFindLastCalledByStoreStmt(): Database.Statement {
  if (!findLastCalledByStoreStmt) {
    findLastCalledByStoreStmt = db.prepare(`
      SELECT o.pickup_number 
      FROM orders o 
      WHERE o.store_id = ? AND o.status IN ('called', 'arrived') 
      ORDER BY o.called_at DESC 
      LIMIT 1
    `);
  }
  return findLastCalledByStoreStmt;
}

function getFindAllStoresStmt(): Database.Statement {
  if (!findAllStoresStmt) {
    findAllStoresStmt = db.prepare(`
      SELECT * FROM stores ORDER BY id ASC
    `);
  }
  return findAllStoresStmt;
}

function getFindStatsByDateRangeStmt(): Database.Statement {
  if (!findStatsByDateRangeStmt) {
    findStatsByDateRangeStmt = db.prepare(`
      SELECT * FROM statistics WHERE date >= ? AND date <= ? ORDER BY date ASC
    `);
  }
  return findStatsByDateRangeStmt;
}

function getCountQueueByStoreStmt(): Database.Statement {
  if (!countQueueByStoreStmt) {
    countQueueByStoreStmt = db.prepare(`
      SELECT COUNT(*) as count FROM queue_entries WHERE store_id = ?
    `);
  }
  return countQueueByStoreStmt;
}

function getCountOrdersByStoreAndTimeRangeStmt(): Database.Statement {
  if (!countOrdersByStoreAndTimeRangeStmt) {
    countOrdersByStoreAndTimeRangeStmt = db.prepare(`
      SELECT COUNT(*) as count FROM orders WHERE store_id = ? AND created_at >= ? AND created_at <= ?
    `);
  }
  return countOrdersByStoreAndTimeRangeStmt;
}

export async function verifyOrder(orderId: number): Promise<OrderResponse> {
  const order = OrderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, '订单不存在', 'ORDER_NOT_FOUND');
  }

  const lastVerify = OrderOperationLogModel.findLastOperation(orderId, 'verify');
  if (lastVerify) {
    logger.info('订单已核销，幂等返回', { orderId });
    return toOrderResponse(order);
  }

  if (order.status !== 'called' && order.status !== 'arrived') {
    throw new AppError(400, '订单状态不正确，只能核销已叫号或已到达的订单', 'INVALID_ORDER_STATUS');
  }

  const now = new Date();
  const completedAt = now.toISOString();
  const oldStatus = order.status;

  const updatedOrder = OrderModel.update(orderId, {
    status: 'completed',
    completed_at: completedAt,
  });

  if (!updatedOrder) {
    throw new AppError(500, '订单更新失败', 'ORDER_UPDATE_FAILED');
  }

  OrderOperationLogModel.create({
    order_id: orderId,
    operation: 'verify',
    old_status: oldStatus,
    new_status: 'completed',
    details: '订单核销完成',
  });

  const queueEntry = getFindQueueByOrderIdStmt().get(orderId) as QueueModel.QueueEntry | undefined;
  if (queueEntry) {
    getDeleteQueueByOrderIdStmt().run(orderId);
  }

  const date = formatDate(now);
  
  let waitTimeMinutes = 0;
  if (order.created_at && order.called_at) {
    const created = new Date(order.created_at).getTime();
    const called = new Date(order.called_at).getTime();
    waitTimeMinutes = Math.round((called - created) / 60000 * 100) / 100;
  }

  await updateDailyStats(order.store_id, date, {
    completed_orders: 1,
    last_wait_time: waitTimeMinutes,
  });

  const hour = now.getHours();
  recordPeakHour(order.store_id, hour);

  notifyOrderCompleted(orderId);

  logger.info('订单核销成功', { orderId, storeId: order.store_id, waitTimeMinutes });

  return toOrderResponse(updatedOrder);
}

export async function getStoreDashboard(storeId: number, date?: string): Promise<DashboardResponse> {
  const targetDate = date || formatDate(new Date());

  let stats = getFindByStoreAndDateStmt().get(storeId, targetDate) as StatisticsModel.Statistics | undefined;
  if (stats) stats = parseStatsRow(stats);

  const orders = getFindOrdersByStoreAndDateStmt().all(storeId, targetDate) as Order[];

  const totalOrders = orders.length;
  const completedOrders = orders.filter((o) => o.status === 'completed').length;
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled').length;
  const expiredOrders = orders.filter((o) => o.status === 'expired').length;

  const completedWithWaitTime = orders.filter(
    (o) => o.status === 'completed' && o.created_at && o.called_at
  );
  let avgWaitTime = 0;
  if (completedWithWaitTime.length > 0) {
    const totalWait = completedWithWaitTime.reduce((sum, o) => {
      const created = new Date(o.created_at!).getTime();
      const called = new Date(o.called_at!).getTime();
      return sum + (called - created) / 60000;
    }, 0);
    avgWaitTime = Math.round((totalWait / completedWithWaitTime.length) * 100) / 100;
  }

  const queueEntries = getFindQueueByStoreStmt().all(storeId) as QueueModel.QueueEntry[];
  const currentQueueLength = queueEntries.length;

  const lastCalled = getFindLastCalledByStoreStmt().get(storeId) as { pickup_number: string } | undefined;
  const currentCalledNumber = lastCalled?.pickup_number;

  const peakHoursData = stats?.peak_hours as Record<string, number> | undefined;
  const peakHours: { hour: string; count: number }[] = [];
  if (peakHoursData) {
    for (let h = 0; h < 24; h++) {
      const hourKey = String(h).padStart(2, '0');
      peakHours.push({
        hour: `${hourKey}:00`,
        count: peakHoursData[h] || 0,
      });
    }
  } else {
    for (let h = 0; h < 24; h++) {
      const hourKey = String(h).padStart(2, '0');
      peakHours.push({
        hour: `${hourKey}:00`,
        count: 0,
      });
    }
  }

  const statusCounts: Record<string, number> = {
    pending: 0,
    queued: 0,
    called: 0,
    arrived: 0,
    completed: 0,
    cancelled: 0,
    expired: 0,
  };
  orders.forEach((o) => {
    if (o.status) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    }
  });
  const statusDistribution = Object.entries(statusCounts).map(([status, count]) => ({
    status,
    count,
  }));

  return {
    date: targetDate,
    totalOrders,
    completedOrders,
    cancelledOrders,
    expiredOrders,
    avgWaitTime,
    currentQueueLength,
    currentCalledNumber,
    peakHours,
    statusDistribution,
  };
}

export async function getStatistics(
  storeId: number,
  startDate: string,
  endDate: string
): Promise<StatisticsResponse[]> {
  const statsList = getFindByStoreAndDateRangeStmt().all(storeId, startDate, endDate) as StatisticsModel.Statistics[];

  return statsList.map((row) => parseStatsRow(row)).map(toStatisticsResponse);
}

function parseStatsRow(row: StatisticsModel.Statistics): StatisticsModel.Statistics {
  if (row && row.peak_hours && typeof row.peak_hours === 'string') {
    row.peak_hours = JSON.parse(row.peak_hours);
  }
  return row;
}

export function recordPeakHour(storeId: number, hour: number): void {
  const date = formatDate(new Date());
  let stats = getFindByStoreAndDateStmt().get(storeId, date) as StatisticsModel.Statistics | undefined;
  if (stats) stats = parseStatsRow(stats);

  let peakHours: Record<string, number> = {};
  if (stats?.peak_hours) {
    peakHours = stats.peak_hours as Record<string, number>;
  }

  peakHours[hour] = (peakHours[hour] || 0) + 1;

  if (stats) {
    StatisticsModel.update(stats.id!, {
      peak_hours: peakHours,
    });
  } else {
    StatisticsModel.create({
      store_id: storeId,
      date,
      total_orders: 0,
      completed_orders: 0,
      cancelled_orders: 0,
      expired_orders: 0,
      avg_wait_time: 0,
      peak_hours: peakHours,
    });
  }
}

export async function updateDailyStats(
  storeId: number,
  date: string,
  updates: Partial<Statistics>
): Promise<void> {
  let stats = getFindByStoreAndDateStmt().get(storeId, date) as StatisticsModel.Statistics | undefined;
  if (stats) stats = parseStatsRow(stats);

  if (stats) {
    const mergedUpdates: Partial<Statistics> = {};
    if (updates.total_orders !== undefined) {
      mergedUpdates.total_orders = (stats.total_orders || 0) + updates.total_orders;
    }
    if (updates.completed_orders !== undefined) {
      mergedUpdates.completed_orders = (stats.completed_orders || 0) + updates.completed_orders;
    }
    if (updates.cancelled_orders !== undefined) {
      mergedUpdates.cancelled_orders = (stats.cancelled_orders || 0) + updates.cancelled_orders;
    }
    if (updates.expired_orders !== undefined) {
      mergedUpdates.expired_orders = (stats.expired_orders || 0) + updates.expired_orders;
    }
    if (updates.last_wait_time !== undefined && updates.last_wait_time > 0) {
      const currentCompleted = stats.completed_orders || 0;
      const newCompleted = currentCompleted + 1;
      const currentAvg = stats.avg_wait_time || 0;
      const newAvg = currentCompleted > 0
        ? Math.round(((currentAvg * currentCompleted + updates.last_wait_time) / newCompleted) * 100) / 100
        : updates.last_wait_time;
      mergedUpdates.avg_wait_time = newAvg;
    }
    if (updates.avg_wait_time !== undefined) {
      mergedUpdates.avg_wait_time = updates.avg_wait_time;
    }
    if (updates.peak_hours !== undefined) {
      mergedUpdates.peak_hours = updates.peak_hours;
    }
    StatisticsModel.update(stats.id!, mergedUpdates);
  } else {
    StatisticsModel.create({
      store_id: storeId,
      date,
      total_orders: updates.total_orders || 0,
      completed_orders: updates.completed_orders || 0,
      cancelled_orders: updates.cancelled_orders || 0,
      expired_orders: updates.expired_orders || 0,
      avg_wait_time: updates.last_wait_time || updates.avg_wait_time || 0,
      peak_hours: updates.peak_hours || {},
    });
  }
}

export async function getOrdersByStatus(
  storeId: number,
  status: OrderStatus,
  page = 1,
  pageSize = 10
): Promise<PaginationResponse<OrderResponse>> {
  const offset = (page - 1) * pageSize;

  const countResult = getCountByStoreAndStatusStmt().get(storeId, status) as { count: number };
  const total = countResult.count;

  const orders = getFindByStoreAndStatusStmt().all(storeId, status, pageSize, offset) as Order[];

  const totalPages = Math.ceil(total / pageSize);

  return {
    data: orders.map(toOrderResponse),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getStoreList(
  page = 1,
  pageSize = 10
): Promise<PaginationResponse<StoreResponse>> {
  const offset = (page - 1) * pageSize;

  const countResult = getCountStoresStmt().get() as { count: number };
  const total = countResult.count;

  const stores = getFindAllStoresPagedStmt().all(pageSize, offset) as StoreModel.Store[];

  const totalPages = Math.ceil(total / pageSize);

  return {
    data: stores.map(toStoreResponse),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function createStore(data: CreateStoreRequest): Promise<StoreResponse> {
  const store = StoreModel.create({
    name: data.name,
    address: data.address,
    capacity: data.capacity,
    processing_time: data.processingTime,
    status: 'open',
  });

  logger.info('门店创建成功', { storeId: store.id, name: store.name });

  return toStoreResponse(store);
}

export async function updateStore(
  storeId: number,
  data: UpdateStoreRequest
): Promise<StoreResponse> {
  const existing = StoreModel.findById(storeId);
  if (!existing) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  const updateData: Partial<StoreModel.Store> = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.address !== undefined) updateData.address = data.address;
  if (data.status !== undefined) updateData.status = data.status;
  if (data.capacity !== undefined) updateData.capacity = data.capacity;
  if (data.processingTime !== undefined) updateData.processing_time = data.processingTime;

  const updated = StoreModel.update(storeId, updateData);
  if (!updated) {
    throw new AppError(500, '门店更新失败', 'STORE_UPDATE_FAILED');
  }

  logger.info('门店更新成功', { storeId });

  return toStoreResponse(updated);
}

export async function getWeeklyStatistics(
  storeId: number,
  startDate: string,
  endDate: string
): Promise<WeeklyStatisticsResponse> {
  const statsList = getFindByStoreAndDateRangeStmt()
    .all(storeId, startDate, endDate) as StatisticsModel.Statistics[];

  const dailyStats = statsList.map((row) => parseStatsRow(row)).map(toStatisticsResponse);

  let totalOrders = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let expiredOrders = 0;
  let weightedTotalWaitTime = 0;
  let totalCompletedForWait = 0;

  dailyStats.forEach((stat) => {
    totalOrders += stat.totalOrders;
    completedOrders += stat.completedOrders;
    cancelledOrders += stat.cancelledOrders;
    expiredOrders += stat.expiredOrders;
    if (stat.averageWaitTime > 0 && stat.completedOrders > 0) {
      weightedTotalWaitTime += stat.averageWaitTime * stat.completedOrders;
      totalCompletedForWait += stat.completedOrders;
    }
  });

  const averageWaitTime = totalCompletedForWait > 0
    ? Math.round((weightedTotalWaitTime / totalCompletedForWait) * 100) / 100
    : 0;

  const timeoutDenominator = completedOrders + expiredOrders;
  const timeoutRate = timeoutDenominator > 0
    ? Math.round((expiredOrders / timeoutDenominator) * 10000) / 10000
    : 0;

  return {
    startDate,
    endDate,
    dailyStats,
    summary: {
      totalOrders,
      completedOrders,
      cancelledOrders,
      expiredOrders,
      averageWaitTime,
      timeoutRate,
    },
  };
}

export async function getStoreComparisonStatistics(
  startDate: string,
  endDate: string
): Promise<StoreComparisonStat[]> {
  const stores = getFindAllStoresStmt().all() as StoreModel.Store[];
  const allStats = getFindStatsByDateRangeStmt().all(startDate, endDate) as StatisticsModel.Statistics[];

  const result: StoreComparisonStat[] = [];

  stores.forEach((store) => {
    const storeStats = allStats.filter((s) => s.store_id === store.id);
    const parsedStats = storeStats.map(parseStatsRow);

    let totalOrders = 0;
    let completedOrders = 0;
    let expiredOrders = 0;
    let weightedTotalWaitTime = 0;
    let totalCompletedForWait = 0;

    parsedStats.forEach((stat) => {
      totalOrders += stat.total_orders || 0;
      completedOrders += stat.completed_orders || 0;
      expiredOrders += stat.expired_orders || 0;
      if (stat.avg_wait_time && stat.avg_wait_time > 0 && (stat.completed_orders || 0) > 0) {
        weightedTotalWaitTime += stat.avg_wait_time * (stat.completed_orders || 0);
        totalCompletedForWait += stat.completed_orders || 0;
      }
    });

    const averageWaitTime = totalCompletedForWait > 0
      ? Math.round((weightedTotalWaitTime / totalCompletedForWait) * 100) / 100
      : 0;

    const timeoutDenominator = completedOrders + expiredOrders;
    const timeoutRate = timeoutDenominator > 0
      ? Math.round((expiredOrders / timeoutDenominator) * 10000) / 10000
      : 0;

    result.push({
      storeId: String(store.id),
      storeName: store.name,
      totalOrders,
      completedOrders,
      averageWaitTime,
      timeoutRate,
    });
  });

  result.sort((a, b) => a.timeoutRate - b.timeoutRate);

  return result;
}

export async function checkPeakWarning(storeId: number): Promise<PeakWarningResponse> {
  const warnings: string[] = [];

  const store = StoreModel.findById(storeId);
  if (!store) {
    throw new AppError(404, '门店不存在', 'STORE_NOT_FOUND');
  }

  const queueResult = getCountQueueByStoreStmt().get(storeId) as { count: number };
  const currentQueueLength = queueResult.count;
  const capacity = store.capacity || 10;

  if (currentQueueLength > capacity * 0.8) {
    warnings.push(`当前等待队列长度(${currentQueueLength})已超过门店容量(${capacity})的80%`);
  }

  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const yesterdaySameTimeStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdaySameTimeEnd = new Date(yesterdaySameTimeStart.getTime() + 60 * 60 * 1000);

  const recentHourResult = getCountOrdersByStoreAndTimeRangeStmt().get(
    storeId,
    oneHourAgo.toISOString(),
    now.toISOString()
  ) as { count: number };
  const recentHourOrders = recentHourResult.count;

  const yesterdaySameHourResult = getCountOrdersByStoreAndTimeRangeStmt().get(
    storeId,
    yesterdaySameTimeStart.toISOString(),
    yesterdaySameTimeEnd.toISOString()
  ) as { count: number };
  const yesterdaySameHourOrders = yesterdaySameHourResult.count;

  if (yesterdaySameHourOrders > 0 && recentHourOrders > yesterdaySameHourOrders * 1.5) {
    warnings.push(
      `近1小时订单数(${recentHourOrders})已超过昨日同时段(${yesterdaySameHourOrders})的150%`
    );
  }

  return {
    hasWarning: warnings.length > 0,
    warnings,
  };
}

export async function exportStatisticsReport(
  storeId: number,
  startDate: string,
  endDate: string,
  format: string = 'csv'
): Promise<ExportReportResponse> {
  const statsList = getFindByStoreAndDateRangeStmt()
    .all(storeId, startDate, endDate) as StatisticsModel.Statistics[];

  const dailyStats = statsList.map((row) => parseStatsRow(row)).map(toStatisticsResponse);

  const headers = ['日期', '总订单', '完成订单', '取消订单', '过期订单', '平均等待时间(分钟)', '超时率'];

  const rows = dailyStats.map((stat) => {
    const timeoutDenominator = stat.completedOrders + stat.expiredOrders;
    const timeoutRate = timeoutDenominator > 0
      ? (stat.expiredOrders / timeoutDenominator).toFixed(4)
      : '0.0000';
    return [
      stat.date || '',
      String(stat.totalOrders),
      String(stat.completedOrders),
      String(stat.cancelledOrders),
      String(stat.expiredOrders),
      String(stat.averageWaitTime),
      timeoutRate,
    ];
  });

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const filename = `statistics_${storeId}_${startDate}_${endDate}.${format}`;

  return {
    format,
    content: csvContent,
    filename,
  };
}

export async function getMonthlyTrend(
  storeId: number,
  year: number,
  month: number
): Promise<MonthlyTrendResponse> {
  const paddedMonth = String(month).padStart(2, '0');
  const startDate = `${year}-${paddedMonth}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDate = `${year}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`;

  const statsList = getFindByStoreAndDateRangeStmt()
    .all(storeId, startDate, endDate) as StatisticsModel.Statistics[];

  const parsedStats = statsList.map((row) => parseStatsRow(row));

  const statsMap = new Map<string, StatisticsModel.Statistics>();
  parsedStats.forEach((stat) => {
    if (stat.date) {
      statsMap.set(stat.date, stat);
    }
  });

  const dailyStats: MonthlyTrendItem[] = [];
  let prevTotalOrders: number | null = null;
  let totalOrders = 0;
  let completedOrders = 0;
  let weightedTotalWaitTime = 0;
  let totalCompletedForWait = 0;

  for (let day = 1; day <= lastDay; day++) {
    const date = `${year}-${paddedMonth}-${String(day).padStart(2, '0')}`;
    const stat = statsMap.get(date);

    const dayTotalOrders = stat?.total_orders || 0;
    const dayCompletedOrders = stat?.completed_orders || 0;
    const dayCancelledOrders = stat?.cancelled_orders || 0;
    const dayExpiredOrders = stat?.expired_orders || 0;
    const dayAvgWaitTime = stat?.avg_wait_time || 0;

    const timeoutDenominator = dayCompletedOrders + dayExpiredOrders;
    const timeoutRate = timeoutDenominator > 0
      ? Math.round((dayExpiredOrders / timeoutDenominator) * 10000) / 10000
      : 0;

    let growthRate: number | null = null;
    if (prevTotalOrders !== null && prevTotalOrders > 0) {
      growthRate = Math.round(((dayTotalOrders - prevTotalOrders) / prevTotalOrders) * 10000) / 10000;
    }

    dailyStats.push({
      date,
      totalOrders: dayTotalOrders,
      completedOrders: dayCompletedOrders,
      cancelledOrders: dayCancelledOrders,
      expiredOrders: dayExpiredOrders,
      averageWaitTime: dayAvgWaitTime,
      timeoutRate,
      growthRate,
    });

    totalOrders += dayTotalOrders;
    completedOrders += dayCompletedOrders;
    if (dayAvgWaitTime > 0 && dayCompletedOrders > 0) {
      weightedTotalWaitTime += dayAvgWaitTime * dayCompletedOrders;
      totalCompletedForWait += dayCompletedOrders;
    }

    prevTotalOrders = dayTotalOrders;
  }

  const averageWaitTime = totalCompletedForWait > 0
    ? Math.round((weightedTotalWaitTime / totalCompletedForWait) * 100) / 100
    : 0;

  let overallGrowthRate: number | null = null;
  if (dailyStats.length >= 2) {
    const firstDay = dailyStats[0];
    const lastDayStat = dailyStats[dailyStats.length - 1];
    if (firstDay.totalOrders > 0) {
      overallGrowthRate = Math.round(
        ((lastDayStat.totalOrders - firstDay.totalOrders) / firstDay.totalOrders) * 10000
      ) / 10000;
    }
  }

  return {
    year,
    month,
    dailyStats,
    summary: {
      totalOrders,
      completedOrders,
      averageWaitTime,
      overallGrowthRate,
    },
  };
}

export default {
  verifyOrder,
  getStoreDashboard,
  getStatistics,
  recordPeakHour,
  updateDailyStats,
  getOrdersByStatus,
  getStoreList,
  createStore,
  updateStore,
  getWeeklyStatistics,
  getStoreComparisonStatistics,
  checkPeakWarning,
  exportStatisticsReport,
  getMonthlyTrend,
};
