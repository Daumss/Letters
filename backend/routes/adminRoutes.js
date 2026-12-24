const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const meController = require('../controllers/meController');

router.get('/heatmap', adminController.getHeatmap);
router.post('/admins', adminController.setAdmin);
router.post('/preadd', adminController.preAdd);
router.get('/people/:role/:id/letters', adminController.getPersonLetters);
router.post('/school/icon', meController.uploadSchoolIcon);
router.post('/notify', adminController.notifyStudents);

module.exports = router;
