const express = require('express');
const TaskController = require('../controllers/TaskController');

const router = express.Router();

// All task routes require authentication
router.post('/', TaskController.createTask);
router.get('/', TaskController.getTasks);
router.get('/analytics', TaskController.getAnalytics);
router.get('/recommendations', TaskController.getRecommendations);
router.get('/anomalies', TaskController.detectAnomalies);

router.get('/:id', TaskController.getTaskById);
router.put('/:id', TaskController.updateTask);
router.delete('/:id', TaskController.deleteTask);

module.exports = router;
