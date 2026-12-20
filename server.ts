import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  isAdminConfigured,
  requireApprovedOfficial,
  requireAuth,
  requireRole,
  sanitizeUser,
  signToken,
  verifyOptionalToken,
  writeAuditLog,
} from './server/auth.ts';
import {
  UPLOADS_DIR,
  getDb,
  getLatestPricesForCrop,
  initDatabase,
  refreshDataSourceCounts,
  saveDatabase,
} from './server/db.ts';
import { generatePriceForecast } from './server/ml/forecast.ts';
import {
  LOCATION_PRESETS,
  calculateDistanceKm,
  resolveLocationCoordinates,
} from './server/services/geo.ts';
import { calculateMarketProfits } from './server/services/profit.ts';
import {
  AuctionRecord,
  Crop,
  CropArrival,
  MarketPrice,
  MarketYard,
  NotificationItem,
  OfficialApplication,
  TraderQuote,
  User,
} from './server/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Multer setup for authorization document uploads (strictly validated)
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
const ALLOWED_DOC_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);

const docUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      cb(null, UPLOADS_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_DOC_EXTS.has(ext) ? ext : '.bin';
      cb(null, `authdoc_${Date.now()}_${crypto.randomUUID().slice(0, 8)}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_DOC_MIMES.has(file.mimetype) || !ALLOWED_DOC_EXTS.has(ext)) {
      cb(new Error('Only PDF, JPG, or PNG authorization documents up to 5MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.csv' && !file.mimetype.includes('csv') && file.mimetype !== 'text/plain') {
      cb(new Error('Only CSV files up to 2MB are supported.'));
      return;
    }
    cb(null, true);
  },
});

function createNotification(item: Omit<NotificationItem, 'id' | 'createdAt' | 'readBy'>): void {
  const db = getDb();
  db.notifications.unshift({
    ...item,
    id: `notif_${crypto.randomUUID().slice(0, 10)}`,
    readBy: [],
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 200) db.notifications = db.notifications.slice(0, 200);
  saveDatabase(db);
}

// Validation Schemas
const farmerRegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  mobile: z.string().trim().min(10).max(15),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
  state: z.enum(['Andhra Pradesh', 'Telangana']),
  district: z.string().trim().min(2).max(80),
  village: z.string().trim().min(2).max(80),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  selectedCrops: z.array(z.string()).max(8).optional(),
  preferredLanguage: z.enum(['en', 'te']).optional(),
});

const traderRegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  mobile: z.string().trim().min(10).max(15),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
  businessName: z.string().trim().min(2).max(120),
  licenseNumber: z.string().trim().min(3).max(60),
  state: z.enum(['Andhra Pradesh', 'Telangana']),
  district: z.string().trim().min(2).max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

const bootstrapAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(100).default('Platform Administrator'),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
});

const priceEntrySchema = z.object({
  marketYardId: z.string().optional(),
  cropId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minPrice: z.number().finite().positive().max(250000),
  maxPrice: z.number().finite().positive().max(250000),
  modalPrice: z.number().finite().positive().max(250000),
  arrivalQtyQtl: z.number().finite().min(0).max(500000),
  demandLevel: z.enum(['high', 'moderate', 'low']),
  supplyLevel: z.enum(['tight', 'balanced', 'surplus']),
  auditNote: z.string().max(300).optional(),
});

const arrivalSchema = z.object({
  cropId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quantityQtl: z.number().finite().positive().max(500000),
  lotsCount: z.number().int().min(1).max(50000),
});

const auctionSchema = z.object({
  cropId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  auctionPrice: z.number().finite().positive().max(250000),
  quantitySoldQtl: z.number().finite().positive().max(500000),
  lotsSold: z.number().int().min(1).max(50000),
  grade: z.enum(['A', 'B', 'C']),
});

const traderQuoteSchema = z.object({
  marketYardId: z.string().min(1),
  cropId: z.string().min(1),
  quoteType: z.enum(['buying', 'selling']),
  pricePerQtl: z.number().finite().positive().max(250000),
  quantityQtl: z.number().finite().positive().max(100000),
  grade: z.enum(['A', 'B', 'C']),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(300).optional(),
});

async function startServer() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self)');
    next();
  });

  // Strict CORS (same-origin + configured APP_URL only)
  const allowedOrigins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (process.env.APP_URL) allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) {
          cb(null, true);
          return;
        }
        const normalized = origin.replace(/\/$/, '');
        if (
          allowedOrigins.has(normalized) ||
          /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(normalized)
        ) {
          cb(null, true);
          return;
        }
        cb(null, false);
      },
      credentials: false,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  // Rate limiting
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes.' },
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' },
  });
  app.use('/api', apiLimiter);

  // ─────────────────────────────────────────────
  // AUTH & SETUP ROUTES
  // ─────────────────────────────────────────────

  app.get('/api/auth/setup-status', (_req, res) => {
    res.json({
      adminClaimed: isAdminConfigured(),
      envAdminConfigured: Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD),
    });
  });

  // First-run one-time admin bootstrap (locked permanently once claimed)
  app.post('/api/auth/bootstrap-admin', authLimiter, async (req, res) => {
    if (isAdminConfigured()) {
      res.status(403).json({
        error: 'An administrator account is already configured. Public admin creation is disabled.',
      });
      return;
    }

    const parsed = bootstrapAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin details.' });
      return;
    }

    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const adminUser: User = {
      id: `usr_admin_${crypto.randomUUID().slice(0, 8)}`,
      fullName: parsed.data.fullName,
      mobile: '',
      email,
      passwordHash,
      role: 'admin',
      approvalStatus: 'approved',
      preferredLanguage: 'en',
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(adminUser);
    db.meta.adminClaimed = true;
    saveDatabase(db);

    writeAuditLog({
      actorUserId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      resourceType: 'User',
      resourceId: adminUser.id,
      details: 'First-run administrator account claimed and bootstrap endpoint locked.',
      severity: 'critical',
    });

    res.status(201).json({
      token: signToken(adminUser),
      user: sanitizeUser(adminUser),
    });
  });

  app.post('/api/auth/register/farmer', authLimiter, async (req, res) => {
    const parsed = farmerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
      return;
    }

    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const coords = resolveLocationCoordinates(
      parsed.data.state,
      parsed.data.district,
      parsed.data.village,
      { lat: parsed.data.lat, lng: parsed.data.lng }
    );

    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const farmer: User = {
      id: `usr_farm_${crypto.randomUUID().slice(0, 8)}`,
      fullName: parsed.data.fullName,
      mobile: parsed.data.mobile,
      email,
      passwordHash,
      role: 'farmer',
      approvalStatus: 'approved',
      state: parsed.data.state,
      district: parsed.data.district,
      village: parsed.data.village,
      location: coords,
      selectedCrops:
        parsed.data.selectedCrops && parsed.data.selectedCrops.length > 0
          ? parsed.data.selectedCrops.filter((cid) => db.crops.some((c) => c.id === cid))
          : ['crop-chilli', 'crop-paddy'],
      favoriteMarkets: [],
      preferredLanguage: parsed.data.preferredLanguage || 'en',
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(farmer);
    saveDatabase(db);

    writeAuditLog({
      actorUserId: farmer.id,
      actorName: farmer.fullName,
      actorRole: 'farmer',
      action: 'FARMER_REGISTERED',
      resourceType: 'User',
      resourceId: farmer.id,
      details: `Farmer registered in ${farmer.village}, ${farmer.district} (${farmer.state}).`,
      severity: 'info',
    });

    res.status(201).json({ token: signToken(farmer), user: sanitizeUser(farmer) });
  });

  app.post('/api/auth/register/trader', authLimiter, async (req, res) => {
    const parsed = traderRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trader details.' });
      return;
    }

    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const trader: User = {
      id: `usr_trad_${crypto.randomUUID().slice(0, 8)}`,
      fullName: parsed.data.fullName,
      mobile: parsed.data.mobile,
      email,
      passwordHash,
      role: 'trader',
      approvalStatus: 'approved',
      businessName: parsed.data.businessName,
      licenseNumber: parsed.data.licenseNumber,
      state: parsed.data.state,
      district: parsed.data.district,
      preferredLanguage: 'en',
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(trader);
    saveDatabase(db);

    writeAuditLog({
      actorUserId: trader.id,
      actorName: trader.fullName,
      actorRole: 'trader',
      action: 'TRADER_REGISTERED',
      resourceType: 'User',
      resourceId: trader.id,
      details: `Trader ${trader.businessName} registered in ${trader.district}.`,
      severity: 'info',
    });

    res.status(201).json({ token: signToken(trader), user: sanitizeUser(trader) });
  });

  app.post(
    '/api/auth/register/official',
    authLimiter,
    docUpload.single('authorizationDocument'),
    async (req: Request, res: Response) => {
      const { fullName, mobile, email, password, marketYardId, designation, employeeId } = req.body;
      if (!fullName || !mobile || !email || !password || !marketYardId || !designation || !employeeId) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'All official registration fields are required.' });
        return;
      }
      if (String(password).length < 8) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Authorization document (PDF, JPG, or PNG) is required.' });
        return;
      }

      const db = getDb();
      const normalizedEmail = String(email).trim().toLowerCase();
      if (db.users.some((u) => u.email === normalizedEmail)) {
        fs.unlinkSync(req.file.path);
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const yard = db.marketYards.find((m) => m.id === String(marketYardId));
      if (!yard) {
        fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Selected market yard does not exist.' });
        return;
      }

      const now = new Date().toISOString();
      const passwordHash = await bcrypt.hash(String(password), 10);
      const userId = `usr_off_${crypto.randomUUID().slice(0, 8)}`;

      const official: User = {
        id: userId,
        fullName: String(fullName).trim(),
        mobile: String(mobile).trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'official',
        approvalStatus: 'pending', // ALWAYS pending until Admin verifies
        assignedMarketYardId: yard.id,
        state: yard.state,
        district: yard.district,
        designation: String(designation).trim(),
        employeeId: String(employeeId).trim(),
        preferredLanguage: 'en',
        createdAt: now,
        updatedAt: now,
      };

      const application: OfficialApplication = {
        id: `app_${crypto.randomUUID().slice(0, 8)}`,
        userId,
        fullName: official.fullName,
        email: official.email,
        mobile: official.mobile,
        marketYardId: yard.id,
        marketYardName: yard.name,
        designation: official.designation || '',
        employeeId: official.employeeId || '',
        documentOriginalName: req.file.originalname,
        documentMimeType: req.file.mimetype,
        documentSizeBytes: req.file.size,
        documentStoredPath: path.basename(req.file.path),
        status: 'pending',
        createdAt: now,
      };

      db.users.push(official);
      db.officialApplications.unshift(application);
      saveDatabase(db);

      createNotification({
        targetRole: 'admin',
        category: 'approval',
        title: `New official application: ${official.fullName}`,
        message: `${official.designation} requesting access to ${yard.name} (ID: ${official.employeeId}).`,
        relatedMarketId: yard.id,
      });

      writeAuditLog({
        actorUserId: official.id,
        actorName: official.fullName,
        actorRole: 'official',
        action: 'OFFICIAL_APPLICATION_SUBMITTED',
        resourceType: 'OfficialApplication',
        resourceId: application.id,
        marketYardId: yard.id,
        details: `Submitted verification request for ${yard.name}.`,
        severity: 'info',
      });

      res.status(201).json({
        token: signToken(official),
        user: sanitizeUser(official),
        applicationId: application.id,
        message: 'Application submitted. An administrator must verify your document before official entry tools unlock.',
      });
    }
  );

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.email === parsed.data.email.toLowerCase());
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const matches = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!matches) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.approvalStatus === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended. Contact administrator.' });
      return;
    }

    res.json({
      token: signToken(user),
      user: sanitizeUser(user),
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: sanitizeUser(req.user!) });
  });

  app.patch('/api/auth/profile', requireAuth, (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    // Explicitly whitelist editable profile fields (NEVER role, approvalStatus, assignedMarketYardId)
    const {
      fullName,
      mobile,
      state,
      district,
      village,
      lat,
      lng,
      selectedCrops,
      favoriteMarkets,
      preferredLanguage,
    } = req.body;

    if (typeof fullName === 'string' && fullName.trim().length >= 2) user.fullName = fullName.trim().slice(0, 100);
    if (typeof mobile === 'string' && mobile.trim().length >= 10) user.mobile = mobile.trim().slice(0, 15);
    if (state === 'Andhra Pradesh' || state === 'Telangana') user.state = state;
    if (typeof district === 'string' && district.trim().length >= 2) user.district = district.trim().slice(0, 80);
    if (typeof village === 'string' && village.trim().length >= 2) user.village = village.trim().slice(0, 80);
    if (preferredLanguage === 'en' || preferredLanguage === 'te') user.preferredLanguage = preferredLanguage;

    if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
      user.location = { lat, lng };
    } else if (state || district || village) {
      user.location = resolveLocationCoordinates(user.state, user.district, user.village);
    }

    if (Array.isArray(selectedCrops)) {
      user.selectedCrops = selectedCrops.filter(
        (id) => typeof id === 'string' && db.crops.some((c) => c.id === id)
      );
    }
    if (Array.isArray(favoriteMarkets)) {
      user.favoriteMarkets = favoriteMarkets.filter(
        (id) => typeof id === 'string' && db.marketYards.some((m) => m.id === id)
      );
    }

    user.updatedAt = new Date().toISOString();
    saveDatabase(db);
    res.json({ user: sanitizeUser(user) });
  });

  // ─────────────────────────────────────────────
  // PUBLIC / FARMER MARKET INTELLIGENCE ROUTES
  // ─────────────────────────────────────────────

  app.get('/api/meta/locations', (_req, res) => {
    res.json({ locations: LOCATION_PRESETS });
  });

  app.get('/api/crops', (_req, res) => {
    res.json({ crops: getDb().crops });
  });

  app.get('/api/markets', (req, res) => {
    const db = getDb();
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const district = typeof req.query.district === 'string' ? req.query.district : '';
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
    const maxDistanceKm = req.query.maxDistanceKm !== undefined ? Number(req.query.maxDistanceKm) : 9999;

    const origin =
      lat !== undefined && lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lng }
        : undefined;

    let markets = db.marketYards
      .filter((m) => m.active)
      .filter((m) => (!state || state === 'all' ? true : m.state === state))
      .filter((m) =>
        !district || district === 'all'
          ? true
          : m.district.toLowerCase().includes(district.toLowerCase())
      )
      .map((m) => ({
        ...m,
        distanceKm: origin ? calculateDistanceKm(origin, m.location) : undefined,
      }));

    if (origin && Number.isFinite(maxDistanceKm)) {
      markets = markets.filter((m) => (m.distanceKm ?? 0) <= maxDistanceKm);
      markets.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }

    res.json({ markets });
  });

  app.get('/api/markets/:id/analytics', (req, res) => {
    const db = getDb();
    const yard = db.marketYards.find((m) => m.id === req.params.id);
    if (!yard) {
      res.status(404).json({ error: 'Market yard not found.' });
      return;
    }
    const cropId = typeof req.query.cropId === 'string' ? req.query.cropId : yard.primaryCrops[0];

    const history = db.marketPrices
      .filter(
        (p) =>
          p.marketYardId === yard.id &&
          p.cropId === cropId &&
          p.verificationStatus !== 'rejected'
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    const arrivals = db.cropArrivals
      .filter((a) => a.marketYardId === yard.id && a.cropId === cropId)
      .sort((a, b) => a.date.localeCompare(b.date));

    const auctions = db.auctionRecords
      .filter((a) => a.marketYardId === yard.id && a.cropId === cropId)
      .sort((a, b) => a.date.localeCompare(b.date));

    const quotes = db.traderQuotes.filter(
      (q) => q.marketYardId === yard.id && q.cropId === cropId && q.status === 'active'
    );

    res.json({ marketYard: yard, cropId, history, arrivals, auctions, traderQuotes: quotes });
  });

  app.get('/api/prices', (req, res) => {
    const db = getDb();
    const cropId = typeof req.query.cropId === 'string' ? req.query.cropId : '';
    const marketYardId = typeof req.query.marketYardId === 'string' ? req.query.marketYardId : '';
    const sourceType = typeof req.query.sourceType === 'string' ? req.query.sourceType : '';
    const includeFlagged = req.query.includeFlagged === 'true';
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 60)));

    const items = db.marketPrices
      .filter((p) => (cropId ? p.cropId === cropId : true))
      .filter((p) => (marketYardId ? p.marketYardId === marketYardId : true))
      .filter((p) => (sourceType ? p.sourceType === sourceType : true))
      .filter((p) => (includeFlagged ? true : p.verificationStatus !== 'rejected'))
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit);

    res.json({ prices: items });
  });

  app.post('/api/profit/compare', (req, res) => {
    const db = getDb();
    const {
      cropId,
      quantityQtl,
      qualityGrade = 'B',
      lat,
      lng,
      state,
      district,
      village,
      transportRatePerKmQtl,
      otherExpensePerQtl,
      maxDistanceKm,
    } = req.body;

    const crop = db.crops.find((c) => c.id === cropId);
    if (!crop) {
      res.status(400).json({ error: 'Please select a valid crop.' });
      return;
    }

    const qty = Number(quantityQtl);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) {
      res.status(400).json({ error: 'Please enter a valid crop quantity in quintals.' });
      return;
    }

    const farmerLocation = resolveLocationCoordinates(state, district, village, {
      lat: lat !== undefined ? Number(lat) : undefined,
      lng: lng !== undefined ? Number(lng) : undefined,
    });

    const latestPricesByMarket = getLatestPricesForCrop(db, crop.id);
    const comparisons = calculateMarketProfits({
      farmerLocation,
      crop,
      quantityQtl: qty,
      qualityGrade: qualityGrade === 'A' || qualityGrade === 'C' ? qualityGrade : 'B',
      transportRatePerKmQtl:
        transportRatePerKmQtl !== undefined ? Number(transportRatePerKmQtl) : undefined,
      otherExpensePerQtl: otherExpensePerQtl !== undefined ? Number(otherExpensePerQtl) : 12,
      maxDistanceKm: maxDistanceKm !== undefined ? Number(maxDistanceKm) : 500,
      markets: db.marketYards,
      latestPricesByMarket,
    });

    res.json({
      crop,
      farmerLocation,
      quantityQtl: qty,
      qualityGrade,
      bestMarket: comparisons[0] ?? null,
      comparisons,
      disclaimer:
        'Estimated profit model using sample/verified prices, Haversine road-distance factor (1.22x), and configured yard fees. Verify actual freight rates before dispatch.',
    });
  });

  app.get('/api/predictions/:marketYardId/:cropId', async (req, res) => {
    const db = getDb();
    const { marketYardId, cropId } = req.params;
    const yard = db.marketYards.find((m) => m.id === marketYardId);
    const crop = db.crops.find((c) => c.id === cropId);
    if (!yard || !crop) {
      res.status(404).json({ error: 'Market yard or crop not found.' });
      return;
    }

    const history = db.marketPrices
      .filter((p) => p.marketYardId === yard.id && p.cropId === crop.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    const prediction = generatePriceForecast(yard.id, crop, history, 1.0);
    res.json({
      prediction,
      history: history.slice(-21),
      marketYard: yard,
      crop,
    });
  });

  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.lat ?? 16.2428);
    const lng = Number(req.query.lng ?? 80.64);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.status(400).json({ error: 'Invalid coordinates.' });
      return;
    }

    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', lat.toFixed(4));
      url.searchParams.set('longitude', lng.toFixed(4));
      url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code');
      url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,precipitation_probability_max');
      url.searchParams.set('forecast_days', '3');
      url.searchParams.set('timezone', 'Asia/Kolkata');

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const response = await fetch(url.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (!response.ok) throw new Error('Weather API unavailable');
      const data = await response.json();

      const rainProb = data.daily?.precipitation_probability_max?.[0] ?? 0;
      const advisory =
        rainProb >= 55
          ? 'High rain chance today — cover harvested grain sacks and avoid open-bed transport.'
          : 'Mostly dry conditions suitable for yard transport and sun-drying lots.';

      res.json({
        source: 'Open-Meteo Live Weather',
        isLive: true,
        location: { lat, lng },
        current: {
          temperatureC: Math.round(data.current?.temperature_2m ?? 31),
          humidityPercent: Math.round(data.current?.relative_humidity_2m ?? 58),
          windKmh: Math.round(data.current?.wind_speed_10m ?? 12),
          weatherCode: data.current?.weather_code ?? 1,
        },
        forecast: (data.daily?.time ?? []).map((date: string, i: number) => ({
          date,
          tempMaxC: Math.round(data.daily.temperature_2m_max[i]),
          tempMinC: Math.round(data.daily.temperature_2m_min[i]),
          rainChancePercent: Math.round(data.daily.precipitation_probability_max[i] ?? 0),
        })),
        advisory,
      });
    } catch {
      // Honest offline demonstration fallback
      res.json({
        source: 'Demonstration Weather Estimate (Live API Unreachable)',
        isLive: false,
        location: { lat, lng },
        current: {
          temperatureC: 32,
          humidityPercent: 54,
          windKmh: 11,
          weatherCode: 1,
        },
        forecast: [
          { date: new Date().toISOString().slice(0, 10), tempMaxC: 34, tempMinC: 23, rainChancePercent: 15 },
          {
            date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
            tempMaxC: 33,
            tempMinC: 22,
            rainChancePercent: 25,
          },
          {
            date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
            tempMaxC: 32,
            tempMinC: 22,
            rainChancePercent: 30,
          },
        ],
        advisory:
          'Typical dry-warm agricultural conditions estimate. Check local IMD advisory before scheduling long-haul transport.',
      });
    }
  });

  app.get('/api/trader-quotes', (req, res) => {
    const db = getDb();
    const cropId = typeof req.query.cropId === 'string' ? req.query.cropId : '';
    const marketYardId = typeof req.query.marketYardId === 'string' ? req.query.marketYardId : '';
    const quotes = db.traderQuotes
      .filter((q) => q.status === 'active')
      .filter((q) => (cropId ? q.cropId === cropId : true))
      .filter((q) => (marketYardId ? q.marketYardId === marketYardId : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ quotes });
  });

  app.get('/api/notifications', (req, res) => {
    const db = getDb();
    const user = verifyOptionalToken(req.headers.authorization);
    const role = user?.role ?? 'farmer';
    const userId = user?.id ?? '';

    const items = db.notifications
      .filter(
        (n) =>
          (n.userId && userId && n.userId === userId) ||
          (!n.userId && (n.targetRole === 'all' || n.targetRole === role))
      )
      .slice(0, 25)
      .map((n) => ({
        ...n,
        isRead: userId ? n.readBy.includes(userId) : false,
      }));

    res.json({ notifications: items });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
    const db = getDb();
    const n = db.notifications.find((item) => item.id === req.params.id);
    if (!n) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    if (!n.readBy.includes(req.user!.id)) {
      n.readBy.push(req.user!.id);
      saveDatabase(db);
    }
    res.json({ ok: true });
  });

  // ─────────────────────────────────────────────
  // MARKET YARD OFFICIAL ROUTES (RBAC + Yard Lock)
  // ─────────────────────────────────────────────

  app.get(
    '/api/official/dashboard',
    requireAuth,
    requireRole('official'),
    requireApprovedOfficial,
    (req, res) => {
      const db = getDb();
      const yardId = req.user!.assignedMarketYardId!;
      const yard = db.marketYards.find((m) => m.id === yardId);

      const prices = db.marketPrices
        .filter((p) => p.marketYardId === yardId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 40);

      const arrivals = db.cropArrivals
        .filter((a) => a.marketYardId === yardId)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 30);

      const auctions = db.auctionRecords
        .filter((a) => a.marketYardId === yardId)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 30);

      res.json({ marketYard: yard, prices, arrivals, auctions });
    }
  );

  app.post(
    '/api/official/prices',
    requireAuth,
    requireRole('official'),
    requireApprovedOfficial,
    (req, res) => {
      const parsed = priceEntrySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid price entry.' });
        return;
      }

      const assignedYardId = req.user!.assignedMarketYardId!;
      // Strictly reject attempts to submit prices for another yard
      if (parsed.data.marketYardId && parsed.data.marketYardId !== assignedYardId) {
        writeAuditLog({
          actorUserId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: 'official',
          action: 'CROSS_YARD_WRITE_BLOCKED',
          resourceType: 'MarketPrice',
          resourceId: parsed.data.marketYardId,
          marketYardId: assignedYardId,
          details: `Official attempted to write price for yard ${parsed.data.marketYardId} instead of assigned ${assignedYardId}.`,
          severity: 'critical',
        });
        res.status(403).json({
          error: 'You are only authorized to submit prices for your assigned market yard.',
        });
        return;
      }

      if (parsed.data.minPrice > parsed.data.modalPrice || parsed.data.modalPrice > parsed.data.maxPrice) {
        res.status(400).json({ error: 'Prices must satisfy Minimum ≤ Modal ≤ Maximum.' });
        return;
      }

      const db = getDb();
      const crop = db.crops.find((c) => c.id === parsed.data.cropId);
      if (!crop) {
        res.status(400).json({ error: 'Invalid crop selected.' });
        return;
      }

      // Automatic suspicious outlier detection against 30-day average
      const recent = db.marketPrices
        .filter((p) => p.marketYardId === assignedYardId && p.cropId === crop.id && p.verificationStatus === 'verified')
        .slice(-30);
      let verificationStatus: MarketPrice['verificationStatus'] = 'verified';
      let outlierNote = parsed.data.auditNote;
      if (recent.length >= 5) {
        const avg = recent.reduce((acc, r) => acc + r.modalPrice, 0) / recent.length;
        const deviationPct = Math.abs(parsed.data.modalPrice - avg) / Math.max(1, avg);
        if (deviationPct > 0.55) {
          verificationStatus = 'flagged';
          outlierNote = `Auto-flagged: submitted modal price deviates ${Math.round(deviationPct * 100)}% from recent yard average (₹${Math.round(avg)}).`;
        }
      }

      const now = new Date().toISOString();
      const record: MarketPrice = {
        id: `mp_${crypto.randomUUID().slice(0, 10)}`,
        marketYardId: assignedYardId,
        cropId: crop.id,
        date: parsed.data.date,
        minPrice: Math.round(parsed.data.minPrice),
        maxPrice: Math.round(parsed.data.maxPrice),
        modalPrice: Math.round(parsed.data.modalPrice),
        unit: 'quintal',
        arrivalQtyQtl: Math.round(parsed.data.arrivalQtyQtl),
        demandLevel: parsed.data.demandLevel,
        supplyLevel: parsed.data.supplyLevel,
        sourceType: 'official_verified',
        verificationStatus,
        submittedByUserId: req.user!.id,
        submittedByName: req.user!.fullName,
        auditNote: outlierNote,
        createdAt: now,
        updatedAt: now,
      };

      db.marketPrices.push(record);
      refreshDataSourceCounts(db);
      saveDatabase(db);

      if (verificationStatus === 'flagged') {
        createNotification({
          targetRole: 'admin',
          category: 'security',
          title: `Flagged price submission for ${crop.name}`,
          message: outlierNote || 'Requires admin verification.',
          relatedMarketId: assignedYardId,
          relatedCropId: crop.id,
        });
      }

      writeAuditLog({
        actorUserId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: 'official',
        action: verificationStatus === 'flagged' ? 'PRICE_SUBMITTED_FLAGGED' : 'OFFICIAL_PRICE_SUBMITTED',
        resourceType: 'MarketPrice',
        resourceId: record.id,
        marketYardId: assignedYardId,
        details: `${crop.name}: ₹${record.minPrice}–₹${record.maxPrice} (modal ₹${record.modalPrice}/qtl) on ${record.date}.`,
        severity: verificationStatus === 'flagged' ? 'warning' : 'info',
      });

      res.status(201).json({ price: record });
    }
  );

  app.patch(
    '/api/official/prices/:id',
    requireAuth,
    requireRole('official'),
    requireApprovedOfficial,
    (req, res) => {
      const db = getDb();
      const record = db.marketPrices.find((p) => p.id === req.params.id);
      if (!record) {
        res.status(404).json({ error: 'Price record not found.' });
        return;
      }
      if (record.marketYardId !== req.user!.assignedMarketYardId || record.submittedByUserId !== req.user!.id) {
        res.status(403).json({
          error: 'You may only correct your own submissions for your assigned market yard.',
        });
        return;
      }

      const minPrice = Number(req.body.minPrice ?? record.minPrice);
      const modalPrice = Number(req.body.modalPrice ?? record.modalPrice);
      const maxPrice = Number(req.body.maxPrice ?? record.maxPrice);
      if (minPrice > modalPrice || modalPrice > maxPrice || minPrice <= 0) {
        res.status(400).json({ error: 'Prices must satisfy 0 < Minimum ≤ Modal ≤ Maximum.' });
        return;
      }

      record.minPrice = Math.round(minPrice);
      record.modalPrice = Math.round(modalPrice);
      record.maxPrice = Math.round(maxPrice);
      if (req.body.arrivalQtyQtl !== undefined) record.arrivalQtyQtl = Math.max(0, Math.round(Number(req.body.arrivalQtyQtl)));
      if (req.body.demandLevel) record.demandLevel = req.body.demandLevel;
      if (req.body.supplyLevel) record.supplyLevel = req.body.supplyLevel;
      record.auditNote = typeof req.body.auditNote === 'string' ? req.body.auditNote.slice(0, 300) : record.auditNote;
      record.updatedAt = new Date().toISOString();
      saveDatabase(db);

      writeAuditLog({
        actorUserId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: 'official',
        action: 'OFFICIAL_PRICE_CORRECTED',
        resourceType: 'MarketPrice',
        resourceId: record.id,
        marketYardId: record.marketYardId,
        details: `Updated modal price to ₹${record.modalPrice}/qtl.`,
        severity: 'info',
      });

      res.json({ price: record });
    }
  );

  app.post(
    '/api/official/arrivals',
    requireAuth,
    requireRole('official'),
    requireApprovedOfficial,
    (req, res) => {
      const parsed = arrivalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid arrival record.' });
        return;
      }
      const db = getDb();
      const arrival: CropArrival = {
        id: `arr_${crypto.randomUUID().slice(0, 10)}`,
        marketYardId: req.user!.assignedMarketYardId!,
        cropId: parsed.data.cropId,
        date: parsed.data.date,
        quantityQtl: Math.round(parsed.data.quantityQtl),
        lotsCount: parsed.data.lotsCount,
        sourceType: 'official_verified',
        submittedByUserId: req.user!.id,
        createdAt: new Date().toISOString(),
      };
      db.cropArrivals.unshift(arrival);
      saveDatabase(db);

      writeAuditLog({
        actorUserId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: 'official',
        action: 'ARRIVAL_RECORDED',
        resourceType: 'CropArrival',
        resourceId: arrival.id,
        marketYardId: arrival.marketYardId,
        details: `Recorded ${arrival.quantityQtl} qtl (${arrival.lotsCount} lots) arrival.`,
        severity: 'info',
      });

      res.status(201).json({ arrival });
    }
  );

  app.post(
    '/api/official/auctions',
    requireAuth,
    requireRole('official'),
    requireApprovedOfficial,
    (req, res) => {
      const parsed = auctionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid auction record.' });
        return;
      }
      const db = getDb();
      const auction: AuctionRecord = {
        id: `auc_${crypto.randomUUID().slice(0, 10)}`,
        marketYardId: req.user!.assignedMarketYardId!,
        cropId: parsed.data.cropId,
        date: parsed.data.date,
        auctionPrice: Math.round(parsed.data.auctionPrice),
        quantitySoldQtl: Math.round(parsed.data.quantitySoldQtl),
        lotsSold: parsed.data.lotsSold,
        grade: parsed.data.grade,
        submittedByUserId: req.user!.id,
        createdAt: new Date().toISOString(),
      };
      db.auctionRecords.unshift(auction);
      saveDatabase(db);

      writeAuditLog({
        actorUserId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: 'official',
        action: 'AUCTION_RECORDED',
        resourceType: 'AuctionRecord',
        resourceId: auction.id,
        marketYardId: auction.marketYardId,
        details: `Auction cleared ${auction.quantitySoldQtl} qtl at ₹${auction.auctionPrice}/qtl (Grade ${auction.grade}).`,
        severity: 'info',
      });

      res.status(201).json({ auction });
    }
  );

  // ─────────────────────────────────────────────
  // TRADER ROUTES (Self-Reported Only)
  // ─────────────────────────────────────────────

  app.get('/api/trader/quotes', requireAuth, requireRole('trader'), (req, res) => {
    const db = getDb();
    const quotes = db.traderQuotes
      .filter((q) => q.traderUserId === req.user!.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ quotes });
  });

  app.post('/api/trader/quotes', requireAuth, requireRole('trader'), (req, res) => {
    const parsed = traderQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid quote details.' });
      return;
    }

    const db = getDb();
    if (!db.marketYards.some((m) => m.id === parsed.data.marketYardId)) {
      res.status(400).json({ error: 'Selected market yard does not exist.' });
      return;
    }
    if (!db.crops.some((c) => c.id === parsed.data.cropId)) {
      res.status(400).json({ error: 'Selected crop does not exist.' });
      return;
    }

    const now = new Date().toISOString();
    const quote: TraderQuote = {
      id: `tq_${crypto.randomUUID().slice(0, 8)}`,
      marketYardId: parsed.data.marketYardId,
      cropId: parsed.data.cropId,
      traderUserId: req.user!.id,
      traderName: req.user!.fullName,
      businessName: req.user!.businessName || req.user!.fullName,
      quoteType: parsed.data.quoteType,
      pricePerQtl: Math.round(parsed.data.pricePerQtl),
      quantityQtl: Math.round(parsed.data.quantityQtl),
      grade: parsed.data.grade,
      validUntil: parsed.data.validUntil,
      notes: parsed.data.notes,
      sourceType: 'trader_reported', // NEVER promoted to official_verified
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    db.traderQuotes.unshift(quote);
    refreshDataSourceCounts(db);
    saveDatabase(db);

    writeAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'trader',
      action: 'TRADER_QUOTE_POSTED',
      resourceType: 'TraderQuote',
      resourceId: quote.id,
      marketYardId: quote.marketYardId,
      details: `Posted trader-reported ${quote.quoteType} quote of ₹${quote.pricePerQtl}/qtl.`,
      severity: 'info',
    });

    res.status(201).json({ quote });
  });

  app.delete('/api/trader/quotes/:id', requireAuth, requireRole('trader'), (req, res) => {
    const db = getDb();
    const idx = db.traderQuotes.findIndex((q) => q.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Quote not found.' });
      return;
    }
    if (db.traderQuotes[idx].traderUserId !== req.user!.id) {
      res.status(403).json({ error: 'You can only manage your own quotes.' });
      return;
    }
    db.traderQuotes.splice(idx, 1);
    refreshDataSourceCounts(db);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // ─────────────────────────────────────────────
  // ADMIN ROUTES (Complete Governance & Audit)
  // ─────────────────────────────────────────────

  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
    const db = getDb();
    refreshDataSourceCounts(db);
    res.json({
      stats: {
        totalFarmers: db.users.filter((u) => u.role === 'farmer').length,
        totalOfficials: db.users.filter((u) => u.role === 'official').length,
        totalTraders: db.users.filter((u) => u.role === 'trader').length,
        totalMarkets: db.marketYards.length,
        pendingApplications: db.officialApplications.filter((a) => a.status === 'pending').length,
        totalPriceRecords: db.marketPrices.length,
        flaggedRecords: db.marketPrices.filter((p) => p.verificationStatus === 'flagged').length,
      },
      dataSources: db.dataSources,
      recentAuditLogs: db.auditLogs.slice(0, 30),
    });
  });

  app.get('/api/admin/users', requireAuth, requireRole('admin'), (_req, res) => {
    const db = getDb();
    res.json({ users: db.users.map(sanitizeUser) });
  });

  app.patch('/api/admin/users/:id/status', requireAuth, requireRole('admin'), (req, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.id === req.user!.id) {
      res.status(400).json({ error: 'Administrators cannot suspend their own account.' });
      return;
    }
    const { approvalStatus } = req.body;
    if (!['approved', 'pending', 'rejected', 'suspended'].includes(approvalStatus)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }
    target.approvalStatus = approvalStatus;
    target.updatedAt = new Date().toISOString();
    saveDatabase(db);

    writeAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'admin',
      action: 'USER_STATUS_UPDATED',
      resourceType: 'User',
      resourceId: target.id,
      details: `Changed ${target.email} status to ${approvalStatus}.`,
      severity: 'warning',
    });

    res.json({ user: sanitizeUser(target) });
  });

  app.get('/api/admin/official-applications', requireAuth, requireRole('admin'), (_req, res) => {
    res.json({ applications: getDb().officialApplications });
  });

  app.get(
    '/api/admin/official-applications/:id/document',
    requireAuth,
    requireRole('admin'),
    (req, res) => {
      const db = getDb();
      const appRecord = db.officialApplications.find((a) => a.id === req.params.id);
      if (!appRecord) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      // Strict path confinement check
      const resolvedPath = path.resolve(UPLOADS_DIR, path.basename(appRecord.documentStoredPath));
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
        res.status(404).json({ error: 'Authorization document file not found.' });
        return;
      }

      res.setHeader('Content-Type', appRecord.documentMimeType);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${appRecord.documentOriginalName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`
      );
      fs.createReadStream(resolvedPath).pipe(res);
    }
  );

  app.post(
    '/api/admin/official-applications/:id/review',
    requireAuth,
    requireRole('admin'),
    (req, res) => {
      const db = getDb();
      const appRecord = db.officialApplications.find((a) => a.id === req.params.id);
      if (!appRecord) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const { decision, reviewNotes } = req.body;
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'Decision must be approved or rejected.' });
        return;
      }

      appRecord.status = decision;
      appRecord.reviewerUserId = req.user!.id;
      appRecord.reviewNotes = typeof reviewNotes === 'string' ? reviewNotes.trim().slice(0, 400) : '';
      appRecord.reviewedAt = new Date().toISOString();

      const officialUser = db.users.find((u) => u.id === appRecord.userId);
      if (officialUser) {
        officialUser.approvalStatus = decision;
        officialUser.updatedAt = new Date().toISOString();
      }
      saveDatabase(db);

      createNotification({
        userId: appRecord.userId,
        category: 'approval',
        title: `Official verification ${decision}`,
        message:
          decision === 'approved'
            ? `Your market yard official account for ${appRecord.marketYardName} has been approved. Entry tools are now unlocked.`
            : `Your application for ${appRecord.marketYardName} was rejected. ${appRecord.reviewNotes || ''}`,
        relatedMarketId: appRecord.marketYardId,
      });

      writeAuditLog({
        actorUserId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: 'admin',
        action: decision === 'approved' ? 'OFFICIAL_APPROVED' : 'OFFICIAL_REJECTED',
        resourceType: 'OfficialApplication',
        resourceId: appRecord.id,
        marketYardId: appRecord.marketYardId,
        details: `${decision.toUpperCase()} official ${appRecord.fullName} for ${appRecord.marketYardName}.`,
        severity: 'warning',
      });

      res.json({ application: appRecord });
    }
  );

  app.post('/api/admin/markets', requireAuth, requireRole('admin'), (req, res) => {
    const db = getDb();
    const {
      name,
      code,
      state,
      district,
      mandal,
      lat,
      lng,
      commissionPercent,
      loadingCostPerQtl,
      unloadingCostPerQtl,
      weighmentFeePerQtl,
      operatingHours,
      contactPhone,
    } = req.body;

    if (!name || !code || !state || !district) {
      res.status(400).json({ error: 'Name, code, state, and district are required.' });
      return;
    }

    const yard: MarketYard = {
      id: `yard_${crypto.randomUUID().slice(0, 8)}`,
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      state: state === 'Telangana' ? 'Telangana' : 'Andhra Pradesh',
      district: String(district).trim(),
      mandal: String(mandal || district).trim(),
      location: {
        lat: Number.isFinite(Number(lat)) ? Number(lat) : 16.5,
        lng: Number.isFinite(Number(lng)) ? Number(lng) : 80.5,
      },
      commissionPercent: Number(commissionPercent ?? 1.5),
      loadingCostPerQtl: Number(loadingCostPerQtl ?? 18),
      unloadingCostPerQtl: Number(unloadingCostPerQtl ?? 18),
      weighmentFeePerQtl: Number(weighmentFeePerQtl ?? 6),
      operatingHours: String(operatingHours || '06:00 AM – 04:00 PM'),
      facilities: ['Electronic Weighing', 'Covered Auction Shed'],
      primaryCrops: ['crop-paddy', 'crop-chilli'],
      active: true,
      contactPhone: String(contactPhone || ''),
      createdAt: new Date().toISOString(),
    };

    db.marketYards.push(yard);
    saveDatabase(db);

    writeAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'admin',
      action: 'MARKET_YARD_CREATED',
      resourceType: 'MarketYard',
      resourceId: yard.id,
      marketYardId: yard.id,
      details: `Added ${yard.name} (${yard.code}) in ${yard.district}, ${yard.state}.`,
      severity: 'info',
    });

    res.status(201).json({ market: yard });
  });

  app.post('/api/admin/crops', requireAuth, requireRole('admin'), (req, res) => {
    const db = getDb();
    const { name, nameTe, category, perishabilityPerDayPercent, storageHalfLifeDays, mspInr } = req.body;
    if (!name || !category) {
      res.status(400).json({ error: 'Crop name and category are required.' });
      return;
    }

    const crop: Crop = {
      id: `crop_${crypto.randomUUID().slice(0, 6)}`,
      name: String(name).trim(),
      nameTe: String(nameTe || name).trim(),
      category: ['Spice', 'Grain', 'Commercial', 'Pulse', 'Vegetable'].includes(category)
        ? category
        : 'Grain',
      unit: 'quintal',
      perishabilityPerDayPercent: Math.max(0.05, Number(perishabilityPerDayPercent ?? 0.3)),
      storageHalfLifeDays: Math.max(2, Number(storageHalfLifeDays ?? 60)),
      mspInr: mspInr ? Number(mspInr) : undefined,
      qualityFactors: { gradeA: 1.08, gradeB: 1.0, gradeC: 0.86 },
      defaultTransportRatePerKmQtl: 1.2,
      iconKey: 'sprout',
    };

    db.crops.push(crop);
    saveDatabase(db);

    writeAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'admin',
      action: 'CROP_CREATED',
      resourceType: 'Crop',
      resourceId: crop.id,
      details: `Added crop ${crop.name} (${crop.category}).`,
      severity: 'info',
    });

    res.status(201).json({ crop });
  });

  app.patch('/api/admin/prices/:id/verify', requireAuth, requireRole('admin'), (req, res) => {
    const db = getDb();
    const record = db.marketPrices.find((p) => p.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Price record not found.' });
      return;
    }

    const { status, auditNote } = req.body;
    if (!['verified', 'flagged', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    record.verificationStatus = status;
    record.verifiedByUserId = req.user!.id;
    record.auditNote = typeof auditNote === 'string' ? auditNote.trim().slice(0, 300) : record.auditNote;
    record.updatedAt = new Date().toISOString();
    saveDatabase(db);

    writeAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'admin',
      action: `PRICE_${status.toUpperCase()}`,
      resourceType: 'MarketPrice',
      resourceId: record.id,
      marketYardId: record.marketYardId,
      details: `Marked price record as ${status}. ${record.auditNote || ''}`,
      severity: status === 'rejected' ? 'warning' : 'info',
    });

    res.json({ price: record });
  });

  app.post(
    '/api/admin/import-csv',
    requireAuth,
    requireRole('admin'),
    csvUpload.single('file'),
    (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'CSV file is required.' });
        return;
      }

      const content = req.file.buffer.toString('utf-8');
      const lines = content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        res.status(400).json({ error: 'CSV must contain a header row and at least one data row.' });
        return;
      }

      // Expected columns: marketYardCode,cropId,date,minPrice,maxPrice,modalPrice,arrivalQtyQtl
      const db = getDb();
      let imported = 0;
      const skipped: string[] = [];

      for (let i = 1; i < Math.min(lines.length, 250); i++) {
        const cols = lines[i].split(',').map((c) => c.trim());
        if (cols.length < 6) {
          skipped.push(`Row ${i + 1}: insufficient columns`);
          continue;
        }
        const [yardCode, cropId, date, minS, maxS, modalS, arrS] = cols;
        const yard = db.marketYards.find(
          (m) => m.code.toLowerCase() === yardCode.toLowerCase() || m.id === yardCode
        );
        const crop = db.crops.find(
          (c) => c.id === cropId || c.name.toLowerCase().includes(cropId.toLowerCase())
        );
        const minP = Number(minS);
        const maxP = Number(maxS);
        const modalP = Number(modalS);
        const arr = Number(arrS || 0);

        if (!yard || !crop || !/^\d{4}-\d{2}-\d{2}$/.test(date) || minP <= 0 || modalP < minP || maxP < modalP) {
          skipped.push(`Row ${i + 1}: invalid yard, crop, date, or price ordering`);
          continue;
        }

        const now = new Date().toISOString();
        db.marketPrices.push({
          id: `csv_${crypto.randomUUID().slice(0, 8)}`,
          marketYardId: yard.id,
          cropId: crop.id,
          date,
          minPrice: Math.round(minP),
          maxPrice: Math.round(maxP),
          modalPrice: Math.round(modalP),
          unit: 'quintal',
          arrivalQtyQtl: Math.max(0, Math.round(arr)),
          demandLevel: arr < 1500 ? 'high' : arr > 4000 ? 'low' : 'moderate',
          supplyLevel: arr < 1500 ? 'tight' : arr > 4000 ? 'surplus' : 'balanced',
          sourceType: 'government_published',
          verificationStatus: 'verified',
          submittedByUserId: req.user!.id,
          submittedByName: `CSV Import (${req.user!.fullName})`,
          createdAt: now,
          updatedAt: now,
        });
        imported++;
      }

      refreshDataSourceCounts(db);
      const agDs = db.dataSources.find((d) => d.code === 'AGMARKNET');
      if (agDs) agDs.lastSyncedAt = new Date().toISOString();
      saveDatabase(db);

      writeAuditLog({
        actorUserId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: 'admin',
        action: 'CSV_DATASET_IMPORTED',
        resourceType: 'DataSource',
        resourceId: 'AGMARKNET',
        details: `Imported ${imported} records (${skipped.length} skipped) from ${req.file.originalname}.`,
        severity: 'info',
      });

      res.json({ imported, skipped });
    }
  );

  app.get('/api/admin/audit-logs', requireAuth, requireRole('admin'), (_req, res) => {
    res.json({ logs: getDb().auditLogs });
  });

  // Upload error handler
  app.use((err: Error, _req: Request, res: Response, next: express.NextFunction) => {
    if (err instanceof multer.MulterError || err.message.includes('Only PDF') || err.message.includes('Only CSV')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  });

  // ─────────────────────────────────────────────
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC
  // ─────────────────────────────────────────────
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const srcAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgriIntelligence server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AgriIntelligence server:', err);
  process.exit(1);
});
