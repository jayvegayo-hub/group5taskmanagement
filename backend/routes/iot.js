const express = require('express');
const IoTController = require('../controllers/IoTController');

const router = express.Router();

// IoT device management routes
router.post('/devices', IoTController.registerDevice);
router.get('/devices', IoTController.getUserDevices);
router.get('/devices/:deviceId', IoTController.getDeviceData);
router.put('/devices/:deviceId', IoTController.updateDevice);
router.delete('/devices/:deviceId', IoTController.unregisterDevice);

// IoT task integration routes
router.post('/devices/:deviceId/task/:taskId/reminder', IoTController.triggerReminder);
router.post('/devices/:deviceId/command', IoTController.sendCommand);

module.exports = router;
