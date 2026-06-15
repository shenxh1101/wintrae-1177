import { Router } from 'express';
import { validateRequest } from '../../middleware/requestValidator';
import notificationController from './notification.controller';

const router = Router();

router.post(
  '/send',
  validateRequest({
    body: {
      orderId: {
        required: true,
        type: 'string',
        custom: (value) => {
          const num = parseInt(value as string, 10);
          return isNaN(num) ? 'orderId 必须是有效的数字' : null;
        },
      },
      type: {
        required: true,
        type: 'string',
        enum: [
          'queue_updated',
          'your_turn',
          'almost_there',
          'rescheduled',
          'cancelled',
          'completed',
          'expired',
        ],
      },
      channel: {
        type: 'string',
        enum: ['sms', 'in_app', 'email'],
      },
    },
  }),
  notificationController.sendNotification
);

router.get(
  '/order/:id/history',
  validateRequest({
    params: {
      id: {
        required: true,
        type: 'string',
        custom: (value) => {
          const num = parseInt(value as string, 10);
          return isNaN(num) ? 'orderId 必须是有效的数字' : null;
        },
      },
    },
    query: {
      limit: {
        type: 'string',
        custom: (value) => {
          if (value === undefined) return null;
          const num = parseInt(value as string, 10);
          return isNaN(num) || num < 1 || num > 200
            ? 'limit 必须是 1-200 之间的数字'
            : null;
        },
      },
    },
  }),
  notificationController.getNotificationHistory
);

router.get(
  '/store/:id',
  validateRequest({
    params: {
      id: {
        required: true,
        type: 'string',
        custom: (value) => {
          const num = parseInt(value as string, 10);
          return isNaN(num) ? 'storeId 必须是有效的数字' : null;
        },
      },
    },
    query: {
      date: {
        type: 'string',
        custom: (value) => {
          if (value === undefined) return null;
          const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
          return dateRegex.test(value as string)
            ? null
            : 'date 格式必须是 YYYY-MM-DD';
        },
      },
    },
  }),
  notificationController.getStoreNotifications
);

router.post('/callbacks/retry', notificationController.retryCallbacks);

router.get(
  '/store/:storeId/callbacks',
  validateRequest({
    params: {
      storeId: {
        required: true,
        type: 'string',
        custom: (value) => {
          const num = parseInt(value as string, 10);
          return isNaN(num) ? 'storeId 必须是有效的数字' : null;
        },
      },
    },
    query: {
      page: {
        type: 'string',
        custom: (value) => {
          if (value === undefined) return null;
          const num = parseInt(value as string, 10);
          return isNaN(num) || num < 1 ? 'page 必须是大于 0 的数字' : null;
        },
      },
      pageSize: {
        type: 'string',
        custom: (value) => {
          if (value === undefined) return null;
          const num = parseInt(value as string, 10);
          return isNaN(num) || num < 1 || num > 200
            ? 'pageSize 必须是 1-200 之间的数字'
            : null;
        },
      },
    },
  }),
  notificationController.getStoreCallbackLogs
);

router.get(
  '/store/:storeId/notifications/filter',
  validateRequest({
    params: {
      storeId: {
        required: true,
        type: 'string',
        custom: (value) => {
          const num = parseInt(value as string, 10);
          return isNaN(num) ? 'storeId 必须是有效的数字' : null;
        },
      },
    },
    query: {
      startDate: {
        type: 'string',
        custom: (value) => {
          if (value === undefined) return null;
          const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
          return dateRegex.test(value as string)
            ? null
            : 'startDate 格式必须是 YYYY-MM-DD';
        },
      },
      endDate: {
        type: 'string',
        custom: (value) => {
          if (value === undefined) return null;
          const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
          return dateRegex.test(value as string)
            ? null
            : 'endDate 格式必须是 YYYY-MM-DD';
        },
      },
      channel: {
        type: 'string',
        enum: ['sms', 'in_app', 'email'],
      },
      type: {
        type: 'string',
        enum: [
          'queue_updated',
          'your_turn',
          'almost_there',
          'rescheduled',
          'cancelled',
          'completed',
          'expired',
        ],
      },
      status: {
        type: 'string',
        enum: ['pending', 'sent', 'failed'],
      },
      limit: {
        type: 'string',
        custom: (value) => {
          if (value === undefined) return null;
          const num = parseInt(value as string, 10);
          return isNaN(num) || num < 1 || num > 500
            ? 'limit 必须是 1-500 之间的数字'
            : null;
        },
      },
    },
  }),
  notificationController.filterStoreNotifications
);

export default router;
