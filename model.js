/**
 * MongoDB 数据模型定义文件
 * 用于定义标注数据的 Schema 和数据模型
 */

// ==================== 导入依赖 ====================
const mongoose = require('mongoose');
// 从 mongodb 驱动中导入 Int32 类型，用于确保整数类型的精确存储
const { Int32 } = require('mongodb'); 

// 导入数据库连接函数
const connectDB = require('./db');

// ==================== 定义 Schema（数据结构） ====================
/**
 * annotationSchema - 标注数据的 Mongoose Schema
 * 定义了标注数据的字段结构、数据类型和约束条件
 */
const annotationSchema = new mongoose.Schema({
  // slide 字段：包含幻灯片的基本信息（嵌套对象）
  slide: {
    // 分组 ID，类型为数字，必填
    groupId: { 
      type: Number, 
      required: true 
    },
    // 病理样本 ID，类型为数字，必填
    pathologyId: { 
      type: Number, 
      required: true 
    },
    // 幻灯片 ID，类型为数字，必填
    slideId: { 
      type: Number, 
      required: true 
    }
  },
  // 标注 ID，唯一标识一个标注，类型为数字，必填
  annotationId: { 
    type: Number, 
    required: true 
  },
  // 标注内容项，可以是任意类型的数组（支持复杂数据结构）
  Item: { 
    type: [mongoose.Schema.Types.Mixed], 
    required: true 
  }
}, { 
  // 指定 MongoDB 中的集合名称为 'annotation_marks'
  collection: 'annotation_marks' 
});

// ==================== 中间件钩子（Hook） ====================
/**
 * pre('save') 钩子 - 在数据保存前执行
 * 功能：将所有数字类型的字段转换为 Int32 类型
 * 原因：确保整数在 MongoDB 中精确存储，避免浮点数精度问题
 */
annotationSchema.pre('save', function(next) {
  // 将 annotationId 转换为 Int32
  this.annotationId = new Int32(this.annotationId);
  // 将 slide 对象中的各 ID 字段转换为 Int32
  this.slide.groupId = new Int32(this.slide.groupId);
  this.slide.pathologyId = new Int32(this.slide.pathologyId);
  this.slide.slideId = new Int32(this.slide.slideId);
  
  // 调用 next() 继续执行保存操作
  next();
});

// ==================== 创建数据模型 ====================
/**
 * Annotation 模型
 * 第一个参数是模型名称，第二个是 Schema
 * Mongoose 会自动在 MongoDB 中创建名为 'annotations' 的集合
 * （注意：Mongoose 会自动在 collection 名称后加 's'）
 */
const Annotation = mongoose.model('Annotation', annotationSchema);

// ==================== 导出模块 ====================
module.exports = { 
  connectDB,  // 数据库连接函数
  Annotation  // 标注数据模型
};
