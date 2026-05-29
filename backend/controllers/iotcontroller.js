const IoTManager = require('../iot/IoTManager');
const IoTDevice = require('../models/IoTDevice');

/**
 * IoT Controller
 * Handles IoT device management and sensor integration
 */
class IoTController {
  /**
   * Register new IoT device
   */
  static async registerDevice(req, res) {
    try {
      const { deviceName, deviceType, deviceId, capabilities, dataRefreshRate } = req.body;

      if (!deviceName || !deviceType || !deviceId) {
        return res.status(400).json({
          success: false,
          message: 'Device name, type, and ID are required',
        });
      }

      const device = await IoTManager.registerDevice(req.userId, {
        deviceName,
        deviceType,
        deviceId,
        apiKey: require('crypto').randomBytes(16).toString('hex'),
        capabilities: capabilities || [],
        dataRefreshRate: dataRefreshRate || 300,
      });

      return res.status(201).json({
        success: true,
        message: 'Device registered successfully',
        device,
      });
    } catch (error) {
      console.error('Register device error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Get all user devices
   */
  static async getUserDevices(req, res) {
    try {
      const devices = await IoTManager.getUserDevices(req.userId);

      return res.status(200).json({
        success: true,
        count: devices.length,
        devices,
      });
    } catch (error) {
      console.error('Get user devices error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Get device sensor data
   */
  static async getDeviceData(req, res) {
    try {
      const { deviceId } = req.params;
      const { timeRange } = req.query;

      const data = await IoTManager.getDeviceSensorData(req.userId, deviceId, timeRange);

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      console.error('Get device data error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Update device settings
   */
  static async updateDevice(req, res) {
    try {
      const { deviceId } = req.params;
      const { dataRefreshRate, alertThresholds, status } = req.body;

      const device = await IoTDevice.findOneAndUpdate(
        { deviceId, userId: req.userId },
        {
          dataRefreshRate: dataRefreshRate || undefined,
          alertThresholds: alertThresholds || undefined,
          status: status || undefined,
        },
        { new: true }
      );

      if (!device) {
        return res.status(404).json({
          success: false,
          message: 'Device not found',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Device updated successfully',
        device,
      });
    } catch (error) {
      console.error('Update device error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Unregister device
   */
  static async unregisterDevice(req, res) {
    try {
      const { deviceId } = req.params;

      const device = await IoTManager.unregisterDevice(req.userId, deviceId);

      if (!device) {
        return res.status(404).json({
          success: false,
          message: 'Device not found',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Device unregistered successfully',
      });
    } catch (error) {
      console.error('Unregister device error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Trigger device reminder for task
   */
  static async triggerReminder(req, res) {
    try {
      const { deviceId, taskId } = req.params;

      const result = await IoTManager.triggerDeviceReminder(req.userId, taskId, deviceId);

      return res.status(200).json({
        success: true,
        message: 'Reminder triggered successfully',
        result,
      });
    } catch (error) {
      console.error('Trigger reminder error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Send command to device
   */
  static async sendCommand(req, res) {
    try {
      const { deviceId } = req.params;
      const { command, parameters } = req.body;

      const result = await IoTManager.publishToDevice(req.userId, deviceId, {
        command,
        parameters,
      });

      return res.status(200).json({
        success: true,
        message: 'Command sent successfully',
        result,
      });
    } catch (error) {
      console.error('Send command error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}

module.exports = IoTController;
