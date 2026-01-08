/**
 * 标注路由模块
 * 处理标注数据的增删改查 API
 */

const express = require('express');
const router = express.Router();
const {connectDB, Annotation} = require('../model.js');

/**
 * GET /annotation
 * 查询标注数据
 * 查询参数: groupId, pathologyId, slideId
 */
router.get("/", async (req, res, next) => {
  try {
    // 构建查询条件
    const query = {
      'slide.groupId': parseInt(req.query.groupId, 10),
      'slide.pathologyId': parseInt(req.query.pathologyId, 10),
      'slide.slideId': parseInt(req.query.slideId, 10)
    };
    
    // 连接数据库并查询数据
    await connectDB();
    const rows = await Annotation.find(query);
    
    // 返回成功响应
    res.status(200).json({
      success: true,
      message: "查询成功",
      data: rows
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /annotation
 * 创建新的标注数据
 */
router.post("/", async (req, res, next) => {
  try {
    await connectDB();
    const data = req.body;
    
    // 解析 JSON 字符串为对象
    data.Item = JSON.parse(data.Item);
    
    // 创建新的标注记录
    const row = await Annotation.create(data);
    
    res.status(201).json({
      success: true,
      message: "插入成功",
      data: row
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /annotation
 * 更新标注数据
 */
router.put("/", async (req, res, next) => {
  try {
    await connectDB();
    const data = req.body;
    
    // 解析 JSON 字符串为对象
    data.Item = JSON.parse(data.Item);
    
    // 查找并更新
    const row = await Annotation.findByIdAndUpdate(
      data._id,
      data,
      { new: true, runValidators: true }
    );
    
    if (!row) {
      return res.status(404).json({
        success: false,
        message: "标注不存在"
      });
    }
    
    res.status(200).json({
      success: true,
      message: "更新成功",
      data: row
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /annotation
 * 删除标注数据
 */
router.delete("/", async (req, res, next) => {
  try {
    await connectDB();
    const data = req.body;
    
    // 查找并删除指定 ID 的标注
    const row = await Annotation.findByIdAndDelete(data._id);
    
    if (!row) {
      return res.status(404).json({
        success: false,
        message: "标注不存在"
      });
    }
    
    res.status(200).json({
      success: true,
      message: "删除成功"
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /annotation/:id
 * 根据 ID 查询单个标注
 */
router.get("/:id", async (req, res, next) => {
  try {
    await connectDB();
    const row = await Annotation.findById(req.params.id);
    
    if (!row) {
      return res.status(404).json({
        success: false,
        message: "标注不存在"
      });
    }
    
    res.status(200).json({
      success: true,
      message: "查询成功",
      data: row
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
