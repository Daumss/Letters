const express = require('express');
const router = express.Router();
const meController = require('../controllers/meController');

router.get('/', meController.getMe);
router.post('/photo', meController.uploadPhoto);
router.get('/photo/:role/:id', meController.getPhoto);
router.get('/schools/:id/icon', meController.getSchoolIcon);
router.post('/school/icon', meController.uploadSchoolIcon);

module.exports = router;
