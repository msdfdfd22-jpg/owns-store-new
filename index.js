
require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const express = require('express');
const helmet = require('helmet');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');

const db = require('./db');

const app = express();

app.set('trust proxy', 1);

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
const FRONTEND_URL = process.env.FRONTEND_URL;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'ownsadmin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL || '';

const UPLOAD_DIR = path.resolve(
  process.env.UPLOAD_DIR || './private-uploads'
);

const MAX_RECEIPT_MB = Number(process.env.MAX_RECEIPT_MB || 6);

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters.');
}

if (!FRONTEND_URL) {
  throw new Error('FRONTEND_URL is required.');
}

if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
}

if (!/^[A-Za-z0-9_]{3,24}$/.test(ADMIN_USERNAME)) {
  throw new Error('ADMIN_USERNAME must be 3-24 letters, numbers or underscores.');
}

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && origin === FRONTEND_URL) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }

  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type'
  );

  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, OPTIONS'
  );

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

app.use(express.json({ limit: '100kb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' }
});

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});

const updateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});

const plans = {
  '1 day': { duration_days: 1, price: 24 },
  '3 days': { duration_days: 3, price: 42 }
};

function createToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username
    },
    JWT_SECRET,
    {
      expiresIn: '7d',
      issuer: 'owns-store'
    }
  );
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role
  };
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : '';

  if (!token) {
    return res.status(401).json({ error: 'Please log in.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET, {
      issuer: 'owns-store'
    });

    const user = db.prepare(
      'SELECT id, username, role FROM users WHERE id = ?'
    ).get(payload.sub);

    if (!user) {
      return res.status(401).json({ error: 'Account not found.' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }
}

function admin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }

  next();
}

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

// Create or update the administrator account.
async function bootstrapAdmin() {
  const username = ADMIN_USERNAME.trim();
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  const existing = db.prepare(
    'SELECT id FROM users WHERE username = ?'
  ).get(username);

  if (existing) {
    db.prepare(`
      UPDATE users
      SET password_hash = ?, role = 'admin'
      WHERE id = ?
    `).run(passwordHash, existing.id);

    console.log('OWNS admin account updated.');
  } else {
    db.prepare(`
      INSERT INTO users (id, username, password_hash, role, created_at)
      VALUES (?, ?, ?, 'admin', ?)
    `).run(
      crypto.randomUUID(),
      username,
      passwordHash,
      new Date().toISOString()
    );

    console.log('OWNS admin account created.');
  }
}

const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_RECEIPT_MB * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP and PDF receipts are allowed.'));
    }

    cb(null, true);
  }
});

function validHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

// Health check
app.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'OWNS API',
    accounts: true
  });
});

// =====================================================
// PRODUCT STATUS AND UPDATES
// =====================================================

function getProductSettings() {
  return db.prepare(`
    SELECT product_name, status, updated_at
    FROM product_settings
    WHERE id = 1
  `).get();
}

