const express = require('express');
const router = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const meController = require('../controllers/meController');
const { requireCsrf } = require('../bridge/security');

router.get('/', asyncHandler(meController.getMe));
router.post('/photo', requireCsrf, asyncHandler(meController.uploadPhoto));
router.get('/photo/:role/:id', asyncHandler(meController.getPhoto));
router.get('/schools/:id/icon', asyncHandler(meController.getSchoolIcon));
router.get('/withdraw-preview', asyncHandler(meController.withdrawPreview));
router.post('/withdraw', requireCsrf, asyncHandler(meController.withdraw));
router.delete('/teacher-account', requireCsrf, asyncHandler(meController.deleteTeacherAccount));

module.exports = router;
