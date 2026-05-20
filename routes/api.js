// routes/api.js

const express = require('express');
const multer = require('multer');
const { handlePdfUpload, handleChatMessage } = require('../controllers/chatController');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post('/upload', upload.single('pdf'), handlePdfUpload);
router.post('/chat', handleChatMessage);

module.exports = router;