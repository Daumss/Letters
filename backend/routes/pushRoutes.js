const express = require('express');
const router = express.Router();
const pushController = require('../controllers/pushController');

router.get('/key', pushController.getKey);
router.post('/subscribe', pushController.subscribe);
router.post('/unsubscribe', pushController.unsubscribe);

module.exports = router;