function getProductUpdates(limit = 20) {
  return db.prepare(`
    SELECT id, title, description, created_at
    FROM product_updates
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit);
}

// Public product information
app.get('/api/product', (req, res) => {
  const product = getProductSettings();

  if (!product) {
    return res.status(500).json({
      error: 'Product settings are unavailable.'
    });
  }

  res.json({
    product: {
      name: product.product_name,
      status: product.status,
      updated_at: product.updated_at
    },
    updates: getProductUpdates(20)
  });
});

// Admin product settings and update history
app.get('/api/admin/product-settings', auth, admin, (req, res) => {
  const product = getProductSettings();

  if (!product) {
    return res.status(500).json({
      error: 'Product settings are unavailable.'
    });
  }

  const updates = db.prepare(`
    SELECT id, title, description, created_at, discord_sent
    FROM product_updates
    ORDER BY created_at DESC
    LIMIT 50
  `).all();

  res.json({
    status: product.status,
    product_name: product.product_name,
    updated_at: product.updated_at,
    updates
  });
});

// Change product status
app.post('/api/admin/product-status', auth, admin, (req, res) => {
  const status = String(req.body.status || '').trim().toLowerCase();

  const allowedStatuses = new Set([
    'online',
    'unstable',
    'offline'
  ]);

  if (!allowedStatuses.has(status)) {
    return res.status(400).json({
      error: 'Invalid product status.'
    });
  }

  const updatedAt = new Date().toISOString();

  db.prepare(`
    UPDATE product_settings
    SET status = ?, updated_at = ?
    WHERE id = 1
  `).run(status, updatedAt);

  res.json({
    ok: true,
    status,
    updated_at: updatedAt
  });
});

// Publish a product update
app.post(
  '/api/admin/updates',
  auth,
  admin,
  updateLimiter,
  asyncRoute(async (req, res) => {
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();

    if (!title || title.length > 100) {
      return res.status(400).json({
        error: 'Title must be between 1 and 100 characters.'
      });
    }

    if (!description || description.length > 2000) {
      return res.status(400).json({
        error: 'Description must be between 1 and 2000 characters.'
      });
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    // Save the update first so it remains available on the website
    // even if Discord is unavailable.
    db.prepare(`
      INSERT INTO product_updates (
        id,
        title,
        description,
        created_at,
        discord_sent
      )
      VALUES (?, ?, ?, ?, 0)
    `).run(
      id,
      title,
      description,
      createdAt
    );

    let discordSent = false;

    if (DISCORD_WEBHOOK_URL) {
      try {
        const webhookUrl = new URL(DISCORD_WEBHOOK_URL);

        const validWebhookHost = [
          'discord.com',
          'discordapp.com'
        ].includes(webhookUrl.hostname);

        const validWebhookPath =
          /^\/api\/webhooks\/\d+\/[^/]+\/?$/.test(webhookUrl.pathname);

        if (!validWebhookHost || !validWebhookPath) {
          throw new Error('Invalid Discord webhook configuration.');
        }

        const product = getProductSettings();

        const response = await fetch(
          `${webhookUrl.origin}${webhookUrl.pathname}?wait=true`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              // Mention is separate from the embed.
              content: '@everyone',

              allowed_mentions: {
                parse: ['everyone']
              },

              embeds: [
                {
                  title,
                  description,
                  color: 0x9c6cff,
                  author: {
                    name: product?.product_name || 'Rob Run'
                  },
                  footer: {
                    text: 'OWNS · Official Update'
                  },
                  timestamp: createdAt
                }
              ]
            }),
            signal: AbortSignal.timeout(15000)
          }
        );

        if (!response.ok) {
          throw new Error(`Discord returned status ${response.status}.`);
        }

        discordSent = true;

        db.prepare(`
          UPDATE product_updates
          SET discord_sent = 1
          WHERE id = ?
        `).run(id);

      } catch (error) {
        // Keep the update saved even when Discord publishing fails.
        console.error('Discord update publishing failed:', error.message);
      }
    } else {
      console.warn('DISCORD_WEBHOOK_URL is not configured.');
    }

    res.status(201).json({
      ok: true,
      discord_sent: discordSent,
      message: discordSent
        ? 'Update published successfully.'
        : 'Update saved on the website, but Discord publishing failed.',
      update: {
        id,
        title,
        description,
        created_at: createdAt,
        discord_sent: discordSent ? 1 : 0
      }
    });
  })
);

// =====================================================
// AUTHENTICATION
// =====================================================

// Register
app.post('/api/auth/register', authLimiter, asyncRoute(async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    return res.status(400).json({
      error: 'Username must be 3-24 characters using letters, numbers or underscores.'
    });
  }

  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({
      error: 'Password must be at least 8 characters and no more than 72 bytes.'
    });
  }

  if (username.toLowerCase() === ADMIN_USERNAME.toLowerCase()) {
    return res.status(409).json({
      error: 'This username is reserved.'
    });
  }

  const existing = db.prepare(
    'SELECT id FROM users WHERE username = ?'
  ).get(username);

  if (existing) {
    return res.status(409).json({
      error: 'Username is already taken.'
    });
  }

  const id = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    db.prepare(`
      INSERT INTO users (id, username, password_hash, role, created_at)
      VALUES (?, ?, ?, 'customer', ?)
    `).run(
      id,
      username,
      passwordHash,
      new Date().toISOString()
    );
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({
        error: 'Username is already taken.'
      });
    }

    throw error;
  }

  const user = db.prepare(
    'SELECT id, username, role FROM users WHERE id = ?'
  ).get(id);

  res.status(201).json({
    ok: true,
    token: createToken(user),
    user: publicUser(user)
  });
}));

// Login
app.post('/api/auth/login', authLimiter, asyncRoute(async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  const user = db.prepare(
    'SELECT * FROM users WHERE username = ?'
  ).get(username);

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({
      error: 'Incorrect username or password.'
    });
  }

  res.json({
    ok: true,
    token: createToken(user),
    user: publicUser(user)
  });
}));

// Current account
app.get('/api/me', auth, (req, res) => {
  res.json({
    user: publicUser(req.user)
  });
});

// Customer orders
app.get('/api/me/orders', auth, (req, res) => {
  const orders = db.prepare(`
    SELECT
      id, full_name, plan_name, duration_days, quantity,
      amount, status, created_at, expires_at,
      license_key, download_url, youtube_url
    FROM orders
    WHERE user_id = ?
    ORDER BY created_at DESC
  `).all(req.user.id);

  res.json({ orders });
});

// Create order
app.post(
  '/api/orders',
  auth,
  orderLimiter,
  upload.single('receipt'),
  (req, res, next) => {
    try {
      const fullName = String(req.body.full_name || '').trim();
      const planName = String(req.body.plan_name || '').trim();
      const quantity = Number(req.body.quantity);
      const plan = plans[planName];

      if (!fullName || fullName.length > 100) {
        return res.status(400).json({
          error: 'Please enter a valid full name.'
        });
      }

      if (!plan) {
        return res.status(400).json({
          error: 'Invalid purchase plan.'
        });
      }

      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        return res.status(400).json({
          error: 'Quantity must be between 1 and 99.'
        });
      }

      if (!req.file) {
        return res.status(400).json({
          error: 'Please upload your payment receipt.'
        });
      }

      const id = crypto.randomUUID();
      const amount = plan.price * quantity;

      db.prepare(`
        INSERT INTO orders (
          id,
          user_id,
          discord_id,
          discord_username,
          full_name,
          plan_name,
          duration_days,
          quantity,
          amount,
          receipt_path,
          status,
          created_at
        )
        VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
      `).run(
        id,
        req.user.id,
        req.user.username,
        fullName,
        planName,
        plan.duration_days,
        quantity,
        amount,
        req.file.path,
        new Date().toISOString()
      );

      res.status(201).json({
        ok: true,
        order: {
          id,
          status: 'pending',
          amount
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

// =====================================================
// ADMIN ORDERS
// =====================================================

// Admin order list
app.get('/api/admin/orders', auth, admin, (req, res) => {
  const orders = db.prepare(`
    SELECT
      o.id,
      o.user_id,
      o.discord_id,
      o.discord_username,
      u.username AS account_username,
      o.full_name,
      o.plan_name,
      o.duration_days,
      o.quantity,
      o.amount,
      o.status,
      o.created_at,
      o.expires_at,
      '/api/admin/orders/' || o.id || '/receipt' AS receipt_url
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    ORDER BY o.created_at DESC
  `).all();

  res.json({ orders });
});

// View receipt (admin only)
app.get('/api/admin/orders/:id/receipt', auth, admin, (req, res) => {
  const order = db.prepare(
    'SELECT receipt_path FROM orders WHERE id = ?'
  ).get(req.params.id);

  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const receiptPath = path.resolve(order.receipt_path);

  if (
    !receiptPath.startsWith(UPLOAD_DIR + path.sep) ||
    !fs.existsSync(receiptPath)
  ) {
    return res.status(404).json({ error: 'Receipt file not found.' });
  }

  res.sendFile(receiptPath);
});

// Approve order
app.post('/api/admin/orders/:id/approve', auth, admin, (req, res) => {
  const licenseKey = String(req.body.license_key || '').trim();
  const downloadUrl = String(req.body.download_url || '').trim();
  const youtubeUrl = String(req.body.youtube_url || '').trim();

  if (!licenseKey || licenseKey.length > 500) {
    return res.status(400).json({
      error: 'A valid license key is required.'
    });
  }

  if (!validHttpUrl(downloadUrl)) {
    return res.status(400).json({
      error: 'A valid download URL is required.'
    });
  }

  if (youtubeUrl && !validHttpUrl(youtubeUrl)) {
    return res.status(400).json({
      error: 'The YouTube URL is invalid.'
    });
  }

  const order = db.prepare(
    'SELECT id, status, duration_days FROM orders WHERE id = ?'
  ).get(req.params.id);

  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  if (order.status !== 'pending') {
    return res.status(409).json({
      error: 'This order has already been processed.'
    });
  }

  const expiresAt = new Date(
    Date.now() + order.duration_days * 24 * 60 * 60 * 1000
  ).toISOString();

  const result = db.prepare(`
    UPDATE orders
    SET
      status = 'approved',
      license_key = ?,
      download_url = ?,
      youtube_url = ?,
      expires_at = ?
    WHERE id = ? AND status = 'pending'
  `).run(
    licenseKey,
    downloadUrl,
    youtubeUrl || null,
    expiresAt,
    order.id
  );

  if (!result.changes) {
    return res.status(409).json({
      error: 'This order has already been processed.'
    });
  }

  res.json({
    ok: true,
    status: 'approved'
  });
});

// Reject order
app.post('/api/admin/orders/:id/reject', auth, admin, (req, res) => {
  const result = db.prepare(`
    UPDATE orders
    SET status = 'rejected'
    WHERE id = ? AND status = 'pending'
  `).run(req.params.id);

  if (!result.changes) {
    return res.status(404).json({
      error: 'Pending order not found.'
    });
  }

  res.json({
    ok: true,
    status: 'rejected'
  });
});

// =====================================================
// ERROR HANDLER
// =====================================================

app.use((error, req, res, next) => {
  console.error('OWNS API error:', error);

  if (req.file && error) {
    // Uploaded files are private and are never served publicly.
  }

  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? `Receipt must be smaller than ${MAX_RECEIPT_MB} MB.`
        : 'Receipt upload failed.'
    });
  }

  if (error.message && error.message.includes('Only JPG')) {
    return res.status(400).json({ error: error.message });
  }

  res.status(500).json({
    error: 'An internal server error occurred.'
  });
});

// Start
bootstrapAdmin()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`OWNS API running on port ${PORT}`);
    });
  })
  .catch(error => {
    console.error('Failed to initialize OWNS:', error);
    process.exit(1);
  });
