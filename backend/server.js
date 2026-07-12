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
const { TrafficController } = require('./modules/traffic');
const { EmergencyDispatcher } = require('./modules/emergency');
const { VehicleSimulator } = require('./modules/vehicles');
const { TelemetrySimulator } = require('./modules/telemetry');
const { IncidentManager } = require('./modules/incidents');
const { WeatherSystem } = require('./modules/weather');
const { SnapshotService } = require('./modules/system');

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

// Initialize all modules
const trafficController = new TrafficController('J1');
const emergencyDispatcher = new EmergencyDispatcher(trafficController);
const vehicleSimulator = new VehicleSimulator('J1');
const telemetrySimulator = new TelemetrySimulator();
const incidentManager = new IncidentManager();
const weatherSystem = new WeatherSystem();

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

// Track multiple junctions (for future expansion)
const junctions = new Map();
junctions.set('J1', trafficController);

// ═══════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

/**
 * Dispatch emergency vehicle
 */
function dispatchEmergency(type, route) {
    // Dispatch through emergency module
    const result = emergencyDispatcher.dispatch(type, route, 15);

    // Also spawn emergency vehicle
    vehicleSimulator.spawnEmergencyVehicle(type, route);

    // Add incident
    incidentManager.addIncident(type === 'ambulance' ? 'medical' : type === 'fire' ? 'fire' : 'police', {
        junctionId: 'J1'
    });

    return result;
}

/**
 * Cancel emergency
 */
function cancelEmergency() {
    emergencyDispatcher.cancel();
}

/**
 * Recover all systems
 */
function recover() {
    // Clear anomalies
    incidentManager.clearAnomalies();

    // Reset traffic to default
    trafficController.setMode('fixed_time');
    trafficController.resumeFromPhase('PHASE_1');

    // Cancel any active emergency
    emergencyDispatcher.cancel();

    // Clear vehicle queues partially
    for (const [id] of vehicleSimulator.vehicles) {
        if (Math.random() > 0.5) {
            vehicleSimulator.vehicles.delete(id);
        }
    }

    log.info('Systems recovered');
}

/**
 * Main simulation tick
 */
function simulationTick() {
    const deltaSeconds = 1; // 1 second per tick

    // Update traffic signals
    trafficController.update(deltaSeconds);

    // Update emergency dispatcher
    emergencyDispatcher.update(deltaSeconds);

    // Update vehicle simulator with weather effects
    const weatherEffects = weatherSystem.getEffectValues();
    vehicleSimulator.setSignalState('north', trafficController.getArmSignal('north'));
    vehicleSimulator.setSignalState('south', trafficController.getArmSignal('south'));
    vehicleSimulator.setSignalState('east', trafficController.getArmSignal('east'));
    vehicleSimulator.setSignalState('west', trafficController.getArmSignal('west'));
    vehicleSimulator.update(deltaSeconds, weatherEffects.speedMultiplier);
    vehicleSimulator.handleSpawning(deltaSeconds);

    // Update queues in traffic controller
    trafficController.updateQueues(vehicleSimulator.getQueueCounts());

    // Update telemetry simulation
    telemetrySimulator.updateSimulation(deltaSeconds);

    // Update weather
    weatherSystem.update(deltaSeconds);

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
app.locals.getSnapshot = () => snapshotService.getSnapshot();
app.locals.junctions = junctions;
app.locals.telemetry = telemetrySimulator;
app.locals.incidents = incidentManager;
app.locals.emergency = emergencyDispatcher;
app.locals.vehicleSimulator = vehicleSimulator;
app.locals.weather = weatherSystem;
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
    junctions,
    telemetry: telemetrySimulator,
    incidents: incidentManager,
    emergency: emergencyDispatcher,
    vehicleSimulator,
    weather: weatherSystem,
    getSnapshot: () => snapshotService.getSnapshot(),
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
            traffic: 'J1',
            emergency: 'enabled',
            vehicles: 'active',
            telemetry: 'simulation',
            weather: weatherSystem.getState().type,
            database: db.initialized ? 'sqlite' : 'none'
        });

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
