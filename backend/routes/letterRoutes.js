const express = require('express');
const router = express.Router();
const letterController = require('../controllers/letterController');

router.get('/home', letterController.getHome);
router.get('/', letterController.listLetters);
router.post('/', letterController.createLetter);
router.post('/media', letterController.uploadMedia);
router.get('/:id', letterController.getLetter);
router.put('/:id', letterController.updateLetter);
router.get('/:id/edits', letterController.getEdits);
router.delete('/:id/edits', letterController.deleteEdits);

module.exports = router;
