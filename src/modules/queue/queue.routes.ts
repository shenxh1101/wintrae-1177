import { Router } from 'express';
import queueController from './queue.controller';

const router = Router();

router.post('/store/:id/call-next', queueController.callNext);
router.post('/store/:id/pause', queueController.pauseStore);
router.post('/store/:id/resume', queueController.resumeStore);
router.get('/store/:id/status', queueController.getQueueStatus);
router.post('/process-timeouts', queueController.processTimeouts);
router.post('/store/:id/queue/jump', queueController.jumpQueue);
router.post('/store/:id/queue/priority', queueController.updateOrderPriority);
router.post('/store/:id/call-specific', queueController.callSpecificPickupNumber);
router.post('/store/:id/queue/complaint-move', queueController.moveOrderForwardForComplaint);
router.get('/store/:id/queue/operations', queueController.getAllQueueOperations);

export { router };
export default router;
