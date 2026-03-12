console.log('Server script starting...');
import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import pkg from 'pg';
const { Pool } = pkg;
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import http from 'http';
import { Server } from 'socket.io';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize DB Connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_nCe9cEvZHW2q@ep-bold-sky-adj7i2ge-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require',
  ssl: {
    rejectUnauthorized: false
  }
});

// Helper function to execute queries like better-sqlite3
const db = {
  prepare: (query: string) => {
    // Convert SQLite ? to PostgreSQL $1, $2, etc.
    let pgQuery = query;
    let paramCount = 1;
    while (pgQuery.includes('?')) {
      pgQuery = pgQuery.replace('?', `$${paramCount}`);
      paramCount++;
    }

    return {
      get: async (...params: any[]) => {
        const result = await pool.query(pgQuery, params);
        return result.rows[0];
      },
      all: async (...params: any[]) => {
        const result = await pool.query(pgQuery, params);
        return result.rows;
      },
      run: async (...params: any[]) => {
        const result = await pool.query(pgQuery, params);
        return { lastInsertRowid: result.rows[0]?.id || 0, changes: result.rowCount };
      }
    };
  },
  exec: async (query: string) => {
    await pool.query(query);
  },
  transaction: (fn: Function) => {
    return async (...args: any[]) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(...args);
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    };
  }
};

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir)
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    cb(null, uniqueSuffix + '-' + file.originalname)
  }
});
const upload = multer({ storage: storage });

