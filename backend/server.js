/**
 * Sentinel-X Digital Twin Smart City
 * Main Server Entry Point
 *
 * A comprehensive AI-powered digital twin platform for smart city management
 * featuring traffic control, emergency response, and IoT integration.
 */

const path = require('path');
const http = require('http');

// Load configuration first
const config = require('./lib/config');
config.load();

// Check port availability BEFORE initializing modules
const net = require('net');
const PORT = config.get('server.port', 3000);

function checkPort(host, port) {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.once('error', () => resolve(false));
        server.once('listening', () => {
            server.close();
            resolve(true);
        });
        server.listen(port, host);
    });
}

async function ensurePortAvailable() {
    const available = await checkPort('0.0.0.0', PORT);
    if (!available) {
        console.error(`\n❌ Port ${PORT} is already in use!`);
        console.error(`   Stop the existing process or use: PORT=3001 npm start\n`);
        process.exit(1);
    }
}

// Initialize logger
const logger = require('./lib/logger');
logger.initialize();

// Import modules
const express = require('express');
const httpServer = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

// Import our modules
const { JunctionManager } = require('./modules/junctions/manager');
const { TelemetrySimulator } = require('./modules/telemetry');
const { IncidentManager } = require('./modules/incidents');
const { WeatherSystem } = require('./modules/weather');
const { SnapshotService } = require('./modules/system');
const { MqttBrokerIntegration } = require('./modules/mqtt');
const { AiDecisionEngine } = require('./modules/ai');

// Import routes
const { router: apiRouter } = require('./routes/api');
const { setupSocketHandlers } = require('./routes/socket');

// Import database
const db = require('./lib/database');

const log = logger.module('Server');

// ═══════════════════════════════════════════════════════════════════
// SERVER INITIALIZATION
// ═══════════════════════════════════════════════════════════════════

const app = express();
const server = httpServer.createServer(app);

// Socket.IO with CORS
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ═══════════════════════════════════════════════════════════════════
// MODULE INITIALIZATION
// ═══════════════════════════════════════════════════════════════════

// Initialize database
db.initialize();

// Initialize junction runtime manager
const junctionManager = new JunctionManager({ primaryJunctionId: 'J1' });
junctionManager.registerInitial(config.get('junctions.initial', ['J1']));
const primaryJunction = junctionManager.getPrimary();
const trafficController = primaryJunction.trafficController;
const emergencyDispatcher = primaryJunction.emergencyDispatcher;
const vehicleSimulator = primaryJunction.vehicleSimulator;

// Initialize global modules
const telemetrySimulator = new TelemetrySimulator();
const incidentManager = new IncidentManager();
const weatherSystem = new WeatherSystem();

const aiDecisionEngine = new AiDecisionEngine({
    junctionManager,
    telemetrySimulator,
    incidentManager,
    weatherSystem
});

// Initialize snapshot service
const snapshotService = new SnapshotService({
    trafficController,
    emergencyDispatcher,
    weatherSystem,
    vehicleSimulator,
    telemetrySimulator,
    incidentManager,
    serverStartTime: Date.now()
});

const mqttIntegration = new MqttBrokerIntegration({
    telemetrySimulator,
    getSnapshot: () => snapshotService.getSnapshot()
});

// Backward-compatible traffic-controller map for older helpers.
const junctions = junctionManager.controllers;

// ═══════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

/**
 * Dispatch emergency vehicle
 */
function dispatchEmergency(type, route, eta = 15, junctionId = junctionManager.primaryJunctionId) {
    const result = junctionManager.dispatchEmergency(junctionId, type, route, eta);

    // Add incident
    if (result) {
        incidentManager.addIncident(type === 'ambulance' ? 'medical' : type === 'fire' ? 'fire' : 'police', {
            junctionId
        });
    }

    return result;
}

/**
 * Cancel emergency
 */
function cancelEmergency(junctionId = junctionManager.primaryJunctionId) {
    return junctionManager.cancelEmergency(junctionId);
}

/**
 * Recover all systems
 */
function recover() {
    // Clear anomalies
    incidentManager.clearAnomalies();

    // Reset all registered junctions
    junctionManager.recoverAll();

    // Trigger AI Emergency Recovery Boost (Case 50)
    aiDecisionEngine.triggerRecoveryBoost(300);

    log.info('Systems recovered');
}

/**
 * Main simulation tick
 */
function simulationTick() {
    const deltaSeconds = 1; // 1 second per tick

    // Update every registered junction with independent controllers/dispatchers
    const weatherEffects = weatherSystem.getEffectValues();
    junctionManager.updateAll(deltaSeconds, weatherEffects);

    // Update telemetry simulation
    telemetrySimulator.updateSimulation(deltaSeconds);

    // Update weather
    weatherSystem.update(deltaSeconds);

    // Update AI Decision Engine
    aiDecisionEngine.update(deltaSeconds);

    // Decay anomaly levels
    incidentManager.decayAnomalies(0.965);

    // Check for random incidents (if enabled)
    if (config.get('simulation.randomEvents', false)) {
        if (Math.random() < 0.001) { // 0.1% chance per tick
            const types = ['traffic', 'gas', 'network'];
            const randomType = types[Math.floor(Math.random() * types.length)];
            incidentManager.addIncident(randomType);
        }

        // Check for accident based on weather
        if (weatherSystem.shouldAccidentOccur() && Math.random() < 0.3) {
            incidentManager.addIncident('accident', {
                severity: 'critical',
                title: 'Weather-Related Incident',
                message: 'Accident probability increased due to weather conditions.'
            });
        }
    }
}

