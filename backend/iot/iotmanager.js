const mqtt = require('mqtt');
const axios = require('axios');
const IoTDevice = require('../models/IoTDevice');
const Task = require('../models/Task');

/**
 * IoT Integration Manager
 * Handles MQTT connections, sensor data, device management
 */
class IoTManager {
  constructor() {
    this.mqttClients = new Map();
    this.deviceConnections = new Map();
    this.sensorDataBuffer = new Map();
  }

  /**
   * Initialize MQTT connection for a user
   */
  async initializeMQTTConnection(userId, brokerUrl = process.env.IOT_MQTT_BROKER) {
    try {
      if (this.mqttClients.has(userId)) {
        return this.mqttClients.get(userId);
      }

      const options = {
        clientId: `task-manager-${userId}`,
        username: process.env.MQTT_USERNAME || 'admin',
        password: process.env.MQTT_PASSWORD || 'password',
        reconnectPeriod: 1000,
        connectTimeout: 30 * 1000,
      };

      const client = mqtt.connect(brokerUrl, options);

      client.on('connect', () => {
        console.log(`MQTT connected for user ${userId}`);
        this.subscribeToUserDevices(userId, client);
      });

      client.on('message', (topic, message) => {
        this.handleSensorData(userId, topic, message);
      });

      client.on('error', error => {
        console.error(`MQTT error for user ${userId}:`, error);
      });

      this.mqttClients.set(userId, client);
      return client;
    } catch (error) {
      console.error('Error initializing MQTT connection:', error);
      throw error;
    }
  }

  /**
   * Subscribe to device topics for a user
   */
  async subscribeToUserDevices(userId, mqttClient) {
    try {
      const devices = await IoTDevice.find({ userId, status: 'active' });

      devices.forEach(device => {
        const topic = `task-manager/${userId}/device/${device.deviceId}/#`;
        mqttClient.subscribe(topic);
        console.log(`Subscribed to ${topic}`);
      });
    } catch (error) {
      console.error('Error subscribing to devices:', error);
    }
  }

  /**
   * Handle incoming sensor data from IoT devices
   */
  async handleSensorData(userId, topic, message) {
    try {
      const data = JSON.parse(message.toString());
      const topicParts = topic.split('/');
      const deviceId = topicParts[3];
      const dataType = topicParts[4];

      // Store data in buffer
      if (!this.sensorDataBuffer.has(userId)) {
        this.sensorDataBuffer.set(userId, []);
      }

      this.sensorDataBuffer.get(userId).push({
        deviceId,
        dataType,
        data,
        timestamp: new Date(),
      });

      // Update device in database
      await IoTDevice.findOneAndUpdate(
        { deviceId, userId },
        {
          sensorData: data,
          lastSeen: new Date(),
          status: 'active',
        },
        { new: true }
      );

      // Process data if meets conditions
      await this.processSensorData(userId, deviceId, dataType, data);
    } catch (error) {
      console.error('Error handling sensor data:', error);
    }
  }

  /**
   * Process and analyze sensor data
   */
  async processSensorData(userId, deviceId, dataType, data) {
    try {
      // Example: High activity detection
      if (dataType === 'activity' && data.intensity > 80) {
        // User is very active - suggest breaking down complex tasks
        const complexTasks = await Task.find({
          userId,
          status: 'todo',
          complexity: { $gte: 7 },
        }).limit(3);

        if (complexTasks.length > 0) {
          // Could trigger notification
          console.log('High activity detected - suggesting task breakdown');
        }
      }

      // Example: Rest detection
      if (dataType === 'movement' && data.stillness_minutes > 60) {
        // User hasn't moved in over an hour - send break reminder
        console.log('Sending break reminder to user', userId);
      }

      // Example: Temperature/environment optimal
      if (dataType === 'environment' && data.temperature >= 20 && data.temperature <= 24) {
        // Optimal work environment
        const inProgressTasks = await Task.find({
          userId,
          status: 'in_progress',
        }).countDocuments();

        if (inProgressTasks === 0) {
          console.log('Optimal environment - recommend starting focused work');
        }
      }
    } catch (error) {
      console.error('Error processing sensor data:', error);
    }
  }