// Initialize DB
let dbInitialized = false;
try {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT,
        email TEXT UNIQUE,
        password TEXT,
        balance REAL DEFAULT 0,
        role TEXT DEFAULT 'user',
        reset_code TEXT,
        reset_expires TIMESTAMP,
        a_code TEXT UNIQUE,
        preferred_currency TEXT DEFAULT '$',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS categories (
        id SERIAL PRIMARY KEY,
        name TEXT,
        parent_id INTEGER,
        image_url TEXT,
        FOREIGN KEY(parent_id) REFERENCES categories(id)
    );
    CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name TEXT,
        description TEXT,
        image_url TEXT,
        price REAL,
        category_id INTEGER,
        currency TEXT DEFAULT '$',
        old_price REAL,
        FOREIGN KEY(category_id) REFERENCES categories(id)
    );
    CREATE TABLE IF NOT EXISTS recharge_requests (
        id SERIAL PRIMARY KEY,
        user_id INTEGER,
        transaction_number TEXT,
        amount REAL,
        currency TEXT,
        status TEXT DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        user_id INTEGER,
        product_id INTEGER,
        phone_or_id TEXT,
        paid_price REAL,
        status TEXT DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id),
        FOREIGN KEY(product_id) REFERENCES products(id)
    );
    CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
    );
    CREATE TABLE IF NOT EXISTS promo_codes (
        id SERIAL PRIMARY KEY,
        code TEXT UNIQUE,
        type TEXT,
        value REAL,
        currency TEXT DEFAULT '$',
        is_active INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS used_promo_codes (
        id SERIAL PRIMARY KEY,
        user_id INTEGER,
        promo_code_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id),
        FOREIGN KEY(promo_code_id) REFERENCES promo_codes(id)
    );
  `);
  dbInitialized = true;
} catch (error) {
  console.error('Database connection failed. Please check your DATABASE_URL:', error);
}

// Migrations for users table
try {
  const usersInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'users'").all() as any[];
  
  const hasCreatedAt = usersInfo.some(col => col.name === 'created_at');
  if (!hasCreatedAt) {
    await db.exec("ALTER TABLE users ADD COLUMN created_at TIMESTAMP;");
    await db.exec("UPDATE users SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL;");
  }
  
  const hasLastLogin = usersInfo.some(col => col.name === 'last_login');
  if (!hasLastLogin) {
    await db.exec("ALTER TABLE users ADD COLUMN last_login TIMESTAMP;");
  }
} catch (e) {
  console.error("Failed to run users migrations:", e);
}

try {
  const tableInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'categories'").all() as any[];
  const hasImageUrl = tableInfo.some(col => col.name === 'image_url');
  if (!hasImageUrl) {
    await db.exec('ALTER TABLE categories ADD COLUMN image_url TEXT;');
  }
} catch (e) {}

try {
  const tableInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'orders'").all() as any[];
  if (!tableInfo.some(col => col.name === 'paid_price')) {
    await db.exec('ALTER TABLE orders ADD COLUMN paid_price REAL;');
  }
} catch (e) {}

try {
  const tableInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'products'").all() as any[];
  if (!tableInfo.some(col => col.name === 'old_price')) {
    await db.exec('ALTER TABLE products ADD COLUMN old_price REAL;');
  }
} catch (e) {}

try {
  await db.exec('ALTER TABLE products ADD COLUMN category_id INTEGER REFERENCES categories(id);');
} catch (e) {
  // Column might already exist
}

try {
  await db.exec('ALTER TABLE products ADD COLUMN old_price REAL;');
} catch (e) {
  // Column might already exist
}

try {
  const tableInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'users'").all() as any[];
  if (!tableInfo.some(col => col.name === 'preferred_currency')) {
    await db.exec('ALTER TABLE users ADD COLUMN preferred_currency TEXT DEFAULT \'$\';');
  }
  if (!tableInfo.some(col => col.name === 'a_code')) {
    await db.exec('ALTER TABLE users ADD COLUMN a_code TEXT;');
    await db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_a_code ON users(a_code);');
  }
  if (!tableInfo.some(col => col.name === 'plain_password')) {
    await db.exec('ALTER TABLE users ADD COLUMN plain_password TEXT;');
  }
} catch (e) { console.log('Error adding user columns:', e); }

try {
  const tableInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'orders'").all() as any[];
  if (!tableInfo.some(col => col.name === 'user_read')) {
    await db.exec('ALTER TABLE orders ADD COLUMN user_read INTEGER DEFAULT 0;');
  }
} catch (e) { console.log('Error adding user_read to orders:', e); }

try {
  const tableInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'recharge_requests'").all() as any[];
  if (!tableInfo.some(col => col.name === 'user_read')) {
    await db.exec('ALTER TABLE recharge_requests ADD COLUMN user_read INTEGER DEFAULT 0;');
  }
  if (!tableInfo.some(col => col.name === 'transaction_number')) {
    await db.exec('ALTER TABLE recharge_requests ADD COLUMN transaction_number TEXT;');
  }
} catch (e) { console.log('Error adding columns to recharge_requests:', e); }

try {
  const tableInfo = await db.prepare("SELECT column_name as name FROM information_schema.columns WHERE table_name = 'promo_codes'").all() as any[];
  if (!tableInfo.some(col => col.name === 'currency')) {
    await db.exec("ALTER TABLE promo_codes ADD COLUMN currency TEXT DEFAULT '$';");
  }
} catch (e) { console.log('Error adding currency to promo_codes:', e); }

try {
  // Generate a_code for existing users
  const usersWithoutCode = await db.prepare('SELECT id FROM users WHERE a_code IS NULL').all() as any[];
  for (const user of usersWithoutCode) {
    let code;
    let isUnique = false;
    while (!isUnique) {
      code = 'A' + Math.floor(100000 + Math.random() * 900000);
      const existing = await db.prepare('SELECT id FROM users WHERE a_code = ?').get(code);
      if (!existing) isUnique = true;
    }
    await db.prepare('UPDATE users SET a_code = ? WHERE id = ?').run(code, user.id);
  }
} catch (e) {
  console.log('Error backfilling a_code:', e);
}

try {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        user_id INTEGER,
        title TEXT,
        content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
} catch (e) {}

// Default settings
try {
  const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING');
  await insertSetting.run('recharge_text', 'يرجى تحويل المبلغ إلى الحساب التالي ثم إدخال رقم العملية هنا.');
  await insertSetting.run('recharge_image', 'https://picsum.photos/seed/recharge/800/400');
  await insertSetting.run('instructions_text', 'أهلاً بك في قسم التعليمات. يمكنك هنا إضافة نصوص، روابط، أو حتى تضمين فيديوهات يوتيوب.');
  await insertSetting.run('contact_us_text', 'يمكنك التواصل معنا عبر الروابط التالية:');
  await insertSetting.run('exchange_rate', '1');
  await insertSetting.run('syp_rate', '15000');
  await insertSetting.run('try_rate', '32');
} catch (e) {
  console.error("Error inserting default settings:", e);
}

// Default admin
try {
  const adminExists = await db.prepare('SELECT id FROM users WHERE email = ?').get('admin@admin.com');
  if (!adminExists) {
    const defaultPassword = bcrypt.hashSync('admin123', 10);
    await db.prepare('INSERT INTO users (name, email, password, role, created_at) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)').run('Admin', 'admin@admin.com', defaultPassword, 'admin');
  }
} catch (e) {
  console.error("Error creating default admin:", e);
}

const app = express();
app.use(express.json());
app.use('/uploads', (req, res, next) => {
  console.log(`Serving upload: ${req.url}`);
  next();
}, express.static(uploadsDir));

// Test route
app.get('/test', (req, res) => {
  res.send('Server is running!');
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', env: process.env.NODE_ENV || 'development' });
});

// API Routes

// Auth Routes
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'جميع الحقول مطلوبة' });

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const adminEmails = process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.split(',').map(e => e.trim()) : [];
    const role = adminEmails.includes(email) ? 'admin' : 'user';

    let a_code;
    let isUnique = false;
    while (!isUnique) {
      a_code = 'A' + Math.floor(100000 + Math.random() * 900000);
      const existing = await db.prepare('SELECT id FROM users WHERE a_code = ?').get(a_code);
      if (!existing) isUnique = true;
    }

    const result = await db.prepare('INSERT INTO users (name, email, password, plain_password, role, a_code, created_at) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)').run(name, email, hashedPassword, password, role, a_code);
    const user = await db.prepare('SELECT id, name, email, balance, role, a_code, created_at FROM users WHERE id = ?').get(result.lastInsertRowid) as any;
    
    const io = req.app.get('io');
    if (io) io.emit('user_registered', user);
    
    res.json(user);
  } catch (err: any) {
    if (err.message.includes('UNIQUE constraint failed') || err.message.includes('duplicate key value')) {
      return res.status(400).json({ error: 'البريد الإلكتروني مسجل مسبقاً' });
    }
    res.status(500).json({ error: 'حدث خطأ أثناء التسجيل' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'البريد وكلمة السر مطلوبان' });

  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
  
  // Check if user exists
  if (!user) {
    return res.status(401).json({ error: 'البريد الإلكتروني غير مسجل، الرجاء إنشاء حساب جديد' });
  }

  // Check if user has a password (in case they used OAuth before)
  if (!user.password) {
    return res.status(401).json({ error: 'هذا الحساب لا يمتلك كلمة سر، يرجى استخدام استعادة كلمة المرور' });
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    return res.status(401).json({ error: 'كلمة المرور خاطئة' });
  }

  if (!user.a_code) {
    let a_code;
    let isUnique = false;
    while (!isUnique) {
      a_code = 'A' + Math.floor(100000 + Math.random() * 900000);
      const existing = await db.prepare('SELECT id FROM users WHERE a_code = ?').get(a_code);
      if (!existing) isUnique = true;
    }
    await db.prepare('UPDATE users SET a_code = ? WHERE id = ?').run(a_code, user.id);
    user.a_code = a_code;
  }

  const now = new Date().toISOString();
  await db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(now, user.id);
  user.last_login = now;

  const io = req.app.get('io');
  if (io) io.emit('user_active', { id: user.id, last_login: now, name: user.name, a_code: user.a_code, balance: user.balance, preferred_currency: user.preferred_currency });

  const { password: _, reset_code: __, reset_expires: ___, ...userWithoutPassword } = user;
  res.json(userWithoutPassword);
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body;
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });

  const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
  const expires = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

  await db.prepare('UPDATE users SET reset_code = ?, reset_expires = ? WHERE id = ?').run(resetCode, expires.toISOString(), user.id);

  // Send Email
  if (!process.env.GMAIL_USER || !process.env.GMAIL_PASS) {
    console.error('Gmail credentials missing');
    return res.status(500).json({ 
      error: 'خدمة البريد غير متوفرة حالياً، يرجى التواصل مع الإدارة.' 
    });
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_PASS,
    },
  });

  try {
    await transporter.sendMail({
      from: `"دعم الموقع" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: 'كود إعادة تعيين كلمة السر',
      text: `كود إعادة التعيين الخاص بك هو: ${resetCode}. صالح لمدة 15 دقيقة.`,
      html: `<p>كود إعادة التعيين الخاص بك هو: <b>${resetCode}</b></p><p>صالح لمدة 15 دقيقة.</p>`,
    });
    res.json({ success: true });
  } catch (err: any) {
    console.error('Email error:', err);
    res.status(500).json({ 
      error: 'فشل في إرسال البريد الإلكتروني. يرجى التأكد من صحة البيانات.' 
    });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  const { email, code, newPassword } = req.body;
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;

  if (!user || user.reset_code !== code) return res.status(400).json({ error: 'الكود غير صحيح' });
  
  const expires = new Date(user.reset_expires);
  if (expires < new Date()) return res.status(400).json({ error: 'انتهت صلاحية الكود' });

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  await db.prepare('UPDATE users SET password = ?, plain_password = ?, reset_code = NULL, reset_expires = NULL WHERE id = ?').run(hashedPassword, newPassword, user.id);

  res.json({ success: true });
});

