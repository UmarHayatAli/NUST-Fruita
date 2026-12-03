// Builds the Express app. Kept separate from server.js so tests can use the app with
// supertest without opening a port. The order below is the request pipeline of spec 10.1.
import { randomUUID } from 'node:crypto';
import express from 'express';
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
import { announceChanges } from './modules/events/announce.js';
import { eventRoutes } from './modules/events/routes.js';
import { meRoutes } from './modules/me/routes.js';
import { orderRoutes } from './modules/orders/routes.js';
import { riderRoutes } from './modules/rider/routes.js';

export const app = express();

// 1. A request id for the logs, security headers, JSON body (max 100 kB), cookies.
app.use((req, res, next) => {
  req.id = randomUUID();
  res.set('X-Request-Id', req.id);
  next();
});
// Content Security Policy (spec 11): only our own code and files, Google Fonts, data: images,
// and blob: images for the admin's picture preview. Inline styles are allowed because React
// and the charts set them; inline scripts are not. HTTPS is forced only where it exists.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        ...(config.cookieSecure && { upgradeInsecureRequests: [] }),
      },
    },
    strictTransportSecurity: config.cookieSecure,
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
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
// max-age=0 (D80): the browser asks again each time and gets a short 304 while the file is the
// same. Seeded pictures keep their names when they are replaced (D77), and a week-long cache
// kept showing the old placeholders.
app.use('/uploads', express.static(config.uploadDir, { index: false, maxAge: 0 }));

// 2. CSRF header on changes, the logged-in user from the session cookie, and the forced
//    password change after an admin reset. Successful changes are announced to open pages.
app.use('/api', requireCsrfHeader, loadUser, mustChangePasswordGuard, announceChanges);

// 3. Routes, each area behind its role guard (spec 2.3, test T04).
app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/admin', requireRole('ADMIN'), adminRoutes);
app.use('/api/rider', requireRole('RIDER'), riderRoutes);
app.use('/api/me', requireRole('CUSTOMER'), meRoutes);
app.use('/api/cart', requireRole('CUSTOMER'), cartRoutes);
app.use('/api/orders', requireRole('CUSTOMER'), orderRoutes);

// 4. Unknown API routes; in production also the built website (spec 17.2: one origin); errors.
app.use('/api', notFound);
if (config.isProduction) {
  app.use(express.static(config.webDir, { index: false }));
  // Every other address is a page of the single-page app.
  app.get('*', (req, res) => res.sendFile('index.html', { root: config.webDir }));
}
app.use(errorHandler);
