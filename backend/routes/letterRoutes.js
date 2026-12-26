const express = require('express');
const router = express.Router();
const asyncHandler = require('../utils/asyncHandler');
const letterController = require('../controllers/letterController');
const { requireCsrf } = require('../bridge/security');

router.get('/home', asyncHandler(letterController.getHome));
router.get('/', asyncHandler(letterController.listLetters));
router.post('/', requireCsrf, asyncHandler(letterController.createLetter));
router.post('/media', requireCsrf, asyncHandler(letterController.uploadMedia));
router.get('/draft', asyncHandler(letterController.getDraft));
router.put('/draft', requireCsrf, asyncHandler(letterController.upsertDraft));
router.delete('/draft', requireCsrf, asyncHandler(letterController.deleteDraft));
router.get('/:id', asyncHandler(letterController.getLetter));
router.put('/:id', requireCsrf, asyncHandler(letterController.updateLetter));
router.get('/:id/edits', asyncHandler(letterController.getEdits));
router.delete('/:id/edits', requireCsrf, asyncHandler(letterController.deleteEdits));

module.exports = router;
