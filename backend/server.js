require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const { createServer } = require('http');
const { Server } = require('socket.io');

// Import routes
const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const iotRoutes = require('./routes/iot');

// Import middleware
const { authMiddleware, errorMiddleware, loggingMiddleware } = require('./middleware');

// Initialize app
const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(loggingMiddleware);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// Database Connection
mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/task-manager')
  .then(() => {
    console.log('✓ MongoDB connected');
  })
  .catch(err => {
    console.error('✗ MongoDB connection error:', err);
    process.exit(1);
  });

// Health check route
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date(),
  });
});

// Public API routes
app.use('/api/auth', authRoutes);

// Protected API routes (require authentication)
app.use('/api/tasks', authMiddleware, taskRoutes);
app.use('/api/iot', authMiddleware, iotRoutes);

// Socket.IO for real-time features
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) {
    return next(new Error('Authentication required'));
  }
  // Verify token here if needed
  next();
});

io.on('connection', socket => {
  console.log(`User connected: ${socket.id}`);

  // Real-time task updates
  socket.on('task:created', data => {
    socket.broadcast.emit('task:created', data);
  });

  socket.on('task:updated', data => {
    socket.broadcast.emit('task:updated', data);
  });

  socket.on('task:deleted', data => {
    socket.broadcast.emit('task:deleted', data);
  });

  // IoT device events
  socket.on('iot:sensor-data', data => {
    socket.broadcast.emit('iot:sensor-data', data);
  });

  socket.on('iot:device-connected', data => {
    socket.broadcast.emit('iot:device-connected', data);
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

// Error handling
app.use(errorMiddleware);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`\n🚀 Task Management Server running on port ${PORT}`);
  console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`\n📝 API Endpoints:`);
  console.log(`   POST   /api/auth/register`);
  console.log(`   POST   /api/auth/login`);
  console.log(`   GET    /api/auth/profile`);
  console.log(`   POST   /api/tasks`);
  console.log(`   GET    /api/tasks`);
  console.log(`   GET    /api/tasks/:id`);
  console.log(`   PUT    /api/tasks/:id`);
  console.log(`   DELETE /api/tasks/:id`);
  console.log(`   GET    /api/tasks/recommendations`);
  console.log(`   GET    /api/tasks/analytics`);
  console.log(`   GET    /api/tasks/anomalies`);
  console.log(`   POST   /api/iot/devices`);
  console.log(`   GET    /api/iot/devices`);
  console.log(`   GET    /api/iot/devices/:deviceId`);
  console.log(`\n`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});

module.exports = { app, server, io };
