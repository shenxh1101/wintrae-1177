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

router.get('/store/:storeId/statistics/weekly', operationController.getWeeklyStatistics);
router.get('/statistics/comparison', operationController.getStoreComparisonStatistics);
router.get('/store/:storeId/statistics/peak-warning', operationController.checkPeakWarning);
router.get('/store/:storeId/statistics/export', operationController.exportStatisticsReport);
router.get('/store/:storeId/statistics/monthly-trend', operationController.getMonthlyTrend);

export default router;
