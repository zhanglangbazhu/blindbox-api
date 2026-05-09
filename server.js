// 老师盲盒后端API服务器
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3001;

// 确保目录存在
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
[DATA_DIR, UPLOADS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// 数据文件路径
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SCORES_FILE = path.join(DATA_DIR, 'scores.json');
const COLLECTIONS_FILE = path.join(DATA_DIR, 'collections.json');

// 初始化数据文件
function initDataFiles() {
  [USERS_FILE, SCORES_FILE, COLLECTIONS_FILE].forEach(file => {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify([]));
    }
  });
}
initDataFiles();

// 读取数据
function readData(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return [];
  }
}

// 写入数据
function writeData(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// CORS配置 - 允许Netlify域名
const corsOptions = {
  origin: function (origin, callback) {
    // 允许所有来源（包括null用于本地测试）
    const allowedOrigins = [
      'https://blindbox-game.netlify.app',
      'https://*.netlify.app',
      'http://localhost:3000',
      'http://localhost:5500',
      null
    ];
    if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.netlify.app')) {
      callback(null, true);
    } else {
      callback(null, true); // 暂时允许所有，方便调试
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// 文件上传配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB限制
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('只允许上传 JPG/PNG/GIF/WEBP 格式的图片'), false);
    }
  }
});

// 老师配置
const TEACHERS = [
  { id: '地理_月月鸟', name: '月月鸟', subject: '地理' },
  { id: '语文_哞哞', name: '哞哞', subject: '语文' },
  { id: '英语_高高', name: '高高', subject: '英语' },
  { id: '物理_强强', name: '强强', subject: '物理' },
  { id: '化学_华华', name: '华华', subject: '化学' },
  { id: '数学_鱼鱼', name: '鱼鱼', subject: '数学' }
];

const EMOTIONS = ['开心', '生气', '伤心', '摸鱼', '牛逼', '卷王'];
const TOTAL_CARDS = TEACHERS.length * EMOTIONS.length; // 36张卡

// ==================== API接口 ====================

