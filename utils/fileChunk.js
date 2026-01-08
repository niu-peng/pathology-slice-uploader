/**
 * 文件切片工具模块
 * 支持大文件分片上传、合并和断点续传
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ==================== 配置常量 ====================
const CHUNK_SIZE = 5 * 1024 * 1024; // 切片大小：5MB
const TEMP_DIR = 'uploads/.temp';   // 临时目录（存放切片）

/**
 * 确保目录存在
 */
function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * 计算文件 MD5 哈希值
 */
function calculateFileHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('md5');
    const stream = fs.createReadStream(filePath);
    
    stream.on('data', (data) => hash.update(data));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

/**
 * 获取文件的分片信息
 */
async function getFileChunksInfo(filePath) {
  const stats = fs.statSync(filePath);
  const fileSize = stats.size;
  const totalChunks = Math.ceil(fileSize / CHUNK_SIZE);
  
  return {
    filename: path.basename(filePath),
    totalSize: fileSize,
    chunkSize: CHUNK_SIZE,
    totalChunks: totalChunks,
    md5: await calculateFileHash(filePath)
  };
}

/**
 * 检查并创建临时目录
 */
function initTempDir(uploadId) {
  const tempDir = path.join(TEMP_DIR, uploadId);
  ensureDir(tempDir);
  return tempDir;
}

/**
 * 获取上传进度
 */
function getUploadProgress(uploadId, totalChunks) {
  const tempDir = path.join(TEMP_DIR, uploadId);
  
  if (!fs.existsSync(tempDir)) {
    return {
      uploaded: 0,
      total: totalChunks,
      progress: 0,
      chunks: []
    };
  }
  
  const files = fs.readdirSync(tempDir);
  const uploadedChunks = files
    .filter(f => f.startsWith('chunk_'))
    .map(f => parseInt(f.split('_')[1]))
    .sort((a, b) => a - b);
  
  return {
    uploaded: uploadedChunks.length,
    total: totalChunks,
    progress: Math.round((uploadedChunks.length / totalChunks) * 100),
    chunks: uploadedChunks
  };
}

/**
 * 清理临时文件（上传完成或取消后）
 */
function cleanupTempDir(uploadId) {
  const tempDir = path.join(TEMP_DIR, uploadId);
  if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * 合并文件切片
 */
async function mergeChunks(uploadId, filename, targetDir) {
  const tempDir = path.join(TEMP_DIR, uploadId);
  const targetPath = path.join(targetDir, filename);
  
  // 获取所有切片文件并排序
  const files = fs.readdirSync(tempDir)
    .filter(f => f.startsWith('chunk_'))
    .sort((a, b) => parseInt(a.split('_')[1]) - parseInt(b.split('_')[1]));
  
  // 创建写入流
  const writeStream = fs.createWriteStream(targetPath);
  
  return new Promise((resolve, reject) => {
    let currentIndex = 0;
    
    function writeNextChunk() {
      if (currentIndex >= files.length) {
        writeStream.end();
        return;
      }
      
      const chunkFile = path.join(tempDir, files[currentIndex]);
      const readStream = fs.createReadStream(chunkFile);
      
      readStream.pipe(writeStream, { end: false });
      
      readStream.on('end', () => {
        currentIndex++;
        writeNextChunk();
      });
      
      readStream.on('error', reject);
    }
    
    writeStream.on('finish', () => {
      // 清理临时文件
      cleanupTempDir(uploadId);
      
      // 返回合并后的文件信息
      const stats = fs.statSync(targetPath);
      // 返回相对于项目根目录的路径，格式为 uploads/category/filename
      const relativePath = path.relative(__dirname, targetPath).replace(/^\.\.\//, '');
      resolve({
        path: relativePath,
        size: stats.size,
        filename: filename
      });
    });
    
    writeStream.on('error', reject);
    
    // 开始合并
    writeNextChunk();
  });
}

/**
 * 验证文件完整性
 */
async function verifyFileIntegrity(filePath, expectedMd5) {
  const actualMd5 = await calculateFileHash(filePath);
  return actualMd5 === expectedMd5;
}

module.exports = {
  CHUNK_SIZE,
  TEMP_DIR,
  ensureDir,
  calculateFileHash,
  getFileChunksInfo,
  initTempDir,
  getUploadProgress,
  cleanupTempDir,
  mergeChunks,
  verifyFileIntegrity
};
