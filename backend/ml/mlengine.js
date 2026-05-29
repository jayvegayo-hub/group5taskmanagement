const stats = require('simple-statistics');
const Task = require('../models/Task');
const User = require('../models/User');

/**
 * ML Engine for Task Management
 * Handles: prioritization, time estimation, anomaly detection, recommendations
 */
class MLEngine {
  /**
   * Predict optimal task priority based on multiple factors
   */
  static async predictTaskPriority(taskData, userHistory = []) {
    const weights = {
      urgency: 0.3,
      importance: 0.3,
      complexity: 0.2,
      dueDate: 0.15,
      dependencies: 0.05,
    };

    let score = 0;

    // Normalize urgency (0-10)
    score += (taskData.urgency || 5) * weights.urgency;

    // Normalize importance (0-10)
    score += (taskData.importance || 5) * weights.importance;

    // Normalize complexity (higher complexity = lower immediate priority)
    score += (10 - (taskData.complexity || 5)) * weights.complexity;

    // Time urgency - tasks due soon get higher priority
    if (taskData.dueDate) {
      const daysUntilDue = Math.ceil((new Date(taskData.dueDate) - new Date()) / (1000 * 60 * 60 * 24));
      const timeUrgency = Math.max(0, Math.min(10, 10 - daysUntilDue / 2));
      score += timeUrgency * weights.dueDate;
    }

    // Has dependencies
    if (taskData.dependencies && taskData.dependencies.length > 0) {
      score += 2 * weights.dependencies;
    }

    const priorityMap = {
      critical: { min: 8, max: 10 },
      high: { min: 6, max: 7.9 },
      medium: { min: 4, max: 5.9 },
      low: { min: 0, max: 3.9 },
    };

    for (const [priority, range] of Object.entries(priorityMap)) {
      if (score >= range.min && score <= range.max) {
        return { priority, score: score.toFixed(2), confidence: 0.85 };
      }
    }

    return { priority: 'medium', score: score.toFixed(2), confidence: 0.75 };
  }

  /**
   * Estimate task completion time using historical user data
   */
  static async estimateCompletionTime(taskData, userId) {
    try {
      // Get user's historical tasks
      const userTasks = await Task.find({
        userId,
        completedAt: { $exists: true },
      }).select('complexity estimatedTime actualTime category priority');

      if (userTasks.length === 0) {
        // Default estimation based on complexity
        return this._defaultTimeEstimation(taskData);
      }

      // Calculate baseline from similar tasks
      const similarTasks = userTasks.filter(
        t =>
          t.category === taskData.category &&
          Math.abs(t.complexity - taskData.complexity) <= 2
      );

      if (similarTasks.length === 0) {
        return this._defaultTimeEstimation(taskData);
      }

      // Calculate average time for similar tasks
      const actualTimes = similarTasks
        .filter(t => t.actualTime > 0)
        .map(t => t.actualTime);

      if (actualTimes.length === 0) {
        return this._defaultTimeEstimation(taskData);
      }

      const avgTime = stats.mean(actualTimes);
      const stdDev = stats.standardDeviation(actualTimes);

      // Adjust based on complexity
      const complexityFactor = 1 + (taskData.complexity - 5) / 10;
      const estimatedTime = Math.round(avgTime * complexityFactor);

      return {
        estimatedTime,
        confidence: Math.min(0.95, 0.5 + (similarTasks.length / 50) * 0.45),
        baselineAverage: Math.round(avgTime),
        standardDeviation: Math.round(stdDev),
        method: 'historical_analysis',
      };
    } catch (error) {
      console.error('Error estimating completion time:', error);
      return this._defaultTimeEstimation(taskData);
    }
  }

  static _defaultTimeEstimation(taskData) {
    const baseTime = {
      low: 30,
      medium: 60,
      high: 120,
      critical: 180,
    };

    const complexityMultiplier = {
      1: 0.5,
      2: 0.6,
      3: 0.7,
      4: 0.8,
      5: 1,
      6: 1.2,
      7: 1.4,
      8: 1.6,
      9: 1.8,
      10: 2,
    };

    const base = baseTime[taskData.priority] || 60;
    const multiplier = complexityMultiplier[taskData.complexity] || 1;

    return {
      estimatedTime: Math.round(base * multiplier),
      confidence: 0.5,
      method: 'default_estimation',
    };
  }