app.post('/api/auth/restore', async (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: 'Missing user ID' });
  
  const user = await db.prepare('SELECT id, name, email, balance, role, a_code FROM users WHERE id = ?').get(id) as any;
  if (!user) return res.status(404).json({ error: 'User not found' });
  
  res.json(user);
});

app.get('/api/users/:id', async (req, res) => {
  const user = await db.prepare('SELECT id, name, email, balance, role, a_code, preferred_currency FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

async function getRates() {
  const sypSetting = await db.prepare('SELECT value FROM settings WHERE key = ?').get('syp_rate') as any;
  const trySetting = await db.prepare('SELECT value FROM settings WHERE key = ?').get('try_rate') as any;
  const syp = parseFloat(sypSetting?.value || '15000');
  const try_rate = parseFloat(trySetting?.value || '32');
  return { syp, try: try_rate };
}

function convertCurrency(amount: number, from: string, to: string, rates: { syp: number, try: number }) {
  const fromMap: Record<string, string> = { '$': '$', 'SYP': 'SYR', 'TRY': 'TRY', 'ل.س': 'SYR', 'ل.ت': 'TRY', 'SYR': 'SYR' };
  const toMap: Record<string, string> = { '$': '$', 'SYP': 'SYR', 'TRY': 'TRY', 'ل.س': 'SYR', 'ل.ت': 'TRY', 'SYR': 'SYR' };
  
  const normalizedFrom = fromMap[from] || from;
  const normalizedTo = toMap[to] || to;
  
  if (normalizedFrom === normalizedTo) return amount;
  
  let inUsd = amount;
  if (normalizedFrom === 'SYR') inUsd = amount / rates.syp;
  else if (normalizedFrom === 'TRY') inUsd = amount / rates.try;
  
  if (normalizedTo === 'SYR') return inUsd * rates.syp;
  if (normalizedTo === 'TRY') return inUsd * rates.try;
  return inUsd;
}

app.post('/api/users/:id/currency', async (req, res) => {
  const { currency } = req.body;
  const userId = req.params.id;
  
  const user = await db.prepare('SELECT balance, preferred_currency FROM users WHERE id = ?').get(userId) as any;
  if (!user) return res.status(404).json({ error: 'User not found' });
  
  if (user.preferred_currency !== currency) {
    const rates = await getRates();
    const newBalance = convertCurrency(user.balance, user.preferred_currency, currency, rates);
    await db.prepare('UPDATE users SET preferred_currency = ?, balance = ? WHERE id = ?').run(currency, newBalance, userId);
    
    const io = app.get('io');
    if (io) {
      io.emit('balance_updated', { userId: parseInt(userId), newBalance });
      io.emit('currency_updated', { userId: parseInt(userId), preferred_currency: currency, newBalance });
    }
    
    return res.json({ success: true, newBalance });
  }
  
  res.json({ success: true, balance: user.balance });
});

// Notifications
app.get('/api/notifications/:userId', async (req, res) => {
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.userId) as any;
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (user.role === 'admin') {
    const orders = await db.prepare("SELECT COUNT(*) as count FROM orders WHERE status = 'pending'").get() as any;
    const recharges = await db.prepare("SELECT COUNT(*) as count FROM recharge_requests WHERE status = 'pending'").get() as any;
    res.json({ orders: orders.count, recharges: recharges.count });
  } else {
    const orders = await db.prepare("SELECT COUNT(*) as count FROM orders WHERE user_id = ? AND status != 'pending' AND user_read = 0").get(user.id) as any;
    const recharges = await db.prepare("SELECT COUNT(*) as count FROM recharge_requests WHERE user_id = ? AND status != 'pending' AND user_read = 0").get(user.id) as any;
    res.json({ orders: orders.count, recharges: recharges.count });
  }
});

app.post('/api/notifications/read', async (req, res) => {
  const { user_id } = req.body;
  if (!user_id) return res.status(400).json({ error: 'Missing user_id' });
  
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(user_id) as any;
  if (user && user.role !== 'admin') {
    await db.prepare("UPDATE orders SET user_read = 1 WHERE user_id = ? AND status != 'pending'").run(user_id);
    await db.prepare("UPDATE recharge_requests SET user_read = 1 WHERE user_id = ? AND status != 'pending'").run(user_id);
  }
  
  res.json({ success: true });
});

// Upload endpoint
app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// Messages
app.get('/api/messages/:userId', async (req, res) => {
  const userId = req.params.userId;
  const messages = await db.prepare('SELECT * FROM messages WHERE user_id IS NULL OR user_id = ? ORDER BY created_at DESC').all(userId);
  res.json(messages);
});

app.post('/api/admin/messages', async (req, res) => {
  const { targetType, targetCode, title, content } = req.body;
  
  if (!title || !content) {
    return res.status(400).json({ error: 'العنوان والمحتوى مطلوبان' });
  }

  let userId = null;
  if (targetType === 'specific') {
    if (!targetCode) return res.status(400).json({ error: 'كود المستخدم مطلوب' });
    const user = await db.prepare('SELECT id FROM users WHERE a_code = ?').get(targetCode) as any;
    if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
    userId = user.id;
  }

  await db.prepare('INSERT INTO messages (user_id, title, content) VALUES (?, ?, ?)').run(userId, title, content);
  res.json({ success: true });
});

// Admin Balance Management
app.get('/api/admin/users/search', async (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'كود المستخدم مطلوب' });
  
  const user = await db.prepare('SELECT id, name, email, balance, a_code, preferred_currency FROM users WHERE a_code = ?').get(code);
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
  
  res.json(user);
});

