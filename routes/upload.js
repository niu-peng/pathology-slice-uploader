/**
 * 病理切片文件上传路由模块
 * 支持超大文件（GB级别）切片上传
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const {
  CHUNK_SIZE,
  TEMP_DIR,
  initTempDir,
  getUploadProgress,
  cleanupTempDir,
  mergeChunks,
  verifyFileIntegrity
} = require('../utils/fileChunk');

const router = express.Router();

// ==================== 允许的病理切片文件格式 ====================
const ALLOWED_WSI_FORMATS = [
  // Aperio
  '.svs',
  // TIFF 变体
  '.tif', '.tiff',
  // Hamamatsu
  '.ndpi',
  // Leica
  '.scn',
  // 3DHISTECH
  '.kfb',
  // SVSlide
  '.svslide',
  // Philips
  '.bif',
  // Ventana
  '.vms', '.vmu',
  // Aperio MRXS
  '.mrxs',
  // Danish Panoramic
  '.sdpc',
  // 通用格式
  '.pxb', '.ibl', '.tmap', '.csp', '.tron',
  // 其他
  '.mdss', '.dmetrix', '.zyp', '.hwp'
];

/**
 * 验证文件扩展名是否允许
 */
function isAllowedFileFormat(filename) {
  const ext = path.extname(filename).toLowerCase();
  return ALLOWED_WSI_FORMATS.includes(ext);
}

/**
 * 获取文件的目标存储目录
 */
function getTargetDirectory(fileExt) {
  const dirMap = {
    '.svs': 'aperio',
    '.ndpi': 'hamamatsu',
    '.scn': 'leica',
    '.kfb': '3dhistech',
    '.mrxs': 'aperio_mrxs',
    '.bif': 'philips',
    '.vms': 'ventana',
    '.vmu': 'ventana',
    '.tif': 'tiff',
    '.tiff': 'tiff'
  };
  
  return dirMap[fileExt.toLowerCase()] || 'others';
}

// ==================== 配置 multer（普通上传）================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const fileExt = path.extname(file.originalname);
    const subDir = getTargetDirectory(fileExt);
    const uploadDir = path.join('uploads', subDir);
    
    // 确保目录存在
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // 使用时间戳和原始文件名
    const timestamp = Date.now();
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    cb(null, `${timestamp}-${safeName}`);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 * 1024,  // 50GB 限制
    files: 1
  },
  fileFilter: function (req, file, cb) {
    console.log('=== Multer fileFilter ===');
    console.log('file:', file);
    console.log('file.originalname:', file.originalname);
    
    if (!isAllowedFileFormat(file.originalname)) {
      return cb(new Error(`不支持的文件格式: ${path.extname(file.originalname)}。仅支持: ${ALLOWED_WSI_FORMATS.join(', ')}`));
    }
    cb(null, true);
  }
});

