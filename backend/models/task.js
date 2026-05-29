const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Please provide a task title'],
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      maxlength: 2000,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'review', 'completed', 'blocked'],
      default: 'todo',
    },
    category: {
      type: String,
      enum: ['work', 'personal', 'health', 'learning', 'other'],
      default: 'other',
    },
    dueDate: Date,
    estimatedTime: {
      // Estimated time in minutes
      type: Number,
      default: 60,
    },
    actualTime: {
      // Actual time spent in minutes
      type: Number,
      default: 0,
    },
    tags: [String],
    subtasks: [
      {
        title: String,
        completed: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    dependencies: [
      {
        taskId: mongoose.Schema.Types.ObjectId,
        type: { type: String, enum: ['blocks', 'blocked_by', 'related_to'] },
      },
    ],
    urgency: {
      type: Number,
      min: 0,
      max: 10,
      default: 5,
    },
    importance: {
      type: Number,
      min: 0,
      max: 10,
      default: 5,
    },
    complexity: {
      type: Number,
      min: 0,
      max: 10,
      default: 5,
    },
    // ML-predicted values
    mlPredictions: {
      predictedCompletionTime: Number,
      recommendedPriority: String,
      anomalyFlag: { type: Boolean, default: false },
      successProbability: { type: Number, min: 0, max: 1 },
      lastPredictionUpdate: Date,
    },
    // IoT Integration
    iotContext: {
      sensorData: mongoose.Schema.Types.Mixed,
      environmentalFactors: mongoose.Schema.Types.Mixed,
      deviceReminders: [
        {
          deviceId: String,
          sentAt: Date,
          acknowledged: Boolean,
        },
      ],
    },
    assignments: [
      {
        userId: mongoose.Schema.Types.ObjectId,
        assignedAt: Date,
        status: String,
      },
    ],
    attachments: [
      {
        filename: String,
        url: String,
        uploadedAt: Date,
      },
    ],
    comments: [
      {
        userId: mongoose.Schema.Types.ObjectId,
        text: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    startedAt: Date,
    completedAt: Date,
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

// Indexes for performance
taskSchema.index({ userId: 1, status: 1 });
taskSchema.index({ userId: 1, dueDate: 1 });
taskSchema.index({ userId: 1, priority: 1 });
taskSchema.index({ dueDate: 1 });

module.exports = mongoose.model('Task', taskSchema);