app.post('/api/admin/balance', async (req, res) => {
  const { userId, amount, action, currency } = req.body;
  if (!userId || !amount || (action !== 'add' && action !== 'subtract')) {
    return res.status(400).json({ error: 'بيانات غير صالحة' });
  }

  const user = await db.prepare('SELECT balance, preferred_currency FROM users WHERE id = ?').get(userId) as any;
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });

  const rates = await getRates();
  const amountInUserCurrency = convertCurrency(parseFloat(amount), currency || '$', user.preferred_currency, rates);

  let newBalance = user.balance;
  let transactionNumber = '';
  if (action === 'add') {
    newBalance += amountInUserCurrency;
    transactionNumber = 'إيداع من قبل المسؤول';
  } else {
    newBalance = Math.max(0, newBalance - amountInUserCurrency);
    transactionNumber = 'سحب من قبل المسؤول';
  }

  try {
    await db.transaction(async () => {
      await db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(newBalance, userId);
      await db.prepare(`
        INSERT INTO recharge_requests (user_id, transaction_number, amount, currency, status) 
        VALUES (?, ?, ?, ?, 'accepted')
      `).run(userId, transactionNumber, amountInUserCurrency, user.preferred_currency);
    })();
    
    const io = app.get('io');
    if (io) io.emit('balance_updated', { userId: parseInt(userId), newBalance });
    
    res.json({ success: true, newBalance });
  } catch (err) {
    res.status(500).json({ error: 'حدث خطأ أثناء تحديث الرصيد' });
  }
});

