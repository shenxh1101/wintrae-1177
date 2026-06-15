import { Router } from 'express';
import { validateRequest, ValidationSchema } from '../../middleware/requestValidator';
import * as storeAdminController from './store-admin.controller';

const router = Router();

const createStoreApiKeySchema: ValidationSchema = {
  params: {
    storeId: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
  body: {
    name: {
      type: 'string',
      minLength: 1,
      maxLength: 100,
    },
    expiresAt: {
      type: 'string',
    },
  },
};

const listStoreApiKeysSchema: ValidationSchema = {
  params: {
    storeId: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
};

const revokeStoreApiKeySchema: ValidationSchema = {
  params: {
    storeId: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
    keyId: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
};

const getStoreApiCallLogsSchema: ValidationSchema = {
  params: {
    storeId: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
  query: {
    startDate: {
      type: 'string',
    },
    endDate: {
      type: 'string',
    },
    page: {
      type: 'string',
      pattern: /^\d+$/,
    },
    pageSize: {
      type: 'string',
      pattern: /^\d+$/,
    },
  },
};

const updateStoreConfigSchema: ValidationSchema = {
  params: {
    storeId: {
      required: true,
      type: 'string',
      pattern: /^\d+$/,
    },
  },
  body: {
    defaultCallbackUrl: {
      type: 'string',
    },
    notificationChannels: {
      type: 'array',
      custom: (value: unknown) => {
        if (value === undefined) return null;
        const channels = value as unknown[];
        for (let i = 0; i < channels.length; i++) {
          if (typeof channels[i] !== 'string') {
            return `通知渠道[${i}]必须是字符串`;
          }
        }
        return null;
      },
    },
  },
};

router.post(
  '/stores/:storeId/api-keys',
  validateRequest(createStoreApiKeySchema),
  storeAdminController.createStoreApiKey
);

router.get(
  '/stores/:storeId/api-keys',
  validateRequest(listStoreApiKeysSchema),
  storeAdminController.listStoreApiKeys
);

router.post(
  '/stores/:storeId/api-keys/:keyId/revoke',
  validateRequest(revokeStoreApiKeySchema),
  storeAdminController.revokeStoreApiKey
);

router.get(
  '/stores/:storeId/api-call-logs',
  validateRequest(getStoreApiCallLogsSchema),
  storeAdminController.getStoreApiCallLogs
);

router.put(
  '/stores/:storeId/config',
  validateRequest(updateStoreConfigSchema),
  storeAdminController.updateStoreConfig
);

export default router;
