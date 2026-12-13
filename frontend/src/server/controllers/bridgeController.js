const crypto = require('crypto');
const prisma = require('../lib/prisma');

const BRIDGE_KEY = 'default';
const DEFAULT_TTL_SECONDS = 300; // 5 minutes; laptop sends heartbeat every ~90s

let tableReadyPromise = null;

function ensureBridgeTable() {
  if (!tableReadyPromise) {
    tableReadyPromise = prisma
      .$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS bridge_registry (
          key TEXT PRIMARY KEY,
          bridge_url TEXT NOT NULL,
          driver TEXT,
          camera_name TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        )
      `)
      .catch((err) => {
        tableReadyPromise = null;
        throw err;
      });
  }
  return tableReadyPromise;
}

function getExpectedOperatorPin() {
  return String(
    process.env.OPERATOR_PIN || process.env.NEXT_PUBLIC_OPERATOR_PIN || '0606'
  ).trim();
}

function isValidOperatorPin(candidate) {
  const expected = getExpectedOperatorPin();
  const actual = String(candidate || '').trim();
  if (!expected || !actual) return false;
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function validateBridgeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.protocol === 'http:') {
      const host = parsed.hostname;
      const isLocal =
        host === 'localhost' ||
        host === '127.0.0.1' ||
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host);
      if (!isLocal) return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

exports.getCurrentBridge = async (req, res, next) => {
  try {
    await ensureBridgeTable();
    const rows = await prisma.$queryRaw`
      SELECT bridge_url, driver, camera_name, updated_at, expires_at
      FROM bridge_registry
      WHERE key = ${BRIDGE_KEY} AND expires_at > NOW()
      LIMIT 1
    `;

    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) {
      return res.status(200).json({
        success: true,
        active: false,
        bridgeUrl: null,
        driver: null,
        cameraName: null,
        updatedAt: null,
      });
    }

    return res.status(200).json({
      success: true,
      active: true,
      bridgeUrl: row.bridge_url,
      driver: row.driver || null,
      cameraName: row.camera_name || null,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
      expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    });
  } catch (error) {
    return next(error);
  }
};

exports.registerBridge = async (req, res, next) => {
  try {
    const pin = req.body?.pin ?? req.headers['x-operator-pin'];
    if (!isValidOperatorPin(pin)) {
      return res.status(401).json({
        success: false,
        message: 'PIN operator tidak valid.',
      });
    }

    const bridgeUrl = validateBridgeUrl(req.body?.bridgeUrl);
    if (!bridgeUrl) {
      return res.status(400).json({
        success: false,
        message: 'URL DSLR Bridge tidak valid. Gunakan HTTPS atau IP LAN lokal.',
      });
    }

    const driver =
      typeof req.body?.driver === 'string' ? req.body.driver.trim().slice(0, 40) : null;
    const cameraName =
      typeof req.body?.cameraName === 'string'
        ? req.body.cameraName.trim().slice(0, 120)
        : null;
    const ttlSeconds = Math.min(
      Math.max(Number(req.body?.ttlSeconds) || DEFAULT_TTL_SECONDS, 60),
      1800
    );
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await ensureBridgeTable();
    await prisma.$executeRaw`
      INSERT INTO bridge_registry (key, bridge_url, driver, camera_name, updated_at, expires_at)
      VALUES (${BRIDGE_KEY}, ${bridgeUrl}, ${driver}, ${cameraName}, NOW(), ${expiresAt})
      ON CONFLICT (key) DO UPDATE SET
        bridge_url = EXCLUDED.bridge_url,
        driver = EXCLUDED.driver,
        camera_name = EXCLUDED.camera_name,
        updated_at = NOW(),
        expires_at = EXCLUDED.expires_at
    `;

    return res.status(200).json({
      success: true,
      active: true,
      bridgeUrl,
      driver,
      cameraName,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    return next(error);
  }
};

exports.unregisterBridge = async (req, res, next) => {
  try {
    const pin = req.body?.pin ?? req.headers['x-operator-pin'];
    if (!isValidOperatorPin(pin)) {
      return res.status(401).json({
        success: false,
        message: 'PIN operator tidak valid.',
      });
    }

    await ensureBridgeTable();
    await prisma.$executeRaw`
      DELETE FROM bridge_registry WHERE key = ${BRIDGE_KEY}
    `;

    return res.status(200).json({
      success: true,
      active: false,
    });
  } catch (error) {
    return next(error);
  }
};
