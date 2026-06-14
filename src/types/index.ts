export type OrderStatus = 'pending' | 'queued' | 'called' | 'arrived' | 'completed' | 'cancelled' | 'expired';

export type OrderPriority = 'normal' | 'priority' | 'vip';

export type StoreStatus = 'open' | 'paused' | 'closed';

export type NotificationType = 'queue_updated' | 'your_turn' | 'almost_there' | 'rescheduled' | 'cancelled' | 'completed' | 'expired';

export interface Store {
  id: string;
  name: string;
  address: string;
  status: StoreStatus;
  capacity: number;
  processingTime: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface Order {
  id: string;
  storeId: string;
  orderNo: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  amount: number;
  status: OrderStatus;
  priority: OrderPriority;
  pickupNumber: string;
  queuePosition: number;
  estimatedWaitTime: number;
  timeSlot?: string;
  callbackUrl?: string;
  createdAt: Date;
  calledAt?: Date;
  arrivedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  expiredAt?: Date;
}

export interface QueueEntry {
  id: string;
  storeId: string;
  orderId: string;
  pickupNumber: string;
  priority: OrderPriority;
  position: number;
  status: OrderStatus;
  createdAt: Date;
  calledAt?: Date;
}

export interface TimeSlot {
  id: string;
  storeId: string;
  date: string;
  startTime: string;
  endTime: string;
  capacity: number;
  used: number;
  createdAt: Date;
}

export interface NotificationLog {
  id: string;
  orderId: string;
  type: NotificationType;
  content: string;
  recipient: string;
  sentAt: Date;
  status: 'pending' | 'sent' | 'failed';
}

export interface DailyStatistics {
  date: string;
  storeId: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  expiredOrders: number;
  averageWaitTime: number;
  peakHour: string;
}

export interface Statistics {
  daily: DailyStatistics[];
  totalOrders: number;
  totalCompleted: number;
  totalCancelled: number;
  averageWaitTime: number;
}

export interface PaginationParams {
  page: number;
  pageSize: number;
}

export interface PaginationResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CreateStoreRequest {
  name: string;
  address: string;
  capacity: number;
  processingTime: number;
}

export interface UpdateStoreRequest {
  name?: string;
  address?: string;
  status?: StoreStatus;
  capacity?: number;
  processingTime?: number;
}

export interface StoreResponse extends Omit<Store, 'createdAt' | 'updatedAt'> {
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderRequest {
  storeId: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  amount: number;
  priority?: OrderPriority;
  timeSlot?: TimeSlotData;
  callbackUrl?: string;
}

export interface RescheduleOrderRequest {
  timeSlot: TimeSlotData;
}

export interface CancelOrderRequest {
  reason: string;
}

export interface UpdateOrderRequest {
  status?: OrderStatus;
  priority?: OrderPriority;
  timeSlot?: string;
}

export interface OrderResponse extends Omit<Order, 'createdAt' | 'calledAt' | 'arrivedAt' | 'completedAt' | 'cancelledAt' | 'expiredAt'> {
  createdAt: string;
  calledAt?: string;
  arrivedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  expiredAt?: string;
}

export interface QueueEntryResponse extends Omit<QueueEntry, 'createdAt' | 'calledAt'> {
  createdAt: string;
  calledAt?: string;
}

export interface CreateTimeSlotRequest {
  storeId: string;
  date: string;
  startTime: string;
  endTime: string;
  capacity: number;
}

export interface TimeSlotResponse extends Omit<TimeSlot, 'createdAt'> {
  createdAt: string;
}

export interface SendNotificationRequest {
  orderId: string;
  type: NotificationType;
  content: string;
  recipient: string;
}

export interface NotificationLogResponse extends Omit<NotificationLog, 'sentAt'> {
  sentAt: string;
}

export interface StatisticsResponse {
  date?: string;
  storeId?: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  expiredOrders: number;
  averageWaitTime: number;
  peakHour?: string;
}

export interface DashboardResponse {
  date: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  expiredOrders: number;
  avgWaitTime: number;
  currentQueueLength: number;
  currentCalledNumber?: string;
  peakHours: { hour: string; count: number }[];
  statusDistribution: { status: string; count: number }[];
}

export interface TimeSlotData {
  id?: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface QueueStatusResponse {
  storeId: string;
  storeName: string;
  currentQueueLength: number;
  averageWaitTime: number;
  nextPickupNumber?: string;
  entries: QueueEntryResponse[];
}

export interface OrderProgressResponse {
  orderId: string;
  orderNo: string;
  status: OrderStatus;
  pickupNumber: string;
  queuePosition: number;
  estimatedWaitTime: number;
  aheadCount: number;
  formattedWaitTime: string;
}

export interface ErrorResponse {
  code: number;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiResponse<T = void> {
  success: boolean;
  data?: T;
  error?: ErrorResponse;
}
