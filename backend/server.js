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

// Track multiple junctions (for future expansion)
const junctions = new Map();
junctions.set('J1', trafficController);

// ═══════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

/**
 * Build complete system snapshot for API responses
 */
function buildSnapshot() {
    const trafficState = trafficController.getState();
    const emergencyState = emergencyDispatcher.getState();
    const weatherState = weatherSystem.getState();
    const vehicleStats = vehicleSimulator.getStatistics();
    const telemetrySnapshot = telemetrySimulator.getSnapshot();
    const anomalyLevels = incidentManager.getAnomalyLevels();

    // Calculate risk levels
    const airRisk = Math.max(0, Math.min(100, (telemetrySnapshot.environment.airQuality - 45) / 2.4));
    const powerRisk = Math.max(0, Math.min(100, (telemetrySnapshot.power.gridLoad - 38) * 1.45));
    const trafficRisk = Math.max(0, Math.min(100, (vehicleStats.queues ? Object.values(vehicleStats.queues).reduce((a, b) => a + b, 0) : 0) - 22) * 1.25);
    const networkRisk = Math.max(0, Math.min(100, telemetrySnapshot.network.packetLoss * 3.3));

    // Calculate sector health
    const environmentHealth = Math.max(0, Math.min(100, 100 - airRisk * 0.7));
    const powerHealth = Math.max(0, Math.min(100, 100 - powerRisk * 0.82));
    const networkHealth = Math.max(0, Math.min(100, 100 - networkRisk * 0.84));

    // Calculate threat level
    const weightedThreat = airRisk * 0.30 + powerRisk * 0.24 + trafficRisk * 0.16 + networkRisk * 0.20;
    const maxThreat = Math.max(airRisk, powerRisk, trafficRisk, networkRisk);
    const threatScore = Math.round(weightedThreat * 0.55 + maxThreat * 0.45);

    let threatLevel = 'NORMAL';
    if (threatScore >= 80) threatLevel = 'CRITICAL';
    else if (threatScore >= 60) threatLevel = 'HIGH';
    else if (threatScore >= 38) threatLevel = 'MEDIUM';
    else if (threatScore >= 26) threatLevel = 'LOW';

    return {
        // Telemetry data
        environment: telemetrySnapshot.environment,
        power: telemetrySnapshot.power,
        traffic: {
            density: Math.round(trafficController.calculateDensity()),
            vehicles: vehicleStats.activeVehicles,
            meanSpeed: 42,
            junctionId: 'J1',
            phaseScheme: 'sequential',
            phase: trafficState.currentPhase,
            phaseTimer: trafficState.phaseTimer,
            mode: trafficState.mode,
            signals: trafficState.signals,
            armSignals: {
                north: trafficController.getArmSignal('north'),
                south: trafficController.getArmSignal('south'),
                east: trafficController.getArmSignal('east'),
                west: trafficController.getArmSignal('west')
            },
            activeMovements: trafficState.activeMovements,
            lanes: { ...vehicleStats.queues },
            maxPerLane: 20
        },
        network: telemetrySnapshot.network,
        sectors: {
            environment: Math.round(environmentHealth),
            power: Math.round(powerHealth),
            network: Math.round(networkHealth),
            security: Math.round(Math.max(0, Math.min(100, 100 - threatScore * 0.8)))
        },
        risks: {
            air: Math.round(airRisk),
            power: Math.round(powerRisk),
            traffic: Math.round(trafficRisk),
            network: Math.round(networkRisk),
            sensor: Math.round(Math.abs(telemetrySnapshot.environment.temperature - 30) * 6)
        },
        threat: {
            score: threatScore,
            level: threatLevel
        },
        cityHealth: Math.round((environmentHealth + powerHealth + networkHealth + (100 - threatScore * 0.8)) / 4),
        incidents: incidentManager.getIncidents(12),
        junctionState: {
            junction_id: 'J1',
            timestamp: Math.floor(Date.now() / 1000),
            current_phase: trafficState.currentPhase,
            phase_time_remaining: trafficState.phaseTimer,
            signals: trafficState.signals,
            pedestrian: { N_S_crossing: 'dont_walk', E_W_crossing: 'dont_walk' },
            vehicle_counts: vehicleStats.queues,
            active_movements: trafficState.activeMovements,
            mode: trafficState.mode
        },
        nodes: telemetrySnapshot.nodes,
        packets: Math.floor(Date.now() / 1000) + 18000,
        uptimeSeconds: Math.floor((Date.now() - serverStartTime) / 1000),
        mode: telemetrySnapshot.mode,
        isNight: weatherSystem.isNight(),
        lightingMode: getLightingMode(),
        emergency: {
            ...emergencyState,
            etaSeconds: emergencyDispatcher.getETA(),
            progress: emergencyDispatcher.getProgress(),
            sensorConfirmed: emergencyState.stage === 'recovery'
        },
        weather: weatherState,
        vehicles: vehicleStats,
        serverTime: new Date().toISOString()
    };
}

/**
 * Get current lighting mode
 */
function getLightingMode() {
    const env = process.env.LIGHTING_MODE;
    if (env === 'FORCED ON') return 'FORCED ON';
    if (env === 'FORCED OFF') return 'FORCED OFF';
    return 'AUTO';
}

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
app.locals.getSnapshot = buildSnapshot;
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

setupSocketHandlers(io, {
    junctions,
    telemetry: telemetrySimulator,
    incidents: incidentManager,
    emergency: emergencyDispatcher,
    vehicleSimulator,
    weather: weatherSystem,
    getSnapshot: buildSnapshot,
    dispatchEmergency,
    recover,
    cancelEmergency
});

// ═══════════════════════════════════════════════════════════════════
// STARTUP
// ═══════════════════════════════════════════════════════════════════

const HOST = config.get('server.host', '0.0.0.0');
const TICK_RATE = config.get('simulation.tickRate', 1000);

// Server start time (for uptime calculation)
const serverStartTime = Date.now();

// Graceful shutdown
process.on('SIGTERM', () => {
    log.info('SIGTERM received, shutting down...');
    db.close();
    server.close(() => {
        log.info('Server closed');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    log.info('SIGINT received, shutting down...');
    db.close();
    server.close(() => {
        log.info('Server closed');
        process.exit(0);
    });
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

        // Start simulation loop
        setInterval(simulationTick, TICK_RATE);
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
