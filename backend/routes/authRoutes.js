const express = require('express');
const router = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const authController = require('../controllers/authController');
const { requireAuth, optionalAuth } = require('../bridge/auth');
const { requireCsrf } = require('../bridge/security');

router.get('/check', optionalAuth, asyncHandler(authController.checkAuth));
router.post('/login', asyncHandler(authController.login));
router.post('/consent', asyncHandler(authController.consent));
router.post('/password/setup', asyncHandler(authController.setupPassword));
router.post('/password/change', requireAuth, requireCsrf, asyncHandler(authController.changePassword));
router.get('/schools/search', asyncHandler(authController.searchSchools));
router.post('/logout', requireAuth, requireCsrf, asyncHandler(authController.logout));
router.get('/grad-years', asyncHandler(authController.getGradYears));
router.get('/subjects', asyncHandler(authController.getSubjects));

module.exports = router;
