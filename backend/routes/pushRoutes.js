const express = require('express');
const router = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const pushController = require('../controllers/pushController');
const { requireCsrf } = require('../bridge/security');

router.get('/key', asyncHandler(pushController.getKey));
router.post('/subscribe', requireCsrf, asyncHandler(pushController.subscribe));
router.post('/unsubscribe', requireCsrf, asyncHandler(pushController.unsubscribe));

module.exports = router;
