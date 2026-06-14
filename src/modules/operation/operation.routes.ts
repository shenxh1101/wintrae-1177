import { Router } from 'express';
import * as operationController from './operation.controller';

const router = Router();

router.post('/orders/:id/verify', operationController.verifyOrder);
router.get('/store/:id/dashboard', operationController.getStoreDashboard);
router.get('/statistics', operationController.getStatistics);
router.get('/orders', operationController.getOrdersByStatus);
router.get('/stores', operationController.getStoreList);
router.post('/stores', operationController.createStore);
router.put('/stores/:id', operationController.updateStore);

export default router;
