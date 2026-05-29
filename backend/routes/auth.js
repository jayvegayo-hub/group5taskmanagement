const express = require('express');
const AuthController = require('../controllers/AuthController');

const router = express.Router();

// Public routes
router.post('/register', AuthController.register);
router.post('/login', AuthController.login);

// Protected routes (require auth middleware)
router.get('/profile', (req, res, next) => {
  // Auth middleware applied at app level
  AuthController.getProfile(req, res);
});

router.put('/profile', AuthController.updateProfile);
router.post('/logout', AuthController.logout);

module.exports = router;