  /**
   * Publish command to IoT device
   */
  async publishToDevice(userId, deviceId, command) {
    try {
      const client = this.mqttClients.get(userId);
      if (!client) {
        throw new Error('MQTT client not initialized for user');
      }

      const topic = `task-manager/${userId}/device/${deviceId}/command`;
      const message = JSON.stringify(command);

      return new Promise((resolve, reject) => {
        client.publish(topic, message, { qos: 1 }, error => {
          if (error) reject(error);
          else resolve({ sent: true, topic, timestamp: new Date() });
        });
      });
    } catch (error) {
      console.error('Error publishing to device:', error);
      throw error;
    }
  }

  /**
   * Register a new IoT device
   */
  async registerDevice(userId, deviceData) {
    try {
      const device = await IoTDevice.create({
        userId,
        ...deviceData,
      });

      // Subscribe to device if MQTT is active
      const client = this.mqttClients.get(userId);
      if (client) {
        const topic = `task-manager/${userId}/device/${device.deviceId}/#`;
        client.subscribe(topic);
      }

      return device;
    } catch (error) {
      console.error('Error registering device:', error);
      throw error;
    }
  }

  /**
   * Unregister IoT device
   */
  async unregisterDevice(userId, deviceId) {
    try {
      const device = await IoTDevice.findOneAndUpdate(
        { deviceId, userId },
        { status: 'inactive' },
        { new: true }
      );

      const client = this.mqttClients.get(userId);
      if (client) {
        const topic = `task-manager/${userId}/device/${deviceId}/#`;
        client.unsubscribe(topic);
      }

      return device;
    } catch (error) {
      console.error('Error unregistering device:', error);
      throw error;
    }
  }

  /**
   * Get aggregated sensor data
   */
  async getDeviceSensorData(userId, deviceId, timeRange = '24h') {
    try {
      const device = await IoTDevice.findOne({ userId, deviceId });
      if (!device) throw new Error('Device not found');

      return {
        deviceId,
        deviceName: device.deviceName,
        deviceType: device.deviceType,
        currentData: device.sensorData,
        lastUpdate: device.lastSeen,
        capabilities: device.capabilities,
        status: device.status,
      };
    } catch (error) {
      console.error('Error getting sensor data:', error);
      throw error;
    }
  }

  /**
   * Trigger device reminder for task
   */
  async triggerDeviceReminder(userId, taskId, deviceId) {
    try {
      const task = await Task.findById(taskId);
      const device = await IoTDevice.findOne({ userId, deviceId });

      if (!task || !device) {
        throw new Error('Task or device not found');
      }

      const reminder = {
        type: 'task_reminder',
        taskTitle: task.title,
        taskId: taskId.toString(),
        priority: task.priority,
        dueDate: task.dueDate,
        timestamp: new Date(),
      };

      // Send via MQTT
      await this.publishToDevice(userId, deviceId, reminder);

      // Record in task
      task.iotContext.deviceReminders.push({
        deviceId,
        sentAt: new Date(),
        acknowledged: false,
      });

      await task.save();

      return { success: true, reminder };
    } catch (error) {
      console.error('Error triggering device reminder:', error);
      throw error;
    }
  }

  /**
   * Get all active devices for user
   */
  async getUserDevices(userId) {
    try {
      const devices = await IoTDevice.find({ userId, status: 'active' }).select('-apiKey');
      return devices;
    } catch (error) {
      console.error('Error getting user devices:', error);
      throw error;
    }
  }

  /**
   * Disconnect MQTT for user
   */
  async disconnectUser(userId) {
    try {
      const client = this.mqttClients.get(userId);
      if (client) {
        client.end();
        this.mqttClients.delete(userId);
      }

      this.sensorDataBuffer.delete(userId);
      console.log(`MQTT disconnected for user ${userId}`);
    } catch (error) {
      console.error('Error disconnecting user:', error);
    }
  }
}

module.exports = new IoTManager();