// 1. 用户注册
app.post('/api/register', (req, res) => {
  try {
    const { nickname, avatar, deviceId } = req.body;
    
    if (!nickname || nickname.trim().length === 0) {
      return res.status(400).json({ success: false, message: '昵称不能为空' });
    }
    
    if (nickname.length > 10) {
      return res.status(400).json({ success: false, message: '昵称最多10个字符' });
    }
    
    const users = readData(USERS_FILE);
    
    // 检查昵称是否被占用
    if (users.find(u => u.nickname === nickname)) {
      return res.status(400).json({ success: false, message: '昵称已被占用' });
    }
    
    // 创建新用户
    const userId = `user_${uuidv4().replace(/-/g, '').substr(0, 12)}`;
    const newUser = {
      id: userId,
      nickname: nickname.trim(),
      avatar: avatar || '🐰',
      deviceId: deviceId || '',
      createdAt: Date.now()
    };
    
    users.push(newUser);
    writeData(USERS_FILE, users);
    
    // 初始化该用户的分数和收藏
    const scores = readData(SCORES_FILE);
    scores.push({ userId, totalCollected: 0, goldCards: 0, totalDraws: 0, streak: 1 });
    writeData(SCORES_FILE, scores);
    
    res.json({ success: true, user: newUser });
  } catch (error) {
    console.error('注册错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 2. 用户登录（通过昵称）
app.post('/api/login', (req, res) => {
  try {
    const { nickname, deviceId } = req.body;
    
    const users = readData(USERS_FILE);
    const user = users.find(u => u.nickname === nickname);
    
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 更新deviceId
    if (deviceId) {
      user.deviceId = deviceId;
      writeData(USERS_FILE, users);
    }
    
    res.json({ success: true, user });
  } catch (error) {
    console.error('登录错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 3. 上传头像
app.post('/api/avatar', upload.single('avatar'), (req, res) => {
  try {
    const { userId } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ success: false, message: '请选择图片' });
    }
    
    if (!userId) {
      return res.status(400).json({ success: false, message: '缺少用户ID' });
    }
    
    const avatarUrl = `/uploads/${req.file.filename}`;
    
    // 更新用户头像
    const users = readData(USERS_FILE);
    const user = users.find(u => u.id === userId);
    
    if (user) {
      user.avatar = avatarUrl;
      writeData(USERS_FILE, users);
    }
    
    res.json({ success: true, avatarUrl });
  } catch (error) {
    console.error('上传头像错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 4. 获取用户头像
app.get('/api/avatar/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const users = readData(USERS_FILE);
    const user = users.find(u => u.id === userId);
    
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 如果是自定义上传的头像
    if (user.avatar && user.avatar.startsWith('/uploads/')) {
      const avatarPath = path.join(__dirname, user.avatar);
      if (fs.existsSync(avatarPath)) {
        return res.sendFile(avatarPath);
      }
    }
    
    // 默认头像（emoji直接返回）
    res.json({ success: true, avatar: user.avatar, isEmoji: true });
  } catch (error) {
    console.error('获取头像错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 5. 更新收集进度
app.post('/api/score', (req, res) => {
  try {
    const { userId, totalCollected, goldCards, totalDraws } = req.body;
    
    if (!userId) {
      return res.status(400).json({ success: false, message: '缺少用户ID' });
    }
    
    const scores = readData(SCORES_FILE);
    const scoreIndex = scores.findIndex(s => s.userId === userId);
    
    if (scoreIndex >= 0) {
      scores[scoreIndex].totalCollected = totalCollected || scores[scoreIndex].totalCollected;
      scores[scoreIndex].goldCards = goldCards || scores[scoreIndex].goldCards;
      scores[scoreIndex].totalDraws = totalDraws || scores[scoreIndex].totalDraws;
      scores[scoreIndex].updatedAt = Date.now();
    } else {
      scores.push({
        userId,
        totalCollected: totalCollected || 0,
        goldCards: goldCards || 0,
        totalDraws: totalDraws || 0,
        createdAt: Date.now()
      });
    }
    
    writeData(SCORES_FILE, scores);
    
    res.json({ success: true });
  } catch (error) {
    console.error('更新分数错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 6. 获取排行榜
app.get('/api/leaderboard', (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    
    const users = readData(USERS_FILE);
    const scores = readData(SCORES_FILE);
    
    // 合并用户和分数数据
    const leaderboard = scores.map(score => {
      const user = users.find(u => u.id === score.userId);
      if (!user) return null;
      
      return {
        userId: user.id,
        nickname: user.nickname,
        avatar: user.avatar,
        totalCollected: score.totalCollected,
        goldCards: score.goldCards,
        totalDraws: score.totalDraws
      };
    }).filter(Boolean);
    
    // 按收集数量降序排序
    leaderboard.sort((a, b) => {
      if (b.totalCollected !== a.totalCollected) {
        return b.totalCollected - a.totalCollected;
      }
      return b.goldCards - a.goldCards;
    });
    
    // 只返回前limit名
    const result = leaderboard.slice(0, limit);
    
    res.json({ success: true, leaderboard: result });
  } catch (error) {
    console.error('获取排行榜错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 7. 获取某用户收集详情
app.get('/api/collection/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const users = readData(USERS_FILE);
    const user = users.find(u => u.id === userId);
    
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    
    // 读取该用户的收藏详情
    let collections = [];
    const collectionsFile = readData(COLLECTIONS_FILE);
    
    // 从scores获取汇总数据
    const scores = readData(SCORES_FILE);
    const userScore = scores.find(s => s.userId === userId);
    
    res.json({
      success: true,
      user: {
        id: user.id,
        nickname: user.nickname,
        avatar: user.avatar
      },
      stats: {
        totalCollected: userScore ? userScore.totalCollected : 0,
        goldCards: userScore ? userScore.goldCards : 0,
        totalDraws: userScore ? userScore.totalDraws : 0,
        collectionRate: userScore ? Math.round((userScore.totalCollected / TOTAL_CARDS) * 100) : 0
      },
      totalCards: TOTAL_CARDS
    });
  } catch (error) {
    console.error('获取收藏详情错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 8. 保存收集详情
app.post('/api/collection', (req, res) => {
  try {
    const { userId, collections } = req.body;
    
    if (!userId) {
      return res.status(400).json({ success: false, message: '缺少用户ID' });
    }
    
    let allCollections = readData(COLLECTIONS_FILE);
    
    // 替换该用户的收藏数据
    allCollections = allCollections.filter(c => c.userId !== userId);
    
    if (collections && Array.isArray(collections)) {
      allCollections.push(...collections.map(c => ({ ...c, userId })));
    }
    
    writeData(COLLECTIONS_FILE, allCollections);
    
    res.json({ success: true });
  } catch (error) {
    console.error('保存收藏详情错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 9. 获取稀有度统计
app.get('/api/stats/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    
    const collections = readData(COLLECTIONS_FILE);
    const userCollections = collections.filter(c => c.userId === userId);
    
    // 统计各稀有度数量
    // 开心/伤心 = 普通(C)
    // 生气/摸鱼 = 稀有(B)  
    // 牛逼/卷王 = 史诗(A)
    const rarityStats = {
      C: 0, // 普通
      B: 0, // 稀有
      A: 0  // 史诗
    };
    
    const rarityMap = {
      '开心': 'C',
      '伤心': 'C',
      '生气': 'B',
      '摸鱼': 'B',
      '牛逼': 'A',
      '卷王': 'A'
    };
    
    userCollections.forEach(c => {
      const rarity = rarityMap[c.emotion];
      if (rarity) {
        rarityStats[rarity]++;
      }
    });
    
    res.json({
      success: true,
      stats: rarityStats
    });
  } catch (error) {
    console.error('获取稀有度统计错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
});

// 10. 健康检查
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// 错误处理中间件
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: '图片大小不能超过2MB' });
    }
  }
  
  res.status(500).json({ success: false, message: err.message || '服务器错误' });
});

// 启动服务器
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🎁 老师盲盒API服务器已启动`);
  console.log(`📡 监听端口: ${PORT}`);
  console.log(`🌐 访问地址: http://localhost:${PORT}`);
  console.log(`📋 API文档:`);
  console.log(`   POST /api/register - 用户注册`);
  console.log(`   POST /api/login - 用户登录`);
  console.log(`   POST /api/avatar - 上传头像`);
  console.log(`   GET  /api/avatar/:userId - 获取头像`);
  console.log(`   POST /api/score - 更新分数`);
  console.log(`   GET  /api/leaderboard - 排行榜`);
  console.log(`   GET  /api/collection/:userId - 收藏详情`);
});
