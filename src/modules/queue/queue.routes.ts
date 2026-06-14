import { Router } from 'express';
import queueController from './queue.controller';

const router = Router();

router.post('/store/:id/call-next', queueController.callNext);
router.post('/store/:id/pause', queueController.pauseStore);
router.post('/store/:id/resume', queueController.resumeStore);
router.get('/store/:id/status', queueController.getQueueStatus);
router.post('/process-timeouts', queueController.processTimeouts);

export { router };
export default router;
