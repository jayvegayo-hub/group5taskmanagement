const mongoose = require('mongoose');

const iotDeviceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    deviceName: {
      type: String,
      required: true,
      trim: true,
    },
    deviceType: {
      type: String,
      enum: ['smartwatch', 'fitness_tracker', 'motion_sensor', 'temperature_sensor', 'light_sensor', 'smart_display', 'wearable', 'custom'],
      required: true,
    },
    deviceId: {
      type: String,
      unique: true,
      required: true,
    },
    apiKey: {
      type: String,
      required: true,
      select: false,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'error'],
      default: 'inactive',
    },
    lastSeen: Date,
    location: String,
    capabilities: [String], // ['heart_rate', 'steps', 'temperature', 'motion', etc.]
    sensorData: mongoose.Schema.Types.Mixed,
    dataRefreshRate: {
      // in seconds
      type: Number,
      default: 300,
    },
    alertThresholds: mongoose.Schema.Types.Mixed,
    isPublic: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

iotDeviceSchema.index({ userId: 1, deviceType: 1 });
iotDeviceSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model('IoTDevice', iotDeviceSchema);
