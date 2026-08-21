/**
 * REST API Routes
 * All HTTP endpoints for Sentinel-X
 */

const express = require('express');
const router = express.Router();

const { validateTelemetry, validateIncidentType, validateEmergencyType, validateSignalMode, validateJunctionId, ValidationError } = require('../lib/validation');

/**
 * Error handling wrapper
 */
const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Error handler middleware
 */
const errorHandler = (err, req, res, next) => {
    if (err instanceof ValidationError) {
        return res.status(err.statusCode).json({
            error: err.message,
            field: err.field,
            details: err.details || null
        });
    }

    console.error('[API Error]', err);
    res.status(500).json({ error: 'Internal server error' });
};

/**
 * GET /api/status - Full system status
 */
router.get('/status', asyncHandler(async (req, res) => {
    const { getSnapshot } = req.app.locals;
    const snapshot = getSnapshot();
    res.json(snapshot);
}));

/**
 * GET /api/junctions - List all junctions
 */
router.get('/junctions', asyncHandler(async (req, res) => {
    const { junctionManager, junctions } = req.app.locals;
    const junctionList = junctionManager
        ? junctionManager.getAllStatistics()
        : Array.from(junctions.values()).map(j => ({
            id: j.id,
            name: j.name,
            status: 'online',
            ...j.getStatistics()
        }));
    res.json({ junctions: junctionList });
}));

/**
 * POST /api/junctions - Register a junction dynamically
 */
router.post('/junctions', asyncHandler(async (req, res) => {
    const { id, ...options } = req.body || {};
    validateJunctionId(id);

    const { junctionManager } = req.app.locals;
    const junction = junctionManager.registerJunction(id, options);

    res.status(201).json({
        accepted: true,
        junction: junctionManager.getJunctionState(junction.id)
    });
}));

/**
 * GET /api/junctions/:id - Single junction state
 */
router.get('/junctions/:id', asyncHandler(async (req, res) => {
    const { junctionManager, junctions } = req.app.locals;
    const junction = junctionManager ? junctionManager.get(req.params.id) : junctions.get(req.params.id);

    if (!junction) {
        return res.status(404).json({ error: 'Junction not found' });
    }

    res.json(junctionManager ? junctionManager.getJunctionState(req.params.id) : junction.getState());
}));

/**
 * POST /api/junctions/:id/mode - Change signal mode
 */
router.post('/junctions/:id/mode', asyncHandler(async (req, res) => {
    const { mode, manualHold = false } = req.body;
    const { junctionManager, junctions } = req.app.locals;
    const junction = junctionManager ? junctionManager.get(req.params.id) : junctions.get(req.params.id);

    if (!junction) {
        return res.status(404).json({ error: 'Junction not found' });
    }

    validateSignalMode(mode);
    if (junctionManager) {
        junctionManager.setSignalMode(req.params.id, mode, manualHold);
    } else {
        junction.setMode(mode, manualHold);
    }

    res.json({
        accepted: true,
        junctionState: junctionManager ? junctionManager.getJunctionState(req.params.id) : junction.getState()
    });
}));

/**
 * GET /api/mqtt - MQTT broker integration status
 */
router.get('/mqtt', asyncHandler(async (req, res) => {
    const mqtt = req.app.locals.mqtt;
    res.json(mqtt ? mqtt.getState() : { enabled: false, started: false, connected: false });
}));

/**
 * GET /api/telemetry - Historical telemetry
 */
router.get('/telemetry', asyncHandler(async (req, res) => {
    const { nodeId = 'environment', limit = 100 } = req.query;
    const db = require('../lib/database');
    const history = db.getTelemetryHistory(nodeId, parseInt(limit));
    res.json({ nodeId, limit: parseInt(limit), data: history });
}));

/**
 * POST /api/telemetry - Submit sensor reading (ESP32)
 */
router.post('/telemetry', asyncHandler(async (req, res) => {
    validateTelemetry(req.body);

    const { nodeId, telemetry: data } = req.body;
    const { telemetry } = req.app.locals;

    telemetry.submitHardwareTelemetry(nodeId, data);

    res.status(202).json({ accepted: true, nodeId });
}));

/**
 * GET /api/incidents - List incidents
 */
router.get('/incidents', asyncHandler(async (req, res) => {
    const { incidents } = req.app.locals;
    const limit = parseInt(req.query.limit) || 20;
    const incidentList = incidents.getIncidents(limit);
    res.json({ incidents: incidentList, total: incidents.incidents.length });
}));

/**
 * POST /api/incidents/:type - Report incident
 */
router.post('/incidents/:type', asyncHandler(async (req, res) => {
    validateIncidentType(req.params.type);
    const { incidents } = req.app.locals;

    const incident = incidents.addIncident(req.params.type, req.body);
    if (!incident) {
        return res.status(400).json({ error: 'Failed to create incident' });
    }

    res.json({ accepted: true, incident });
}));

/**
 * POST /api/simulation/start - Start or resume simulation
 */
router.post('/simulation/start', asyncHandler(async (req, res) => {
    res.json({ accepted: true, running: true, message: 'Simulation started' });
}));

/**
 * POST /api/simulation/stop - Pause simulation
 */