try {
  await db.prepare("UPDATE users SET preferred_currency = 'SYR' WHERE preferred_currency = 'ل.س'").run();
  await db.prepare("UPDATE users SET preferred_currency = 'TRY' WHERE preferred_currency = 'ل.ت'").run();
} catch (e) {}

// Users Management
app.get('/api/admin/users', async (req, res) => {
  const limit = req.query.limit ? parseInt(req.query.limit as string) : 1000;
  const users = await db.prepare(`
    SELECT id, name, email, password, plain_password, balance, role, a_code, preferred_currency, created_at, last_login 
    FROM users 
    ORDER BY COALESCE(last_login, created_at) DESC 
    LIMIT $1
  `).all(limit);
  res.json(users);
});

app.delete('/api/admin/users/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.prepare('DELETE FROM users WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'حدث خطأ أثناء حذف المستخدم' });
  }
});

app.put('/api/admin/users/:id', async (req, res) => {
  const { id } = req.params;
  const { name, email, password, balance, role, a_code, preferred_currency } = req.body;
  
  try {
    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      await db.prepare(`
        UPDATE users 
        SET name = ?, email = ?, password = ?, plain_password = ?, balance = ?, role = ?, a_code = ?, preferred_currency = ?
        WHERE id = ?
      `).run(name, email, hashedPassword, password, balance, role, a_code, preferred_currency, id);
    } else {
      await db.prepare(`
        UPDATE users 
        SET name = ?, email = ?, balance = ?, role = ?, a_code = ?, preferred_currency = ?
        WHERE id = ?
      `).run(name, email, balance, role, a_code, preferred_currency, id);
    }
    res.json({ success: true });
  } catch (err: any) {
    if (err.message.includes('UNIQUE constraint failed') || err.message.includes('duplicate key value')) {
      return res.status(400).json({ error: 'البريد الإلكتروني أو كود المستخدم مسجل مسبقاً' });
    }
    res.status(500).json({ error: 'حدث خطأ أثناء تحديث المستخدم' });
  }
});

app.post('/api/admin/users/:id/logout', (req, res) => {
  const { id } = req.params;
  const io = req.app.get('io');
  if (io) {
    io.emit('force_logout', { userId: parseInt(id) });
  }
  res.json({ success: true });
});

app.get('/api/admin/stats', async (req, res) => {
  const userCount = await db.prepare('SELECT COUNT(*) as count FROM users').get() as any;
  const orderCount = await db.prepare('SELECT COUNT(*) as count FROM orders').get() as any;
  const totalBalance = await db.prepare('SELECT SUM(balance) as total FROM users').get() as any;
  res.json({
    userCount: userCount.count,
    orderCount: orderCount.count,
    totalBalance: totalBalance.total || 0
  });
});

// Categories
app.get('/api/categories', async (req, res) => {
  const categories = await db.prepare('SELECT * FROM categories').all();
  res.json(categories);
});

