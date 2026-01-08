const mongoose = require('mongoose');

const mongoURI = 'mongodb://192.168.31.111:27017/annotations';

let dbInstance = null; // 缓存 db 对象，防止重复连接

async function connectDB() {
  if (dbInstance) return dbInstance; // 已经连接过，直接返回

  try {
    const db = mongoose.connection;
    db.on('error', console.error.bind(console, 'MongoDB connection error:'));
    db.once('open', () => console.log(`✅ MongoDB ${db.name} connected`));
    await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    dbInstance = db; // 缓存
    return dbInstance;
  } catch (err) {
    console.error('❌ MongoDB connection failed', err);
    throw err;
  }
}

module.exports = connectDB;

