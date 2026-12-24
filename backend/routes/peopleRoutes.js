const express = require('express');
const router = express.Router();
const peopleController = require('../controllers/peopleController');

router.get('/', peopleController.listPeople);
router.post('/invitations', peopleController.createInvitation);
router.delete('/invitations/:id', peopleController.invalidateInvitation);

module.exports = router;
