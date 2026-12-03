// Loads settings from the root .env file and fails fast if anything is missing,
// so a misconfigured server never starts half-working.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// The repository root, two folders above this file (server/src/config.js).
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
dotenv.config({ path: path.join(ROOT, '.env') });

const REQUIRED = [
  'NODE_ENV',
  'PORT',
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_NAME_TEST',
  'DB_APP_USER',
  'DB_APP_PASSWORD',
  'JWT_SECRET',
];

const missing = REQUIRED.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(`Missing environment variables: ${missing.join(', ')} (see .env.example)`);
}

const env = process.env.NODE_ENV;

// Spec 11: the session signing key must be at least 32 random bytes (64 hex characters).
if (env === 'production' && process.env.JWT_SECRET.length < 64) {
  throw new Error('JWT_SECRET must be at least 64 hex characters in production');
}

export const config = {
  env,
  isProduction: env === 'production',
  isTest: env === 'test',
  port: Number(process.env.PORT),
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    // Tests never touch the real database.
    database: env === 'test' ? process.env.DB_NAME_TEST : process.env.DB_NAME,
    user: process.env.DB_APP_USER,
    password: process.env.DB_APP_PASSWORD,
  },
  jwtSecret: process.env.JWT_SECRET,
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  // Spec 11 rate limits. Tests raise them (vitest.config.js) so that ordinary tests are
  // not blocked; a dedicated test checks the real limits.
  rateLimit: {
    loginPer15Min: Number(process.env.RATE_LIMIT_LOGIN || 10),
    registerPerHour: Number(process.env.RATE_LIMIT_REGISTER || 5),
    resetPerHour: Number(process.env.RATE_LIMIT_RESET || 5),
    actionsPerHour: Number(process.env.RATE_LIMIT_ACTIONS || 30),
  },
  // Product images live here and are served at /uploads (relative paths start at the repo root).
  uploadDir: path.resolve(ROOT, process.env.UPLOAD_DIR || 'server/uploads'),
  // The built website, served by Express in production (npm run build).
  webDir: path.join(ROOT, 'web/dist'),
  corsOrigin: process.env.CORS_ORIGIN,
};
