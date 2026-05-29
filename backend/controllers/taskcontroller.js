const Task = require('../models/Task');
const MLEngine = require('../ml/MLEngine');
const IoTManager = require('../iot/IoTManager');

/**
 * Task Controller
 * Handles all task-related operations
 */
class TaskController {
  /**
   * Create a new task
   */
  static async createTask(req, res) {
    try {
      const { title, description, priority, category, dueDate, estimatedTime, complexity, urgency, importance } = req.body;

      // Validate required fields
      if (!title) {
        return res.status(400).json({
          success: false,
          message: 'Task title is required',
        });
      }

      // Create task
      let task = await Task.create({
        userId: req.userId,
        title,
        description,
        priority: priority || 'medium',
        category: category || 'other',
        dueDate,
        estimatedTime: estimatedTime || 60,
        complexity: complexity || 5,
        urgency: urgency || 5,
        importance: importance || 5,
      });

      // Get ML predictions
      const priorityPrediction = await MLEngine.predictTaskPriority(task, []);
      const timePrediction = await MLEngine.estimateCompletionTime(task, req.userId);
      const successProbability = await MLEngine.calculateSuccessProbability(task, req.userId);

      // Update task with ML predictions
      task = await Task.findByIdAndUpdate(
        task._id,
        {
          mlPredictions: {
            predictedCompletionTime: timePrediction.estimatedTime,
            recommendedPriority: priorityPrediction.priority,
            successProbability,
            lastPredictionUpdate: new Date(),
          },
        },
        { new: true }
      );

      return res.status(201).json({
        success: true,
        message: 'Task created successfully',
        task,
        mlInsights: {
          priority: priorityPrediction,
          estimatedTime: timePrediction,
          successProbability,
        },
      });
    } catch (error) {
      console.error('Create task error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Get all user tasks with filters
   */
  static async getTasks(req, res) {
    try {
      const { status, priority, category, sortBy } = req.query;
      const filters = { userId: req.userId };

      if (status) filters.status = status;
      if (priority) filters.priority = priority;
      if (category) filters.category = category;

      let query = Task.find(filters);

      // Sorting
      if (sortBy === 'dueDate') {
        query = query.sort({ dueDate: 1 });
      } else if (sortBy === 'priority') {
        query = query.sort({ priority: 1 });
      } else if (sortBy === 'created') {
        query = query.sort({ createdAt: -1 });
      } else {
        query = query.sort({ priority: 1, dueDate: 1 });
      }

      const tasks = await query.populate('userId', 'name email');

      return res.status(200).json({
        success: true,
        count: tasks.length,
        tasks,
      });
    } catch (error) {
      console.error('Get tasks error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Get single task with details
   */
  static async getTaskById(req, res) {
    try {
      const task = await Task.findOne({
        _id: req.params.id,
        userId: req.userId,
      }).populate('userId', 'name email');

      if (!task) {
        return res.status(404).json({
          success: false,
          message: 'Task not found',
        });
      }

      return res.status(200).json({
        success: true,
        task,
      });
    } catch (error) {
      console.error('Get task error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Update task
   */
  static async updateTask(req, res) {
    try {
      const { title, description, status, priority, dueDate, actualTime, complexity, urgency, importance } = req.body;

      let task = await Task.findOne({
        _id: req.params.id,
        userId: req.userId,
      });

      if (!task) {
        return res.status(404).json({
          success: false,
          message: 'Task not found',
        });
      }

      // Update fields
      if (title) task.title = title;
      if (description) task.description = description;
      if (status) {
        task.status = status;
        if (status === 'completed') {
          task.completedAt = new Date();
        }
        if (status === 'in_progress' && !task.startedAt) {
          task.startedAt = new Date();
        }
      }
      if (priority) task.priority = priority;
      if (dueDate) task.dueDate = dueDate;
      if (actualTime !== undefined) task.actualTime = actualTime;
      if (complexity) task.complexity = complexity;
      if (urgency) task.urgency = urgency;
      if (importance) task.importance = importance;

      task.updatedAt = new Date();
      await task.save();

      // Recalculate ML predictions if needed
      if (actualTime !== undefined) {
        const priorityPrediction = await MLEngine.predictTaskPriority(task, []);
        const successProbability = await MLEngine.calculateSuccessProbability(task, req.userId);

        task = await Task.findByIdAndUpdate(
          task._id,
          {
            mlPredictions: {
              ...task.mlPredictions,
              recommendedPriority: priorityPrediction.priority,
              successProbability,
              lastPredictionUpdate: new Date(),
            },
          },
          { new: true }
        );
      }

      return res.status(200).json({
        success: true,
        message: 'Task updated successfully',
        task,
      });
    } catch (error) {
      console.error('Update task error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Delete task
   */
  static async deleteTask(req, res) {
    try {
      const task = await Task.findOneAndDelete({
        _id: req.params.id,
        userId: req.userId,
      });

      if (!task) {
        return res.status(404).json({
          success: false,
          message: 'Task not found',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Task deleted successfully',
      });
    } catch (error) {
      console.error('Delete task error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Get ML recommendations for next task
   */
  static async getRecommendations(req, res) {
    try {
      const recommendation = await MLEngine.recommendNextTask(req.userId);
      const insights = await MLEngine.generateWorkInsights(req.userId);

      return res.status(200).json({
        success: true,
        recommendation,
        insights,
      });
    } catch (error) {
      console.error('Get recommendations error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Detect work anomalies
   */
  static async detectAnomalies(req, res) {
    try {
      const anomalies = await MLEngine.detectAnomalies(req.userId);

      return res.status(200).json({
        success: true,
        ...anomalies,
      });
    } catch (error) {
      console.error('Detect anomalies error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /**
   * Get task analytics
   */
  static async getAnalytics(req, res) {
    try {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const tasks = await Task.find({
        userId: req.userId,
        createdAt: { $gte: thirtyDaysAgo },
      });

      const completedTasks = tasks.filter(t => t.status === 'completed').length;
      const completionRate = ((completedTasks / tasks.length) * 100).toFixed(2);

      const analytics = {
        totalTasks: tasks.length,
        completedTasks,
        completionRate: parseFloat(completionRate),
        averageTimeSpent: tasks.reduce((acc, t) => acc + (t.actualTime || 0), 0) / completedTasks || 0,
        tasksByCategory: {},
        tasksByPriority: {},
        tasksByStatus: {},
      };

      // Aggregate by category, priority, status
      tasks.forEach(task => {
        analytics.tasksByCategory[task.category] = (analytics.tasksByCategory[task.category] || 0) + 1;
        analytics.tasksByPriority[task.priority] = (analytics.tasksByPriority[task.priority] || 0) + 1;
        analytics.tasksByStatus[task.status] = (analytics.tasksByStatus[task.status] || 0) + 1;
      });

      return res.status(200).json({
        success: true,
        analytics,
      });
    } catch (error) {
      console.error('Get analytics error:', error);
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}

module.exports = TaskController;
