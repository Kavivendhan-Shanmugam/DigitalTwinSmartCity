/**
 * Socket.IO Event Handlers
 * Real-time communication with clients
 */

const { validateIncidentType, validateEmergencyType, validateSignalMode } = require('../lib/validation');

/**
 * Setup Socket.IO event handlers
 * @param {SocketIO.Server} io - Socket.IO server instance
 * @param {Object} locals - Application locals (modules)
 * @returns {Object} Timer handle for broadcast interval
 */
function setupSocketHandlers(io, locals) {
    const {
        junctionManager,
        junctions,
        telemetry,
        incidents,
        emergency,
        vehicleSimulator,
        weather,
        getSnapshot,
        dispatchEmergency,
        recover,
        cancelEmergency
    } = locals;

    io.on('connection', (socket) => {
        console.log(`[Socket] Client connected: ${socket.id}`);

        // Send initial state
        socket.emit('cityData', getSnapshot());

        // Simulation Controls
        socket.on('startSimulation', () => {
            console.log(`[Socket] Simulation started by ${socket.id}`);
            io.emit('simulationStateChanged', { running: true });
            io.emit('cityData', getSnapshot());
        });

        socket.on('stopSimulation', () => {
            console.log(`[Socket] Simulation stopped by ${socket.id}`);
            io.emit('simulationStateChanged', { running: false });
            io.emit('cityData', getSnapshot());
        });

        socket.on('resetSimulation', () => {
            console.log(`[Socket] Simulation reset by ${socket.id}`);
            recover();
            cancelEmergency();
            io.emit('simulationReset', { timestamp: Date.now() });
            io.emit('cityData', getSnapshot());
        });

        socket.on('simulateAccident', (data) => {
            try {
                const location = data?.location || 'east';
                const incident = incidents.addIncident('accident', {
                    severity: 'critical',
                    title: 'Traffic Collision Detected',
                    message: `Vehicle collision reported on ${location.toUpperCase()} approach. Traffic buildup forming.`,
                    sector: 'signals',
                    location: location
                });
                // Auto-dispatch ambulance
                dispatchEmergency('ambulance', location, 12, junctionManager?.primaryJunctionId || 'J1');
                io.emit('accidentDetected', { incident, location });
                io.emit('cityData', getSnapshot());
                console.log(`[Socket] Accident simulated at ${location}, ambulance dispatched.`);
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });

        // Trigger incident
        socket.on('triggerIncident', (type) => {
            try {
                validateIncidentType(type);
                incidents.addIncident(type);
                socket.broadcast.emit('cityData', getSnapshot());
                console.log(`[Socket] Incident triggered: ${type}`);
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });

        // Recover systems
        socket.on('recoverSystems', () => {
            recover();
            io.emit('cityData', getSnapshot());
            console.log(`[Socket] Systems recovered`);
        });

        // Dispatch emergency
        socket.on('dispatchEmergency', (data) => {
            try {
                const type = data?.type || 'ambulance';
                const route = data?.route || 'north';
                const eta = data?.eta || 15;
                const junctionId = data?.junctionId || junctionManager?.primaryJunctionId || 'J1';
                validateEmergencyType(type);
                dispatchEmergency(type, route, eta, junctionId);
                io.emit('cityData', getSnapshot());
                console.log(`[Socket] Emergency dispatched: ${type} via ${route} at ${junctionId}`);
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });

        // Set signal mode
        socket.on('setSignalMode', (data) => {
            try {
                const { mode, manualHold = false, junctionId = junctionManager?.primaryJunctionId || 'J1' } = data || {};
                validateSignalMode(mode);

                const junction = junctionManager ? junctionManager.get(junctionId) : junctions.get(junctionId);
                if (junction) {
                    if (junctionManager) {
                        junctionManager.setSignalMode(junctionId, mode, manualHold);
                    } else {
                        junction.setMode(mode, manualHold);
                    }
                    io.emit('cityData', getSnapshot());
                    console.log(`[Socket] Signal mode: ${mode} at ${junctionId}`);
                }
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });

        // Toggle lighting
        socket.on('toggleLighting', () => {
            const current = process.env.LIGHTING_MODE;
            if (current === null || current === undefined) {
                process.env.LIGHTING_MODE = 'FORCED ON';
            } else if (current === 'FORCED ON') {
                process.env.LIGHTING_MODE = 'FORCED OFF';
            } else {
                process.env.LIGHTING_MODE = null;
            }
            io.emit('cityData', getSnapshot());
        });

        // Set weather
        socket.on('setWeather', (type) => {
            try {
                if (weather && type) {
                    weather.forceWeather(type);
                    io.emit('cityData', getSnapshot());
                    console.log(`[Socket] Weather forced: ${type}`);
                }
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });

        // Request KPI update
        socket.on('requestKPI', () => {
            socket.emit('kpiUpdate', {
                junctions: junctionManager
                    ? junctionManager.getAllStatistics()
                    : Array.from(junctions.values()).map(j => j.getStatistics()),
                incidents: incidents.getStatistics(),
                weather: weather?.getState(),
                vehicles: junctionManager
                    ? junctionManager.get(junctionManager.primaryJunctionId)?.vehicleSimulator.getStatistics()
                    : vehicleSimulator?.getStatistics(),
                allVehicles: junctionManager ? junctionManager.getActiveVehicles() : undefined
            });
        });

        // Request emergency status
        socket.on('requestEmergency', (data) => {
            try {
                const junctionId = data?.junctionId || junctionManager?.primaryJunctionId || 'J1';
                socket.emit('emergencyStatus', junctionManager
                    ? junctionManager.getEmergencyState(junctionId)
                    : emergency.getState());
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });

        // Cancel emergency
        socket.on('cancelEmergency', (data) => {
            const junctionId = data?.junctionId || junctionManager?.primaryJunctionId || 'J1';
            cancelEmergency(junctionId);
            io.emit('cityData', getSnapshot());
            console.log(`[Socket] Emergency cancelled at ${junctionId}`);
        });

        // Disconnect handler
        socket.on('disconnect', () => {
            console.log(`[Socket] Client disconnected: ${socket.id}`);
        });
    });

    // Broadcast updates at configured interval and return timer handle
    const tickRate = parseInt(process.env.TICK_RATE) || 1000;
    const broadcastTimer = setInterval(() => {
        io.emit('cityData', getSnapshot());
    }, tickRate);

    return { broadcastTimer };
}

module.exports = { setupSocketHandlers };
