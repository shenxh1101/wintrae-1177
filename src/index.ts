import express from 'express';
import { initTables } from './config/database';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiCallLogger } from './middleware/apiCallLogger';
import { logger } from './utils/logger';
import accessRoutes from './modules/access/access.routes';
import queueRoutes from './modules/queue/queue.routes';
import notificationRoutes from './modules/notification/notification.routes';
import operationRoutes from './modules/operation/operation.routes';
import storeAdminRoutes from './modules/store-admin/store-admin.routes';
import queueService from './modules/queue/queue.service';
import notificationService from './modules/notification/notification.service';

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, _res, next) => {
  logger.info('请求到达', {
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  next();
});

app.use(apiCallLogger);

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.use('/api/access', accessRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/notification', notificationRoutes);
app.use('/api/operation', operationRoutes);
app.use('/api/store-admin', storeAdminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer(): Promise<void> {
  try {
    initTables();
    logger.info('数据库初始化完成');

    const server = app.listen(PORT, () => {
      logger.info(`服务器启动成功，监听端口 ${PORT}`);
      logger.info(`健康检查: http://localhost:${PORT}/health`);
      logger.info(`API文档: http://localhost:${PORT}/api/access/orders`);
    });

    const timeoutInterval = setInterval(() => {
      try {
        const count = queueService.processTimeouts();
        if (count > 0) {
          logger.info(`定时任务处理了 ${count} 个超时订单`);
        }
      } catch (err) {
        logger.error('超时处理任务失败', { error: err });
      }
    }, 60 * 1000);

    const callbackRetryInterval = setInterval(() => {
      try {
        notificationService.retryFailedCallbacks().then((result) => {
          if (result && result.total > 0) {
            logger.info(`定时任务重试回调完成`, {
              total: result.total,
              success: result.success,
              failed: result.failed,
            });
          }
        }).catch((err) => {
          logger.error('回调重试任务失败', { error: err });
        });
      } catch (err) {
        logger.error('回调重试任务启动失败', { error: err });
      }
    }, 60 * 1000);

    const gracefulShutdown = (signal: string) => {
      logger.info(`收到 ${signal} 信号，正在优雅关闭...`);
      clearInterval(timeoutInterval);
      clearInterval(callbackRetryInterval);
      server.close(() => {
        logger.info('服务器已关闭');
        process.exit(0);
      });
      setTimeout(() => {
        logger.error('强制关闭服务器');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (err) {
    logger.error('服务器启动失败', { error: err });
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

export default app;