// ═══════════════════════════════════════════════════════════════════
// ROUTES AND MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════

// Make modules available to routes
app.locals.getSnapshot = () => ({
    ...snapshotService.getSnapshot(),
    primaryJunctionId: junctionManager.primaryJunctionId,
    junctions: junctionManager.getAllStatistics(),
    mqtt: mqttIntegration.getState()
});
app.locals.junctionManager = junctionManager;
app.locals.junctions = junctions;
app.locals.telemetry = telemetrySimulator;
app.locals.incidents = incidentManager;
app.locals.emergency = emergencyDispatcher;
app.locals.vehicleSimulator = vehicleSimulator;
app.locals.weather = weatherSystem;
app.locals.mqtt = mqttIntegration;
app.locals.dispatchEmergency = dispatchEmergency;
app.locals.cancelEmergency = cancelEmergency;
app.locals.recover = recover;

// API routes
app.use('/api', apiRouter);

// Error handler (must be after routes)
app.use((err, req, res, next) => {
    if (err) {
        console.error('[Server Error]', err.message);
        return res.status(500).json({ error: err.message || 'Internal server error' });
    }
    next();
});

// ═══════════════════════════════════════════════════════════════════
// SOCKET.IO
// ═══════════════════════════════════════════════════════════════════

const socketResult = setupSocketHandlers(io, {
    junctionManager,
    junctions,
    telemetry: telemetrySimulator,
    incidents: incidentManager,
    emergency: emergencyDispatcher,
    vehicleSimulator,
    weather: weatherSystem,
    getSnapshot: app.locals.getSnapshot,
    dispatchEmergency,
    recover,
    cancelEmergency
});
const broadcastTimerHandle = socketResult?.broadcastTimer;

// ═══════════════════════════════════════════════════════════════════
// STARTUP
// ═══════════════════════════════════════════════════════════════════

const HOST = config.get('server.host', '0.0.0.0');
const TICK_RATE = config.get('simulation.tickRate', 1000);

// Timer handles for cleanup
let simulationTimerHandle = null;
let isShuttingDown = false;

/**
 * Graceful shutdown sequence
 */
function gracefulShutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    log.info(`${signal} received, initiating graceful shutdown...`);

    // Stop simulation timer
    if (simulationTimerHandle) {
        clearInterval(simulationTimerHandle);
        simulationTimerHandle = null;
        log.info('Simulation timer stopped');
    }

    // Stop Socket.IO broadcast timer
    if (broadcastTimerHandle) {
        clearInterval(broadcastTimerHandle);
        log.info('Socket.IO broadcast timer stopped');
    }

    // Stop MQTT integration
    mqttIntegration.stop();

    // Disconnect all Socket.IO clients
    io.disconnectSockets(true);

    // Close database connection
    db.close();

    // Close HTTP server
    server.close(() => {
        log.info('Server closed');
        process.exit(0);
    });

    // Force exit after timeout
    setTimeout(() => {
        log.warn('Forced exit after timeout');
        process.exit(1);
    }, 5000);
}

// Register shutdown handlers
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Register exception handlers
process.on('uncaughtException', (error) => {
    console.error('[FATAL] Uncaught Exception:', error);
    log.error('Uncaught Exception', { error: error.message, stack: error.stack });
    gracefulShutdown('uncaughtException');
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('[FATAL] Unhandled Rejection:', reason);
    log.error('Unhandled Rejection', { reason: String(reason) });
    gracefulShutdown('unhandledRejection');
});

// Start server (with port availability check)
async function startServer() {
    await ensurePortAvailable();

    server.listen(PORT, HOST, () => {
        log.info(`Sentinel-X Digital Twin ready at http://localhost:${PORT}`);
        log.info('Modules initialized:', {
            junctions: junctionManager.getAllStatistics().map(j => j.id),
            primaryJunction: junctionManager.primaryJunctionId,
            emergency: 'per-junction',
            vehicles: 'per-junction',
            telemetry: 'simulation',
            weather: weatherSystem.getState().type,
            mqtt: mqttIntegration.getState(),
            database: db.initialized ? 'sqlite' : 'none'
        });

        mqttIntegration.start();

        // Start simulation loop and store timer handle
        simulationTimerHandle = setInterval(simulationTick, TICK_RATE);
        log.info(`Simulation tick rate: ${TICK_RATE}ms`);
    });
}

// Handle server errors
server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
        console.error(`\n❌ Port ${PORT} is already in use!`);
        console.error(`   Stop the existing process or use: PORT=3001 npm start\n`);
        process.exit(1);
    }
    console.error('[Server Error]', error);
    process.exit(1);
});

startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
});

module.exports = { app, server, io };
