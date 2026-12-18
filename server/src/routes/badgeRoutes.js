const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { getRepoBadge } = require('../controllers/badgeController');

const router = express.Router();

router.get('/:owner/:repo.svg', asyncHandler(getRepoBadge));

module.exports = router;