router.post('/simulation/stop', asyncHandler(async (req, res) => {
    res.json({ accepted: true, running: false, message: 'Simulation paused' });
}));

/**
 * POST /api/simulation/reset - Reset simulation to baseline
 */
router.post('/simulation/reset', asyncHandler(async (req, res) => {
    const { recover, cancelEmergency } = req.app.locals;
    recover();
    cancelEmergency();
    res.json({ accepted: true, message: 'Simulation reset to nominal state' });
}));

/**
 * POST /api/simulation/accident - Trigger accident simulation and ambulance dispatch
 */
router.post('/simulation/accident', asyncHandler(async (req, res) => {
    const { incidents, dispatchEmergency, junctionManager } = req.app.locals;
    const { location = 'east' } = req.body || {};

    const incident = incidents.addIncident('accident', {
        severity: 'critical',
        title: 'Traffic Collision Detected',
        message: `Vehicle collision reported on ${location.toUpperCase()} approach. Traffic buildup forming.`,
        sector: 'signals',
        location: location
    });

    dispatchEmergency('ambulance', location, 12, junctionManager?.primaryJunctionId || 'J1');

    res.json({
        accepted: true,
        incident,
        ambulanceDispatched: true,
        location
    });
}));

/**
 * POST /api/recover - System recovery
 */
router.post('/recover', asyncHandler(async (req, res) => {
    const { recover } = req.app.locals;
    recover();
    res.json({ accepted: true, message: 'Systems recovered to nominal state' });
}));

/**
 * POST /api/junctions/:id/emergency/:type - Dispatch emergency to a specific junction
 */
router.post('/junctions/:id/emergency/:type', asyncHandler(async (req, res) => {
    validateEmergencyType(req.params.type);
    const { dispatchEmergency, junctionManager } = req.app.locals;
    const { route, eta } = req.body || {};

    if (!junctionManager.get(req.params.id)) {
        return res.status(404).json({ error: 'Junction not found' });
    }

    const success = dispatchEmergency(req.params.type, route || 'north', eta || 15, req.params.id);
    if (!success) {
        return res.status(400).json({ error: 'Failed to dispatch emergency' });
    }

    res.json({ accepted: true, junctionId: req.params.id });
}));

/**
 * POST /api/emergency/:type - Dispatch emergency
 */
router.post('/emergency/:type', asyncHandler(async (req, res) => {
    validateEmergencyType(req.params.type);
    const { dispatchEmergency } = req.app.locals;
    const { route, eta, junctionId } = req.body || {};

    const success = dispatchEmergency(req.params.type, route || 'north', eta || 15, junctionId || 'J1');
    if (!success) {
        return res.status(400).json({ error: 'Failed to dispatch emergency' });
    }

    res.json({ accepted: true, junctionId: junctionId || 'J1' });
}));

/**
 * POST /api/emergency/cancel - Cancel current emergency
 */
router.post('/emergency/cancel', asyncHandler(async (req, res) => {
    const { cancelEmergency } = req.app.locals;
    const { junctionId } = req.body || {};
    const accepted = cancelEmergency(junctionId || 'J1');
    res.json({ accepted });
}));

/**
 * GET /api/kpi - Get KPI statistics
 */
router.get('/kpi', asyncHandler(async (req, res) => {
    const { junctionManager, junctions, incidents } = req.app.locals;

    const kpi = {
        junctions: junctionManager
            ? junctionManager.getAllStatistics()
            : Array.from(junctions.values()).map(j => ({
                id: j.id,
                ...j.getStatistics()
            })),
        incidents: incidents.getStatistics(),
        weather: req.app.locals.weather?.getState() || null,
        systemHealth: calculateSystemHealth(req.app.locals)
    };

    res.json(kpi);
}));

/**
 * POST /api/weather - Force weather (testing)
 */
router.post('/weather', asyncHandler(async (req, res) => {
    const { weather } = req.app.locals;
    const { type } = req.body;

    if (type) {
        weather.forceWeather(type);
    }

    res.json({ accepted: true, weather: weather.getState() });
}));

/**
 * GET /api/vehicles - List active vehicles
 */
router.get('/vehicles', asyncHandler(async (req, res) => {
    const { junctionManager, vehicleSimulator } = req.app.locals;
    if (junctionManager && req.query.junctionId && !junctionManager.get(req.query.junctionId)) {
        return res.status(404).json({ error: 'Junction not found' });
    }

    const vehicles = junctionManager
        ? junctionManager.getActiveVehicles(req.query.junctionId || null)
        : vehicleSimulator.getActiveVehicles();
    res.json({ vehicles, count: vehicles.length });
}));

/**
 * Calculate overall system health
 */
function calculateSystemHealth(locals) {
    const { incidents } = locals;
    const anomalies = incidents.getAnomalyLevels();
    const maxAnomaly = Math.max(...Object.values(anomalies));

    let health = 100 - (maxAnomaly * 0.5);
    health = Math.max(0, Math.min(100, health));

    return {
        score: Math.round(health),
        level: health >= 80 ? 'STABLE' : health >= 60 ? 'DEGRADED' : 'CRITICAL',
        anomalies: anomalies
    };
}

module.exports = { router, errorHandler };