  /**
   * Detect anomalies in work patterns
   */
  static async detectAnomalies(userId) {
    try {
      // Get last 30 days of analytics
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentTasks = await Task.find({
        userId,
        createdAt: { $gte: thirtyDaysAgo },
      });

      if (recentTasks.length < 5) {
        return { hasAnomalies: false, anomalies: [] };
      }

      const anomalies = [];
      const completionTimes = recentTasks
        .filter(t => t.actualTime > 0)
        .map(t => t.actualTime);

      if (completionTimes.length >= 3) {
        const mean = stats.mean(completionTimes);
        const stdDev = stats.standardDeviation(completionTimes);
        const threshold = mean + 2.5 * stdDev; // 2.5 sigma threshold

        const outliers = completionTimes.filter(t => t > threshold);
        if (outliers.length > 0) {
          anomalies.push({
            type: 'unusual_completion_times',
            description: `${outliers.length} tasks took significantly longer than usual`,
            severity: 'medium',
            data: outliers,
          });
        }
      }

      // Check for incomplete tasks trend
      const incompleteTasks = recentTasks.filter(t => t.status !== 'completed');
      const incompletionRate = incompleteTasks.length / recentTasks.length;

      if (incompletionRate > 0.6) {
        anomalies.push({
          type: 'high_incomplete_rate',
          description: `${(incompletionRate * 100).toFixed(1)}% of tasks are incomplete`,
          severity: 'high',
          rate: incompletionRate,
        });
      }

      return {
        hasAnomalies: anomalies.length > 0,
        anomalies,
        analysisDate: new Date(),
      };
    } catch (error) {
      console.error('Error detecting anomalies:', error);
      return { hasAnomalies: false, anomalies: [], error: error.message };
    }
  }

  /**
   * Recommend next task to work on
   */
  static async recommendNextTask(userId) {
    try {
      const inProgressTasks = await Task.find({
        userId,
        status: 'in_progress',
      }).sort({ priority: -1, dueDate: 1 });

      if (inProgressTasks.length > 0) {
        return {
          recommendation: 'complete_current',
          task: inProgressTasks[0],
          reason: 'Focus on completing current tasks',
        };
      }

      // Get high-priority incomplete tasks
      const nextTasks = await Task.find({
        userId,
        status: { $in: ['todo', 'review'] },
        priority: { $in: ['critical', 'high'] },
      })
        .sort({ priority: 1, dueDate: 1 })
        .limit(5);

      if (nextTasks.length > 0) {
        return {
          recommendation: 'high_priority_available',
          tasks: nextTasks,
          suggested: nextTasks[0],
          reason: 'High-priority tasks waiting for attention',
        };
      }

      // Get any pending task
      const pendingTasks = await Task.find({
        userId,
        status: 'todo',
      })
        .sort({ estimatedTime: 1 })
        .limit(1);

      return {
        recommendation: pendingTasks.length > 0 ? 'start_task' : 'no_tasks',
        task: pendingTasks[0] || null,
        reason: pendingTasks.length > 0 ? 'Start with easier tasks' : 'All tasks completed',
      };
    } catch (error) {
      console.error('Error recommending next task:', error);
      return { recommendation: 'error', error: error.message };
    }
  }

  /**
   * Calculate success probability for a task
   */
  static async calculateSuccessProbability(taskData, userId) {
    try {
      const user = await User.findById(userId);
      const userTasks = await Task.find({
        userId,
        completedAt: { $exists: true },
      });

      if (userTasks.length === 0) {
        return 0.5; // Default 50% if no history
      }

      // Calculate success rate
      const completedCount = userTasks.length;
      const baseSuccessRate = completedCount / (completedCount + 10); // Normalize

      // Adjust based on priority and complexity
      let adjustedProbability = baseSuccessRate;

      if (taskData.priority === 'low') adjustedProbability *= 1.1; // Lower priority, higher success
      if (taskData.priority === 'critical') adjustedProbability *= 0.9;

      adjustedProbability *= 1 - (taskData.complexity || 5) / 50;

      return Math.min(0.95, Math.max(0.1, adjustedProbability));
    } catch (error) {
      console.error('Error calculating success probability:', error);
      return 0.5;
    }
  }

  /**
   * Generate work insights for user
   */
  static async generateWorkInsights(userId) {
    try {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentTasks = await Task.find({
        userId,
        createdAt: { $gte: thirtyDaysAgo },
      });

      if (recentTasks.length === 0) {
        return { insights: [], recommendation: 'Get started by creating your first tasks' };
      }

      const insights = [];
      const completedTasks = recentTasks.filter(t => t.status === 'completed');
      const completionRate = (completedTasks.length / recentTasks.length * 100).toFixed(1);

      // Completion rate insight
      if (completionRate > 80) {
        insights.push({
          type: 'positive',
          message: `Excellent! You completed ${completionRate}% of your tasks this month.`,
        });
      } else if (completionRate < 40) {
        insights.push({
          type: 'concern',
          message: `Only ${completionRate}% completion rate. Consider prioritizing fewer tasks.`,
        });
      }

      // Category analysis
      const categoryStats = {};
      recentTasks.forEach(task => {
        if (!categoryStats[task.category]) {
          categoryStats[task.category] = { total: 0, completed: 0 };
        }
        categoryStats[task.category].total++;
        if (task.status === 'completed') {
          categoryStats[task.category].completed++;
        }
      });

      const bestCategory = Object.entries(categoryStats).sort(
        (a, b) => (b[1].completed / b[1].total) - (a[1].completed / a[1].total)
      )[0];

      if (bestCategory) {
        insights.push({
          type: 'info',
          message: `You're most productive with "${bestCategory[0]}" tasks.`,
        });
      }

      return {
        insights,
        completionRate: parseFloat(completionRate),
        categoryStats,
        recommendation: 'Focus on your strongest areas while improving weaker ones',
      };
    } catch (error) {
      console.error('Error generating insights:', error);
      return { insights: [], error: error.message };
    }
  }
}

module.exports = MLEngine;
