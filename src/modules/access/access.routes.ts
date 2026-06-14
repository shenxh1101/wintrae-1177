import { Router } from 'express';
import { validateRequest, ValidationSchema } from '../../middleware/requestValidator';
import * as accessController from './access.controller';

const router = Router();

const createOrderSchema: ValidationSchema = {
  body: {
    storeId: {
      required: true,
      type: 'string',
    },
    customerName: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 100,
    },
    customerPhone: {
      required: true,
      type: 'string',
      pattern: /^1[3-9]\d{9}$/,
    },
    items: {
      required: true,
      type: 'array',
      custom: (value: unknown) => {
        const items = value as unknown[];
        if (items.length === 0) {
          return '订单项不能为空';
        }
        for (let i = 0; i < items.length; i++) {
          const item = items[i] as Record<string, unknown>;
          if (!item.name || typeof item.name !== 'string') {
            return `订单项[${i}]缺少商品名称`;
          }
          if (!item.quantity || typeof item.quantity !== 'number' || item.quantity <= 0) {
            return `订单项[${i}]数量必须大于0`;
          }
          if (typeof item.price !== 'number' || item.price < 0) {
            return `订单项[${i}]价格不能为负数`;
          }
        }
        return null;
      },
    },
    amount: {
      required: true,
      type: 'number',
      min: 0,
    },
    priority: {
      type: 'string',
      enum: ['normal', 'priority', 'vip'],
    },
    timeSlot: {
      type: 'object',
      custom: (value: unknown) => {
        if (!value) return null;
        const slot = value as Record<string, unknown>;
        if (!slot.date || typeof slot.date !== 'string') {
          return '时间段缺少日期';
        }
        if (!slot.startTime || typeof slot.startTime !== 'string') {
          return '时间段缺少开始时间';
        }
        if (!slot.endTime || typeof slot.endTime !== 'string') {
          return '时间段缺少结束时间';
        }
        return null;
      },
    },
    callbackUrl: {
      type: 'string',
      pattern: /^https?:\/\//,
    },
  },
};

const rescheduleOrderSchema: ValidationSchema = {
  params: {
    id: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
  body: {
    timeSlot: {
      required: true,
      type: 'object',
      custom: (value: unknown) => {
        const slot = value as Record<string, unknown>;
        if (!slot.date || typeof slot.date !== 'string') {
          return '时间段缺少日期';
        }
        if (!slot.startTime || typeof slot.startTime !== 'string') {
          return '时间段缺少开始时间';
        }
        if (!slot.endTime || typeof slot.endTime !== 'string') {
          return '时间段缺少结束时间';
        }
        return null;
      },
    },
  },
};

const cancelOrderSchema: ValidationSchema = {
  params: {
    id: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
  body: {
    reason: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 500,
    },
  },
};

const queryProgressSchema: ValidationSchema = {
  params: {
    id: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
};

router.post(
  '/orders',
  validateRequest(createOrderSchema),
  accessController.createOrder
);

router.get(
  '/orders/:id/progress',
  validateRequest(queryProgressSchema),
  accessController.queryProgress
);

router.put(
  '/orders/:id/reschedule',
  validateRequest(rescheduleOrderSchema),
  accessController.rescheduleOrder
);

router.post(
  '/orders/:id/cancel',
  validateRequest(cancelOrderSchema),
  accessController.cancelOrder
);

export default router;
