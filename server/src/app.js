// Builds the Express app. Kept separate from server.js so tests can use the app with
// supertest without opening a port. The order below is the request pipeline of spec 10.1.
import { randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { config } from './config.js';
import { pool } from './db.js';
import { loadUser, mustChangePasswordGuard } from './middleware/auth.js';
import { requireCsrfHeader } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { requireRole } from './middleware/requireRole.js';
import { adminRoutes } from './modules/admin/routes.js';
import { authRoutes } from './modules/auth/routes.js';
import { cartRoutes } from './modules/cart/routes.js';
import { catalogRoutes } from './modules/catalog/routes.js';
import { meRoutes } from './modules/me/routes.js';
import { orderRoutes } from './modules/orders/routes.js';

export const app = express();

// 1. Security headers, JSON body (max 100 kB), cookies, a request id for the logs.
app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  req.id = randomUUID();
  res.set('X-Request-Id', req.id);
  next();
});
if (!config.isTest) app.use(morgan('dev'));

// Health check (P0 gate): proves the API runs and can reach MySQL.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch (err) {
    console.error('Health check: database unreachable:', err.message);
    res.status(503).json({ status: 'ok', db: 'down' });
  }
});

// Product images (spec 11): plain files, never run as code. helmet already sends
// X-Content-Type-Options: nosniff, so a browser will not guess a different file type.
app.use('/uploads', express.static(config.uploadDir, { index: false, maxAge: '7d' }));

// 2. CSRF header on changes, the logged-in user from the session cookie, and the forced
//    password change after an admin reset.
app.use('/api', requireCsrfHeader, loadUser, mustChangePasswordGuard);

// 3. Routes, each area behind its role guard (spec 2.3). The areas without routes yet already
//    have their guard, so a wrong role gets 403 there today (test T04); their routes are added
//    in later phases.
app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/admin', requireRole('ADMIN'), adminRoutes);
app.use('/api/rider', requireRole('RIDER'), Router());
app.use('/api/me', requireRole('CUSTOMER'), meRoutes);
app.use('/api/cart', requireRole('CUSTOMER'), cartRoutes);
app.use('/api/orders', requireRole('CUSTOMER'), orderRoutes);

// 4. Unknown routes and errors.
app.use('/api', notFound);
app.use(errorHandler);
