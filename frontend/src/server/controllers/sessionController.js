const crypto = require('crypto');
const prisma = require('../lib/prisma');

const DEFAULT_DURATION_SECONDS = 360; // 6 minutes

function getOperatorPin() {
  return process.env.OPERATOR_PIN || process.env.NEXT_PUBLIC_OPERATOR_PIN || '0606';
}

function verifyOperatorPin(req, res) {
  const provided = String(req.headers['x-operator-pin'] || '').trim();
  if (!provided || provided !== getOperatorPin()) {
    res.status(401).json({
      success: false,
      message: 'PIN operator tidak valid.',
    });
    return false;
  }
  return true;
}

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

async function expireOverdueSessions() {
  const now = new Date();
  await prisma.sessionToken.updateMany({
    where: {
      status: 'active',
      expiresAt: { lte: now },
    },
    data: {
      status: 'expired',
    },
  });
}

const createSessionToken = async (req, res) => {
  if (!verifyOperatorPin(req, res)) return;

  try {
    const rawDuration = Number(req.body?.durationSeconds);
    const durationSeconds =
      Number.isFinite(rawDuration) && rawDuration >= 60 && rawDuration <= 1800
        ? Math.round(rawDuration)
        : DEFAULT_DURATION_SECONDS;

    const note =
      typeof req.body?.note === 'string'
        ? req.body.note.trim().slice(0, 100) || null
        : null;

    let created = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = generateSixDigitCode();
      try {
        created = await prisma.sessionToken.create({
          data: {
            code,
            durationSeconds,
            status: 'unused',
            note,
          },
        });
        break;
      } catch (err) {
        if (err?.code === 'P2002') continue;
        throw err;
      }
    }

    if (!created) {
      return res.status(500).json({
        success: false,
        message: 'Gagal membuat kode token unik. Coba lagi.',
      });
    }

    res.status(201).json({
      success: true,
      data: created,
    });
  } catch (error) {
    console.error('Create Session Token Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal membuat token sesi.',
    });
  }
};

const listSessionTokens = async (req, res) => {
  if (!verifyOperatorPin(req, res)) return;

  try {
    await expireOverdueSessions();

    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
    const tokens = await prisma.sessionToken.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json({
      success: true,
      data: tokens,
    });
  } catch (error) {
    console.error('List Session Tokens Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal memuat daftar token sesi.',
    });
  }
};

const revokeSessionToken = async (req, res) => {
  if (!verifyOperatorPin(req, res)) return;

  try {
    const { id } = req.params;
    const existing = await prisma.sessionToken.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Token tidak ditemukan.',
      });
    }

    const updated = await prisma.sessionToken.update({
      where: { id },
      data: {
        status: 'revoked',
        completedAt: new Date(),
      },
    });

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    console.error('Revoke Session Token Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal membatalkan token sesi.',
    });
  }
};

const activateSessionToken = async (req, res) => {
  try {
    const code = String(req.body?.code || '').replace(/\s+/g, '').trim();
    if (!code || code.length < 4 || code.length > 12) {
      return res.status(400).json({
        success: false,
        message: 'Masukkan kode token 6 digit dari kasir.',
      });
    }

    const token = await prisma.sessionToken.findUnique({ where: { code } });
    if (!token) {
      return res.status(404).json({
        success: false,
        message: 'Token tidak ditemukan. Periksa kembali kode dari kasir.',
      });
    }

    const now = new Date();

    if (token.status === 'revoked') {
      return res.status(403).json({
        success: false,
        message: 'Token ini sudah dibatalkan oleh kasir.',
      });
    }

    if (token.status === 'completed') {
      return res.status(409).json({
        success: false,
        message: 'Token ini sudah selesai digunakan.',
      });
    }

    if (token.status === 'expired') {
      return res.status(410).json({
        success: false,
        message: 'Waktu sesi untuk token ini sudah habis.',
      });
    }

    if (token.status === 'active') {
      if (!token.expiresAt || token.expiresAt <= now) {
        await prisma.sessionToken.update({
          where: { id: token.id },
          data: { status: 'expired' },
        });
        return res.status(410).json({
          success: false,
          message: 'Waktu sesi untuk token ini sudah habis.',
        });
      }

      const remainingSeconds = Math.max(
        0,
        Math.floor((token.expiresAt.getTime() - now.getTime()) / 1000)
      );

      return res.status(200).json({
        success: true,
        data: {
          id: token.id,
          code: token.code,
          status: token.status,
          durationSeconds: token.durationSeconds,
          activatedAt: token.activatedAt,
          expiresAt: token.expiresAt,
          remainingSeconds,
        },
      });
    }

    // status === 'unused': activate now and start the 6-minute countdown
    const expiresAt = new Date(now.getTime() + token.durationSeconds * 1000);
    const activated = await prisma.sessionToken.update({
      where: { id: token.id },
      data: {
        status: 'active',
        activatedAt: now,
        expiresAt,
      },
    });

    res.status(200).json({
      success: true,
      data: {
        id: activated.id,
        code: activated.code,
        status: activated.status,
        durationSeconds: activated.durationSeconds,
        activatedAt: activated.activatedAt,
        expiresAt: activated.expiresAt,
        remainingSeconds: activated.durationSeconds,
      },
    });
  } catch (error) {
    console.error('Activate Session Token Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal memverifikasi token sesi.',
    });
  }
};

const completeSessionToken = async (req, res) => {
  try {
    const code = String(req.body?.code || '').replace(/\s+/g, '').trim();
    const reason = req.body?.reason === 'expired' ? 'expired' : 'completed';

    if (!code) {
      return res.status(400).json({
        success: false,
        message: 'Kode token diperlukan.',
      });
    }

    const token = await prisma.sessionToken.findUnique({ where: { code } });
    if (!token) {
      return res.status(200).json({ success: true });
    }

    if (token.status === 'active' || token.status === 'unused') {
      const now = new Date();
      const nextStatus =
        reason === 'expired' || (token.expiresAt && token.expiresAt <= now)
          ? 'expired'
          : 'completed';

      await prisma.sessionToken.update({
        where: { id: token.id },
        data: {
          status: nextStatus,
          completedAt: now,
        },
      });
    }

    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Complete Session Token Error:', error);
    res.status(500).json({
      success: false,
      message: 'Gagal menutup sesi token.',
    });
  }
};

module.exports = {
  createSessionToken,
  listSessionTokens,
  revokeSessionToken,
  activateSessionToken,
  completeSessionToken,
};
