const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    metricsType: {
      type: String,
      enum: ['daily', 'weekly', 'monthly'],
      required: true,
    },
    taskMetrics: {
      totalTasks: Number,
      completedTasks: Number,
      blockedTasks: Number,
      inProgressTasks: Number,
      completionRate: Number, // percentage
      averageCompletionTime: Number, // in minutes
    },
    timeMetrics: {
      totalTimeSpent: Number, // in minutes
      timeByCategory: mongoose.Schema.Types.Mixed,
      timeByPriority: mongoose.Schema.Types.Mixed,
      peakProductivityHour: Number,
      averageDailyHours: Number,
    },
    performanceMetrics: {
      productivityScore: Number,
      onTimeDeliveryRate: Number,
      taskAccuracy: Number,
      priorityAdherence: Number,
    },
    iotMetrics: {
      deviceConnectivity: mongoose.Schema.Types.Mixed,
      sensorDataIntegration: Boolean,
      alertsTriggered: Number,
    },
    mlInsights: {
      predictedNextWeekTasks: Number,
      anomaliesDetected: Number,
      recommendedFocusArea: String,
      workPatternAnalysis: mongoose.Schema.Types.Mixed,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

analyticsSchema.index({ userId: 1, date: -1 });
analyticsSchema.index({ userId: 1, metricsType: 1, date: -1 });

module.exports = mongoose.model('Analytics', analyticsSchema);
