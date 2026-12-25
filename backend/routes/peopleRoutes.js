const express = require('express');
const router = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const peopleController = require('../controllers/peopleController');
const { requireCsrf } = require('../bridge/security');

router.get('/', asyncHandler(peopleController.listPeople));
router.post('/invitations', requireCsrf, asyncHandler(peopleController.createInvitation));
router.delete('/invitations/:id', requireCsrf, asyncHandler(peopleController.invalidateInvitation));

module.exports = router;