app.post('/api/categories', async (req, res) => {
  try {
    const { name, parent_id, image_url } = req.body;
    console.log("Adding category:", { name, parent_id, image_url });
    const result = await db.prepare('INSERT INTO categories (name, parent_id, image_url) VALUES (?, ?, ?)').run(name, parent_id || null, image_url || null);
    console.log("Category added with ID:", result.lastInsertRowid);
    
    const io = app.get('io');
    if (io) io.emit('categories_updated');
    
    res.json({ id: result.lastInsertRowid });
  } catch (err: any) {
    console.error("Error adding category:", err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/categories/:id', async (req, res) => {
  try {
    const { name, parent_id, image_url } = req.body;
    await db.prepare('UPDATE categories SET name = ?, parent_id = ?, image_url = ? WHERE id = ?').run(name, parent_id || null, image_url || null, req.params.id);
    
    const io = app.get('io');
    if (io) io.emit('categories_updated');
    
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/categories/:id', async (req, res) => {
  await db.prepare('UPDATE products SET category_id = NULL WHERE category_id = ?').run(req.params.id);
  await db.prepare('UPDATE categories SET parent_id = NULL WHERE parent_id = ?').run(req.params.id);
  await db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  
  const io = app.get('io');
  if (io) io.emit('categories_updated');
  
  res.json({ success: true });
});

// Products
app.get('/api/products', async (req, res) => {
  const products = await db.prepare('SELECT * FROM products').all();
  res.json(products);
});

app.post('/api/products', async (req, res) => {
  try {
    const { name, description, image_url, price, category_id, old_price, currency } = req.body;
    console.log("Adding product:", { name, description, image_url, price, category_id, currency });
    const result = await db.prepare('INSERT INTO products (name, description, image_url, price, category_id, old_price, currency) VALUES (?, ?, ?, ?, ?, ?, ?)').run(name, description, image_url, price, category_id || null, old_price || null, currency || '$');
    console.log("Product added with ID:", result.lastInsertRowid);
    res.json({ id: result.lastInsertRowid });
  } catch (err: any) {
    console.error("Error adding product:", err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  const { name, description, image_url, price, category_id, old_price, currency } = req.body;
  await db.prepare('UPDATE products SET name = ?, description = ?, image_url = ?, price = ?, category_id = ?, old_price = ?, currency = ? WHERE id = ?').run(name, description, image_url, price, category_id || null, old_price || null, currency || '$', req.params.id);
  res.json({ success: true });
});

app.delete('/api/products/:id', async (req, res) => {
  await db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Admin Reports (Manual Transactions & Promo Codes)
app.get('/api/admin/manual-transactions', async (req, res) => {
  try {
    const transactions = await db.prepare(`
      SELECT r.id, r.user_id, r.amount, r.currency, r.transaction_number, r.created_at, u.name as user_name, u.a_code as user_code
      FROM recharge_requests r
      JOIN users u ON r.user_id = u.id
      WHERE r.transaction_number IN ('إيداع من قبل المسؤول', 'سحب من قبل المسؤول')
      ORDER BY r.created_at DESC
    `).all();
    res.json(transactions);
  } catch (err: any) {
    console.error("Error fetching manual transactions:", err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/promo-codes-with-usage', async (req, res) => {
  try {
    const codes = await db.prepare(`
      SELECT p.*, 
        (SELECT json_agg(json_build_object('id', u.id, 'name', u.name, 'a_code', u.a_code, 'used_at', upc.created_at)) 
         FROM used_promo_codes upc 
         JOIN users u ON upc.user_id = u.id 
         WHERE upc.promo_code_id = p.id) as usages
      FROM promo_codes p
      ORDER BY p.created_at DESC
    `).all();
    
    // Parse the JSON string from PostgreSQL (if it returns string, otherwise it might be already parsed)
    const parsedCodes = codes.map((c: any) => {
      let usages = c.usages || [];
      if (typeof usages === 'string') {
        try {
          usages = JSON.parse(usages);
        } catch (e) {}
      }
      if (usages.length === 1 && usages[0].id === null) {
        usages = [];
      }
      return {
        ...c,
        usages
      };
    });
    
    res.json(parsedCodes);
  } catch (err: any) {
    console.error("Error fetching promo codes:", err);
    res.status(500).json({ error: err.message });
  }
});

// Settings
app.get('/api/settings', async (req, res) => {
  const settings = await db.prepare('SELECT * FROM settings').all();
  const settingsObj = settings.reduce((acc: any, curr: any) => {
    acc[curr.key] = curr.value;
    return acc;
  }, {});
  res.json(settingsObj);
});

app.put('/api/settings', async (req, res) => {
  const settings = req.body;
  const update = await db.prepare('UPDATE settings SET value = $1 WHERE key = $2');
  const insert = await db.prepare('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING');
  
  for (const [key, value] of Object.entries(settings)) {
    await insert.run(key, String(value));
    await update.run(String(value), key);
  }
  
  const io = app.get('io');
  if (io) io.emit('settings_updated');
  
  res.json({ success: true });
});

// Recharge Requests
app.post('/api/recharge', async (req, res) => {
  const { user_id, transaction_number, amount, currency } = req.body;
  const result = await db.prepare('INSERT INTO recharge_requests (user_id, transaction_number, amount, currency) VALUES (?, ?, ?, ?)').run(user_id, transaction_number, amount, currency);
  
  const io = app.get('io');
  if (io) io.emit('recharge_requested');
  
  res.json({ id: result.lastInsertRowid });
});

app.get('/api/recharge', async (req, res) => {
  const { user_id } = req.query;
  let requests;
  if (user_id) {
    requests = await db.prepare('SELECT * FROM recharge_requests WHERE user_id = ? ORDER BY created_at DESC').all(user_id);
  } else {
    requests = await db.prepare(`
      SELECT r.*, u.name as user_name, u.a_code as user_a_code, u.preferred_currency as user_currency
      FROM recharge_requests r 
      JOIN users u ON r.user_id = u.id 
      ORDER BY r.created_at DESC
    `).all();
  }
  res.json(requests);
});

app.put('/api/recharge/:id', async (req, res) => {
  const { status } = req.body; // 'accepted' or 'rejected'
  const id = req.params.id;
  
  const request = await db.prepare('SELECT * FROM recharge_requests WHERE id = ?').get(id) as any;
  if (!request) return res.status(404).json({ error: 'Request not found' });
  if (request.status !== 'pending') return res.status(400).json({ error: 'Request already processed' });

  await db.transaction(async () => {
    await db.prepare('UPDATE recharge_requests SET status = ? WHERE id = ?').run(status, id);
    if (status === 'accepted') {
      const user = await db.prepare('SELECT preferred_currency FROM users WHERE id = ?').get(request.user_id) as any;
      const rates = await getRates();
      const amountInUserCurrency = convertCurrency(request.amount, request.currency, user.preferred_currency, rates);
      
      await db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(amountInUserCurrency, request.user_id);
      
      const io = app.get('io');
      if (io) {
        const updatedUser = await db.prepare('SELECT balance FROM users WHERE id = ?').get(request.user_id) as any;
        io.emit('balance_updated', { userId: request.user_id, newBalance: updatedUser.balance });
      }
    }
  })();
  
  const io = app.get('io');
  if (io) {
    io.emit('recharge_updated', { userId: request.user_id });
  }
  
  res.json({ success: true });
});

// Promo Codes
app.get('/api/promo-codes', async (req, res) => {
  const codes = await db.prepare('SELECT * FROM promo_codes ORDER BY created_at DESC').all();
  res.json(codes);
});

app.post('/api/promo-codes', async (req, res) => {
  const { code, type, value, currency } = req.body;
  try {
    const result = await db.prepare('INSERT INTO promo_codes (code, type, value, currency) VALUES (?, ?, ?, ?)').run(code, type, value, currency || '$');
    
    const io = app.get('io');
    if (io) io.emit('promo_codes_updated');
    
    res.json({ id: result.lastInsertRowid });
  } catch (e: any) {
    if (e.message.includes('UNIQUE') || e.message.includes('duplicate key value')) {
      return res.status(400).json({ error: 'هذا الكود موجود مسبقاً' });
    }
    res.status(500).json({ error: 'حدث خطأ أثناء إضافة الكود' });
  }
});

app.put('/api/promo-codes/:id', async (req, res) => {
  const { code, type, value } = req.body;
  try {
    await db.prepare('UPDATE promo_codes SET code = ?, type = ?, value = ? WHERE id = ?').run(code, type, value, req.params.id);
    const io = req.app.get('io');
    if (io) io.emit('promo_codes_updated');
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/promo-codes/:id', async (req, res) => {
  try {
    await db.transaction(async () => {
      await db.prepare('DELETE FROM used_promo_codes WHERE promo_code_id = ?').run(req.params.id);
      await db.prepare('DELETE FROM promo_codes WHERE id = ?').run(req.params.id);
    })();
    
    const io = app.get('io');
    if (io) io.emit('promo_codes_updated');
    
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'حدث خطأ أثناء الحذف' });
  }
});

app.post('/api/promo-codes/redeem', async (req, res) => {
  const { code, user_id } = req.body;
  
  const promo = await db.prepare('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1').get(code) as any;
  if (!promo) return res.status(404).json({ error: 'كود غير صالح أو منتهي الصلاحية' });
  
  const used = await db.prepare('SELECT * FROM used_promo_codes WHERE user_id = ? AND promo_code_id = ?').get(user_id, promo.id);
  if (used) return res.status(400).json({ error: 'لقد قمت باستخدام هذا الكود مسبقاً' });

  if (promo.type === 'balance') {
    await db.transaction(async () => {
      const user = await db.prepare('SELECT preferred_currency FROM users WHERE id = ?').get(user_id) as any;
      const rates = await getRates();
      const amountInUserCurrency = convertCurrency(promo.value, promo.currency || '$', user.preferred_currency, rates);
      
      await db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(amountInUserCurrency, user_id);
      await db.prepare('INSERT INTO used_promo_codes (user_id, promo_code_id) VALUES (?, ?)').run(user_id, promo.id);
      
      const io = app.get('io');
      if (io) {
        const updatedUser = await db.prepare('SELECT balance FROM users WHERE id = ?').get(user_id) as any;
        io.emit('balance_updated', { userId: parseInt(user_id), newBalance: updatedUser.balance });
      }
    })();
    res.json({ success: true, type: 'balance', amount: promo.value });
  } else if (promo.type === 'discount') {
    // For discount codes, we just record that the user has "activated" it.
    // We might want to ensure they only have one active discount code of this type? 
    // For now, let's just allow activating it.
    await db.prepare('INSERT INTO used_promo_codes (user_id, promo_code_id) VALUES (?, ?)').run(user_id, promo.id);
    res.json({ success: true, type: 'discount', value: promo.value });
  } else {
    res.status(400).json({ error: 'نوع كود غير معروف' });
  }
});

app.get('/api/promo-codes/check', async (req, res) => {
  const { code, type, user_id } = req.query;
  
  if (!code || !type || !user_id) {
    return res.status(400).json({ error: 'بيانات غير مكتملة' });
  }

  const promo = await db.prepare('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1').get(code) as any;
  if (!promo) return res.status(404).json({ error: 'كود غير صالح أو منتهي الصلاحية' });
  
  if (promo.type !== type) {
    return res.status(400).json({ error: 'نوع الكود غير مطابق' });
  }

  const used = await db.prepare('SELECT * FROM used_promo_codes WHERE user_id = ? AND promo_code_id = ?').get(user_id, promo.id);
  if (used) return res.status(400).json({ error: 'لقد قمت باستخدام هذا الكود مسبقاً' });

  res.json({ success: true, value: promo.value || 0 });
});

// Get user's active discount
app.get('/api/users/:id/discount', async (req, res) => {
  const discount = await db.prepare(`
    SELECT pc.value, pc.code
    FROM used_promo_codes upc
    JOIN promo_codes pc ON upc.promo_code_id = pc.id
    WHERE upc.user_id = ? AND pc.type = 'discount' AND pc.is_active = 1
    ORDER BY upc.created_at DESC
    LIMIT 1
  `).get(req.params.id) as any;
  
  res.json(discount || null);
});

// Orders
app.post('/api/orders', async (req, res) => {
  const { user_id, product_id, phone_or_id } = req.body;
  
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(user_id) as any;
  const product = await db.prepare('SELECT * FROM products WHERE id = ?').get(product_id) as any;
  
  if (!user || !product) return res.status(404).json({ error: 'User or Product not found' });
  
  const rates = await getRates();
  let productPriceInUserCurrency = convertCurrency(product.price, product.currency, user.preferred_currency, rates);

  // Check if user has an activated discount code
  const activeDiscount = await db.prepare(`
    SELECT pc.value, pc.currency as pc_currency
    FROM used_promo_codes upc
    JOIN promo_codes pc ON upc.promo_code_id = pc.id
    WHERE upc.user_id = ? AND pc.type = 'discount' AND pc.is_active = 1
    ORDER BY upc.created_at DESC
    LIMIT 1
  `).get(user_id) as any;

  if (activeDiscount) {
    const discountInUserCurrency = convertCurrency(activeDiscount.value, activeDiscount.pc_currency || '$', user.preferred_currency, rates);
    productPriceInUserCurrency = Math.max(0, productPriceInUserCurrency - discountInUserCurrency);
  }

  if (user.balance < productPriceInUserCurrency) {
    return res.status(400).json({ error: 'ليس لديك رصيد كافٍ' });
  }

  await db.transaction(async () => {
    // Deduct balance
    await db.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(productPriceInUserCurrency, user_id);
    // Create order
    await db.prepare('INSERT INTO orders (user_id, product_id, phone_or_id, paid_price) VALUES (?, ?, ?, ?)').run(user_id, product_id, phone_or_id, productPriceInUserCurrency);
  })();
  
  const io = app.get('io');
  if (io) {
    const updatedUser = await db.prepare('SELECT balance FROM users WHERE id = ?').get(user_id) as any;
    io.emit('balance_updated', { userId: user_id, newBalance: updatedUser.balance });
    io.emit('order_created');
  }
  
  res.json({ success: true });
});

app.get('/api/orders', async (req, res) => {
  const { user_id } = req.query;
  let orders;
  if (user_id) {
    orders = await db.prepare(`
      SELECT o.*, p.name as product_name, p.image_url as product_image, p.price as product_price
      FROM orders o
      JOIN products p ON o.product_id = p.id
      WHERE o.user_id = ?
      ORDER BY o.created_at DESC
    `).all(user_id);
  } else {
    orders = await db.prepare(`
      SELECT o.*, u.name as user_name, u.a_code as user_a_code, p.name as product_name, p.image_url as product_image, p.price as product_price
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN products p ON o.product_id = p.id
      ORDER BY o.created_at DESC
    `).all();
  }
  res.json(orders);
});

app.put('/api/orders/:id', async (req, res) => {
  const { status } = req.body; // 'accepted' or 'rejected'
  const id = req.params.id;
  
  const order = await db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.status !== 'pending') return res.status(400).json({ error: 'Order already processed' });

  await db.transaction(async () => {
    await db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
    if (status === 'rejected') {
      // Refund user the actual paid price
      await db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(order.paid_price || 0, order.user_id);
    }
  })();
  
  const io = app.get('io');
  if (io) {
    io.emit('order_updated', { userId: order.user_id });
    if (status === 'rejected') {
      const updatedUser = await db.prepare('SELECT balance FROM users WHERE id = ?').get(order.user_id) as any;
      io.emit('balance_updated', { userId: order.user_id, newBalance: updatedUser.balance });
    }
  }
  
  res.json({ success: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  console.log(`Starting server in ${isProd ? 'production' : 'development'} mode...`);
  
  const server = http.createServer(app);
  const io = new Server(server);
  app.set('io', io);

  const onlineUsers = new Map<string, string>(); // socketId -> userId

  io.on('connection', (socket) => {
    socket.on('user_connected', (userId) => {
      onlineUsers.set(socket.id, userId.toString());
      io.emit('user_status_changed', { userId: parseInt(userId), status: 'online' });
    });

    socket.on('disconnect', () => {
      const userId = onlineUsers.get(socket.id);
      if (userId) {
        onlineUsers.delete(socket.id);
        const isStillOnline = Array.from(onlineUsers.values()).includes(userId);
        if (!isStillOnline) {
          io.emit('user_status_changed', { userId: parseInt(userId), status: 'offline' });
        }
      }
    });
  });

  app.get('/api/admin/online-users', (req, res) => {
    const uniqueUsers = Array.from(new Set(onlineUsers.values())).map(id => parseInt(id));
    res.json(uniqueUsers);
  });

  // Catch-all for API routes to prevent Vite from serving index.html
  app.use('/api/*', (req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(3000, '0.0.0.0', () => {
    console.log('Server running on port 3000');
  });
}

startServer();
