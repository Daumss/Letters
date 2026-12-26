const express = require('express');
const router = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const adminController = require('../controllers/adminController');
const meController = require('../controllers/meController');
const { requireCsrf } = require('../bridge/security');

router.get('/schools', asyncHandler(adminController.listSchools));
router.get('/heatmap', asyncHandler(adminController.getHeatmap));
router.post('/admins', requireCsrf, asyncHandler(adminController.setAdmin));
router.post('/preadd', requireCsrf, asyncHandler(adminController.preAdd));
router.get('/people/:role/:id/letters', asyncHandler(adminController.getPersonLetters));
router.post('/school/icon', requireCsrf, asyncHandler(meController.uploadSchoolIcon));
router.post('/notify', requireCsrf, asyncHandler(adminController.notifyStudents));
router.post('/password-reset-links', requireCsrf, asyncHandler(adminController.createPasswordResetLink));
router.post('/onboard-links', requireCsrf, asyncHandler(adminController.createOnboardLink));

module.exports = router;
