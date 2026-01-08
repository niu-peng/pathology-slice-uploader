/**
 * 路由索引模块
 * 集中管理和导出所有路由
 */

const express = require('express');
const router = express.Router();

// 导入各模块路由
const annotationRouter = require('./annotation');      // 标注路由
const uploadRouter = require('./upload');             // 文件上传路由

// ==================== 挂载路由 ====================
// 所有 /annotation 开头的请求都由 annotationRouter 处理
router.use('/annotation', annotationRouter);

// 所有 /upload 开头的请求都由 uploadRouter 处理
router.use('/upload', uploadRouter);

// 健康检查端点
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: '服务器运行正常',
    timestamp: new Date().toISOString()
  });
});

// API 信息端点
router.get('/api-info', (req, res) => {
  res.json({
    success: true,
    name: 'Annotation API Service',
    version: '1.0.0',
    endpoints: {
      health: 'GET /health',
      annotations: {
        list: 'GET /annotation?groupId=&pathologyId=&slideId=',
        getById: 'GET /annotation/:id',
        create: 'POST /annotation',
        update: 'PUT /annotation',
        delete: 'DELETE /annotation'
      }
    }
  });
});

module.exports = router;