// ==================== 配置 multer（分片上传，不验证格式）================
// 分片上传使用临时目录，不进行文件格式验证
const chunkStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, TEMP_DIR);
  },
  filename: function (req, file, cb) {
    // 生成分片临时文件名
    cb(null, `chunk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
  }
});

const uploadChunk = multer({
  storage: chunkStorage,
  limits: {
    fileSize: 10 * 1024 * 1024,  // 10MB 限制（比前端分片大小稍大，留缓冲）
    files: 1
  }
  // 分片上传不进行文件格式验证
});

// ==================== API 路由定义 ====================

/**
 * GET /upload/wsi/init
 * 初始化上传（返回 uploadId）
 */
router.post('/wsi/init', (req, res, next) => {
  try {
    // console.log('=== 初始化上传请求 ===');
    // console.log('req.body:', req.body);
    // console.log('Content-Type:', req.headers['content-type']);
    
    const { filename, fileSize, md5 } = req.body;
    console.log('filename:', filename, 'fileSize:', fileSize);
    
    if (!filename || !fileSize) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数: filename, fileSize'
      });
    }
    
    // 验证文件格式
    if (!isAllowedFileFormat(filename)) {
      return res.status(400).json({
        success: false,
        message: `不支持的文件格式: ${path.extname(filename)}`
      });
    }
    
    // 生成唯一 uploadId
    const uploadId = crypto.randomUUID();
    const timestamp = Date.now();
    const fileExt = path.extname(filename);
    const safeName = filename.replace(/[^a-zA-Z0-9.-]/g, '_');
    const targetFilename = `${timestamp}-${safeName}`;
    
    // 初始化临时目录
    initTempDir(uploadId);
    
    const totalChunks = Math.ceil(fileSize / CHUNK_SIZE);
    
    res.json({
      success: true,
      message: '上传初始化成功',
      data: {
        uploadId,
        targetFilename,
        targetDir: path.join('uploads', getTargetDirectory(fileExt)),
        totalChunks,
        chunkSize: CHUNK_SIZE,
        extensions: ALLOWED_WSI_FORMATS
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /upload/wsi/chunk
 * 上传文件切片（使用专门的 chunk multer，不验证格式）
 */
router.post('/wsi/chunk', uploadChunk.single('file'), (req, res, next) => {
  try {
    const { uploadId, chunkIndex, totalChunks } = req.body;
    const chunkFile = req.file;
    
    if (!uploadId || chunkIndex === undefined || !chunkFile) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数: uploadId, chunkIndex, chunkFile'
      });
    }
    
    const tempDir = initTempDir(uploadId);
    const chunkPath = path.join(tempDir, `chunk_${chunkIndex}`);
    
    // 重命名临时文件为分片编号
    fs.renameSync(chunkFile.path, chunkPath);
    
    // 返回进度信息
    const progress = getUploadProgress(uploadId, totalChunks);
    
    res.json({
      success: true,
      message: `分片 ${chunkIndex} 上传成功`,
      data: {
        chunkIndex: parseInt(chunkIndex),
        uploaded: progress.uploaded,
        total: progress.total,
        progress: progress.progress
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /upload/wsi/merge
 * 合并文件切片
 */
router.post('/wsi/merge', async (req, res, next) => {
  try {
    const { uploadId, filename, md5 } = req.body;
    
    if (!uploadId || !filename) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数: uploadId, filename'
      });
    }
    
    const tempDir = path.join(TEMP_DIR, uploadId);
    if (!fs.existsSync(tempDir)) {
      return res.status(400).json({
        success: false,
        message: '上传会话不存在或已过期'
      });
    }
    
    // 获取分片数量
    const files = fs.readdirSync(tempDir)
      .filter(f => f.startsWith('chunk_'));
    const totalChunks = files.length;
    
    if (totalChunks === 0) {
      return res.status(400).json({
        success: false,
        message: '没有找到文件切片'
      });
    }
    
    const fileExt = path.extname(filename);
    const targetDir = path.join('uploads', getTargetDirectory(fileExt));
    
    // 确保目标目录存在
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    
    // 执行合并
    const result = await mergeChunks(uploadId, filename, targetDir);
    
    // 验证文件完整性（如果提供了 MD5）
    let integrityCheck = null;
    if (md5) {
      const isValid = await verifyFileIntegrity(result.path, md5);
      integrityCheck = {
        expected: md5,
        valid: isValid
      };
      
      if (!isValid) {
        // 删除无效文件
        fs.unlinkSync(result.path);
        return res.status(400).json({
          success: false,
          message: '文件完整性验证失败',
          data: { integrityCheck }
        });
      }
    }
    
    res.json({
      success: true,
      message: '文件上传并合并成功',
      data: {
        ...result,
        md5: md5 || null,
        integrityCheck,
        totalChunks,
        fileExt: fileExt
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /upload/wsi/progress
 * 查询上传进度
 */
router.get('/wsi/progress', (req, res, next) => {
  try {
    const { uploadId, totalChunks } = req.query;
    
    if (!uploadId) {
      return res.status(400).json({
        success: false,
        message: '缺少参数: uploadId'
      });
    }
    
    const progress = getUploadProgress(uploadId, parseInt(totalChunks) || 0);
    
    res.json({
      success: true,
      message: '获取进度成功',
      data: progress
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /upload/wsi/cancel
 * 取消上传
 */
router.delete('/wsi/cancel', (req, res, next) => {
  try {
    const { uploadId } = req.body;
    
    if (!uploadId) {
      return res.status(400).json({
        success: false,
        message: '缺少参数: uploadId'
      });
    }
    
    cleanupTempDir(uploadId);
    
    res.json({
      success: true,
      message: '上传已取消，临时文件已清理'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /upload/wsi
 * 普通文件上传（非切片，适用于小文件）
 */
router.post('/wsi', upload.single('file'), (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: '没有上传文件'
      });
    }
    
    const file = req.file;
    const fileExt = path.extname(file.originalname);
    
    // 转换为相对于项目根目录的路径格式
    const relativePath = path.relative(__dirname, file.path).replace(/^\.\.\//, '');
    
    res.json({
      success: true,
      message: '文件上传成功',
      data: {
        filename: file.filename,
        originalName: file.originalname,
        path: relativePath,
        size: file.size,
        md5: file.filename.split('-')[0], // 时间戳作为标识
        fileExt: fileExt,
        category: getTargetDirectory(fileExt)
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /upload/wsi/formats
 * 获取支持的文件格式列表
 */
router.get('/wsi/formats', (req, res) => {
  res.json({
    success: true,
    message: '支持的病理切片文件格式',
    data: {
      extensions: ALLOWED_WSI_FORMATS,
      maxChunkSize: CHUNK_SIZE,
      maxFileSize: '50GB',
      description: '支持各种病理切片扫描仪的专有格式'
    }
  });
});

/**
 * GET /upload/wsi/list
 * 列出已上传的文件
 */
router.get('/wsi/list', (req, res, next) => {
  try {
    const uploadsDir = 'uploads';
    const { category, page = 1, limit = 20 } = req.query;
    
    if (!fs.existsSync(uploadsDir)) {
      return res.json({
        success: true,
        message: '获取文件列表成功',
        data: {
          files: [],
          total: 0,
          page: parseInt(page),
          limit: parseInt(limit)
        }
      });
    }
    
    // 递归获取所有文件
    const getAllFiles = (dir, fileList = []) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          getAllFiles(fullPath, fileList);
        } else if (entry.isFile() && !entry.name.startsWith('.')) {
          const stats = fs.statSync(fullPath);
          fileList.push({
            filename: entry.name,
            path: fullPath,
            size: stats.size,
            category: path.basename(dir),
            createdAt: stats.birthtime,
            modifiedAt: stats.mtime
          });
        }
      }
      
      return fileList;
    };
    
    let files = getAllFiles(uploadsDir);
    
    // 按类别过滤
    if (category) {
      files = files.filter(f => f.category === category);
    }
    
    // 按时间排序（最新的在前）
    files.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    // 分页
    const startIndex = (parseInt(page) - 1) * parseInt(limit);
    const paginatedFiles = files.slice(startIndex, startIndex + parseInt(limit));
    
    res.json({
      success: true,
      message: '获取文件列表成功',
      data: {
        files: paginatedFiles,
        total: files.length,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(files.length / parseInt(limit))
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
