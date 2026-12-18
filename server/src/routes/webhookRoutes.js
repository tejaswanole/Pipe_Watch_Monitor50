const express = require('express');
const verifyGithubSignature = require('../middleware/verifyGithubSignature');
const asyncHandler = require('../utils/asyncHandler');
const { handleGithubWebhook } = require('../controllers/webhookController');

const router = express.Router();

router.post('/github', verifyGithubSignature, asyncHandler(handleGithubWebhook));

module.exports = router;
