const express = require('express');
const router = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const invitationController = require('../controllers/invitationController');

router.post('/', asyncHandler(invitationController.getInvitation));
router.post('/accept', asyncHandler(invitationController.acceptInvitation));
router.post('/reset-password', asyncHandler(invitationController.resetPassword));

module.exports = router;
