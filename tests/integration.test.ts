import request from 'supertest';
import app from '../src/index';

describe('多门店自提排队系统 - 集成测试', () => {
  let storeId: number;
  let orderId1: number;
  let orderId2: number;
  let orderId3: number;

  describe('运营查询模块 - 门店管理', () => {
    it('应该创建门店成功', async () => {
      const res = await request(app)
        .post('/api/operation/stores')
        .send({
          name: '北京国贸店',
          address: '北京市朝阳区国贸中心B1层',
          capacity: 20,
          processingTime: 5,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('北京国贸店');
      expect(res.body.data.status).toBe('open');
      expect(res.body.data.capacity).toBe(20);
      storeId = parseInt(res.body.data.id, 10);
    });

    it('应该获取门店列表成功', async () => {
      const res = await request(app)
        .get('/api/operation/stores')
        .query({ page: 1, pageSize: 10 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.data.length).toBeGreaterThan(0);
    });

    it('应该更新门店信息成功', async () => {
      const res = await request(app)
        .put(`/api/operation/stores/${storeId}`)
        .send({
          name: '北京国贸旗舰店',
          capacity: 30,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('北京国贸旗舰店');
      expect(res.body.data.capacity).toBe(30);
    });
  });

  describe('接入接口模块 - 订单创建', () => {
    it('应该创建普通订单成功', async () => {
      const res = await request(app)
        .post('/api/access/orders')
        .send({
          storeId: String(storeId),
          customerName: '张三',
          customerPhone: '13800138001',
          items: [
            { id: '1', name: '拿铁咖啡', quantity: 2, price: 28 },
            { id: '2', name: '提拉米苏', quantity: 1, price: 38 },
          ],
          amount: 94,
          priority: 'normal',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.orderNo).toMatch(/^ORD-\d{8}-\d{5}$/);
      expect(res.body.data.pickupNumber).toMatch(/^[A-Z]\d{3}$/);
      expect(res.body.data.status).toBe('queued');
      expect(res.body.data.queuePosition).toBe(1);
      expect(res.body.data.estimatedWaitTime).toBeGreaterThanOrEqual(0);
      orderId1 = parseInt(res.body.data.id, 10);
    });

    it('应该创建VIP订单并优先排队', async () => {
      const res = await request(app)
        .post('/api/access/orders')
        .send({
          storeId: String(storeId),
          customerName: '李四',
          customerPhone: '13800138002',
          items: [
            { id: '3', name: '美式咖啡', quantity: 1, price: 22 },
          ],
          amount: 22,
          priority: 'vip',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.priority).toBe('vip');
      expect(res.body.data.queuePosition).toBe(1);
      orderId2 = parseInt(res.body.data.id, 10);
    });

    it('应该创建优先订单并排在普通订单前', async () => {
      const res = await request(app)
        .post('/api/access/orders')
        .send({
          storeId: String(storeId),
          customerName: '王五',
          customerPhone: '13800138003',
          items: [
            { id: '4', name: '卡布奇诺', quantity: 1, price: 26 },
          ],
          amount: 26,
          priority: 'priority',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.priority).toBe('priority');
      expect(res.body.data.queuePosition).toBe(2);
      orderId3 = parseInt(res.body.data.id, 10);
    });

    it('创建订单时验证失败应该返回错误', async () => {
      const res = await request(app)
        .post('/api/access/orders')
        .send({
          storeId: String(storeId),
          customerName: '',
          customerPhone: 'invalid-phone',
          items: [],
          amount: -10,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('创建订单时门店不存在应该返回404', async () => {
      const res = await request(app)
        .post('/api/access/orders')
        .send({
          storeId: '999',
          customerName: '赵六',
          customerPhone: '13800138004',
          items: [
            { id: '1', name: '美式咖啡', quantity: 1, price: 22 },
          ],
          amount: 22,
        });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe(404);
    });
  });

  describe('接入接口模块 - 订单查询和操作', () => {
    it('应该查询订单进度成功', async () => {
      const res = await request(app)
        .get(`/api/access/orders/${orderId1}/progress`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.orderId).toBe(String(orderId1));
      expect(res.body.data.queuePosition).toBe(3);
      expect(res.body.data.aheadCount).toBe(2);
      expect(res.body.data.formattedWaitTime).toBeDefined();
    });

    it('应该改约订单成功', async () => {
      const res = await request(app)
        .put(`/api/access/orders/${orderId3}/reschedule`)
        .send({
          timeSlot: {
            date: '2025-06-16',
            startTime: '14:00',
            endTime: '15:00',
          },
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('queued');
    });

    it('应该取消订单成功', async () => {
      const res = await request(app)
        .post(`/api/access/orders/${orderId3}/cancel`)
        .send({
          reason: '临时有事，无法取货',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.success).toBe(true);
    });

    it('取消已取消的订单应该返回错误', async () => {
      const res = await request(app)
        .post(`/api/access/orders/${orderId3}/cancel`)
        .send({
          reason: '再次取消',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('排队规则模块 - 队列管理', () => {
    it('应该获取队列状态成功', async () => {
      const res = await request(app)
        .get(`/api/queue/store/${storeId}/status`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storeId).toBe(String(storeId));
      expect(res.body.data.currentQueueLength).toBe(2);
      expect(res.body.data.entries.length).toBe(2);
      expect(res.body.data.entries[0].priority).toBe('vip');
      expect(res.body.data.entries[1].priority).toBe('normal');
    });

    it('应该呼叫下一位顾客成功（VIP优先）', async () => {
      const res = await request(app)
        .post(`/api/queue/store/${storeId}/call-next`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.orderId).toBe(String(orderId2));
      expect(res.body.data.status).toBe('called');
      expect(res.body.data.priority).toBe('vip');
    });

    it('应该呼叫下一位顾客成功（普通订单）', async () => {
      const res = await request(app)
        .post(`/api/queue/store/${storeId}/call-next`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.orderId).toBe(String(orderId1));
      expect(res.body.data.status).toBe('called');
      expect(res.body.data.priority).toBe('normal');
    });

    it('队列为空时呼叫应该返回提示', async () => {
      const res = await request(app)
        .post(`/api/queue/store/${storeId}/call-next`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeNull();
    });

    it('应该暂停门店服务成功', async () => {
      const res = await request(app)
        .post(`/api/queue/store/${storeId}/pause`)
        .send({ reason: '系统维护' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('paused');
    });

    it('门店暂停时呼叫应该返回错误', async () => {
      const res = await request(app)
        .post(`/api/queue/store/${storeId}/call-next`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('应该恢复门店服务成功', async () => {
      const res = await request(app)
        .post(`/api/queue/store/${storeId}/resume`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('open');
    });
  });

  describe('运营查询模块 - 核销和统计', () => {
    it('应该核销订单成功', async () => {
      const res = await request(app)
        .post(`/api/operation/orders/${orderId2}/verify`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('completed');
      expect(res.body.data.completedAt).toBeDefined();
    });

    it('应该核销第二个订单成功', async () => {
      const res = await request(app)
        .post(`/api/operation/orders/${orderId1}/verify`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('completed');
    });

    it('核销未叫号的订单应该返回错误', async () => {
      const res = await request(app)
        .post(`/api/access/orders`)
        .send({
          storeId: String(storeId),
          customerName: '测试用户',
          customerPhone: '13800138005',
          items: [
            { id: '1', name: '测试商品', quantity: 1, price: 10 },
          ],
          amount: 10,
          priority: 'normal',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeDefined();
      const newOrderId = res.body.data.id;

      const verifyRes = await request(app)
        .post(`/api/operation/orders/${newOrderId}/verify`);

      expect(verifyRes.status).toBe(400);
      expect(verifyRes.body.success).toBe(false);
    });

    it('应该获取门店看板数据成功', async () => {
      const res = await request(app)
        .get(`/api/operation/store/${storeId}/dashboard`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.totalOrders).toBe(4);
      expect(res.body.data.completedOrders).toBe(2);
      expect(res.body.data.cancelledOrders).toBe(1);
      expect(res.body.data.currentQueueLength).toBe(1);
      expect(res.body.data.peakHours.length).toBe(24);
      expect(res.body.data.statusDistribution.length).toBe(7);
    });

    it('应该按状态查询订单成功', async () => {
      const res = await request(app)
        .get('/api/operation/orders')
        .query({
          storeId: String(storeId),
          status: 'completed',
          page: 1,
          pageSize: 10,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.total).toBe(2);
      expect(res.body.data.data.length).toBe(2);
      expect(res.body.data.data[0].status).toBe('completed');
    });

    it('应该获取统计数据成功', async () => {
      const today = new Date().toISOString().split('T')[0];
      const res = await request(app)
        .get('/api/operation/statistics')
        .query({
          storeId: String(storeId),
          startDate: today,
          endDate: today,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  describe('通知中心模块', () => {
    it('应该获取订单通知历史成功', async () => {
      const res = await request(app)
        .get(`/api/notification/order/${orderId1}/history`)
        .query({ limit: '10' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    it('应该获取门店通知列表成功', async () => {
      const today = new Date().toISOString().split('T')[0];
      const res = await request(app)
        .get(`/api/notification/store/${storeId}`)
        .query({ date: today });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
    });
  });

  describe('排队规则模块 - 超时处理', () => {
    it('应该手动触发超时处理成功', async () => {
      const res = await request(app)
        .post('/api/queue/process-timeouts');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.expiredCount).toBeGreaterThanOrEqual(0);
    });
  });

  describe('健康检查', () => {
    it('应该返回健康状态成功', async () => {
      const res = await request(app).get('/health');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.timestamp).toBeDefined();
      expect(res.body.uptime).toBeGreaterThan(0);
    });
  });

  describe('404处理', () => {
    it('访问不存在的路径应该返回404', async () => {
      const res = await request(app).get('/api/nonexistent');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });
});
