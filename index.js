/**
 * Express 服务器入口文件
 * 标注数据 API 服务
 */

// ==================== 导入依赖模块 ====================
const express = require('express');              // Web 框架
const path = require('path');                    // 路径处理
const bodyParser = require('body-parser');       // 请求体解析
// const multer = require('multer');              // 文件上传中间件（当前未使用）

// ==================== 导入路由 ====================
const routes = require('./routes/index');        // 路由索引

// ==================== 创建 Express 应用实例 ====================
const app = express();
const port = 9999;

// ==================== 中间件配置 ====================
// 解析 URL 编码的请求体
app.use(bodyParser.urlencoded({ extended: false }));
// 解析 JSON 请求体
app.use(bodyParser.json());

// ==================== 静态文件服务（可选）================
// 如果需要提供前端静态文件，可以取消注释
// app.use(express.static(path.join(__dirname, 'public')));

// ==================== 跨域设置（CORS）================
/**
 * 设置跨域访问中间件
 * 允许前端应用访问此 API 服务
 */
app.all("*", function(req, res, next) {
  // 设置允许跨域的域名，*代表允许任意域名跨域
  res.header("Access-Control-Allow-Origin", req.headers.origin || '*');
  
  // 允许的请求头类型
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  // 跨域允许的请求方式 
  res.header("Access-Control-Allow-Methods", "PUT,POST,GET,DELETE,OPTIONS");
  // 可以带 cookies
  res.header("Access-Control-Allow-Credentials", true);

  // 处理预检请求（OPTIONS 请求）
  if (req.method == 'OPTIONS') {
    res.sendStatus(200);  // 返回 200 状态码
  } else {
    next();  // 继续执行后续中间件和路由
  }
});

// ==================== 请求日志中间件（可选）================
// 如果需要记录请求日志，可以取消注释
/*
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});
*/

// ==================== 挂载路由 ====================
// 所有 API 请求都以 /api 为前缀
app.use('/api', routes);

// ==================== 静态资源配置 ====================
// 配置uploads目录为静态资源目录，允许通过URL访问上传的文件
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 根路径重定向到 API 信息页
app.get('/', (req, res) => {
  res.redirect('/api/api-info');
});

// ==================== 启动服务器 ====================
app.listen(port, () => {
  console.log(`✅ Annotation Server running at http://localhost:${port}`);
  console.log(`📚 API Documentation: http://localhost:${port}/api/api-info`);
  console.log(`🏥 Health Check: http://localhost:${port}/api/health`);
});

// ==================== 错误处理中间件 ====================
// ⚠️ 错误处理中间件必须写在所有路由后面，否则根本不会被触发。
app.use((err, req, res, next) => {
  console.error("🔥 全局错误:", err);
  
  // 根据错误类型返回不同的状态码
  let statusCode = err.statusCode || 500;
  let message = err.message || "服务器内部错误";
  
  // Mongoose 验证错误
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = "数据验证失败";
  }
  
  // Mongoose 强制转换错误（如 ID 格式错误）
  if (err.name === 'CastError') {
    statusCode = 400;
    message = "参数格式错误";
  }
  
  res.status(statusCode).json({
    success: false,
    msg: message,
    detail: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// ==================== 404 处理中间件 ====================
// 放在所有路由之后
app.use((req, res) => {
  res.status(404).json({
    success: false,
    msg: "请求的资源不存在",
    path: req.originalUrl
  });
});

// ==================== 文件上传配置示例 ====================
// 如果需要支持文件上传，可以使用以下配置：

/*
// 配置 multer 存储
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/')  // 文件保存到 uploads 目录
  },
  filename: function (req, file, cb) {
    // 使用时间戳和原始文件名
    cb(null, Date.now() + '-' + file.originalname)
  }
});

// 创建 multer 实例
const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024  // 限制文件大小为 5MB
  },
  fileFilter: function (req, file, cb) {
    // 只允许特定文件类型
    const allowedTypes = /jpeg|jpg|png|gif|pdf/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('只允许图片和 PDF 文件!'));
    }
  }
});

// 文件上传路由示例
app.post('/upload', upload.single('file'), (req, res) => {
  try {
    res.json({
      success: true,
      message: '文件上传成功',
      data: {
        filename: req.file.filename,
        path: req.file.path,
        size: req.file.size
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '文件上传失败',
      error: error.message
    });
  }
});
*/

module.exports = app;  // 导出 app 实例供测试使用
