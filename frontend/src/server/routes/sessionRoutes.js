const express = require('express');
const rateLimit = require('express-rate-limit');
const sessionController = require('../controllers/sessionController');

const router = express.Router();

const activateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: {
    success: false,
    message: 'Terlalu banyak percobaan token. Tunggu sebentar lalu coba lagi.',
  },
});

router.get('/', sessionController.listSessionTokens);
router.post('/', sessionController.createSessionToken);
router.post('/activate', activateLimiter, sessionController.activateSessionToken);
router.post('/complete', sessionController.completeSessionToken);
router.delete('/:id', sessionController.revokeSessionToken);

module.exports = router;
