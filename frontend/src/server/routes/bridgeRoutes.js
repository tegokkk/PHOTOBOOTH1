const express = require('express');
const router = express.Router();
const bridgeController = require('../controllers/bridgeController');

router.get('/current', bridgeController.getCurrentBridge);
router.post('/register', bridgeController.registerBridge);
router.delete('/register', bridgeController.unregisterBridge);

module.exports = router;
