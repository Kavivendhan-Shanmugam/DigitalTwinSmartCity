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
                validateEmergencyType(type);
                dispatchEmergency(type, route);
                io.emit('cityData', getSnapshot());
                console.log(`[Socket] Emergency dispatched: ${type} via ${route}`);
            } catch (err) {
                socket.emit('error', { message: err.message });
            }
        });

        // Set signal mode
        socket.on('setSignalMode', (data) => {
            try {
                const { mode, manualHold = false } = data || {};
                validateSignalMode(mode);

                const junction = junctions.get('J1');
                if (junction) {
                    junction.setMode(mode, manualHold);
                    io.emit('cityData', getSnapshot());
                    console.log(`[Socket] Signal mode: ${mode}`);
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
                junctions: Array.from(junctions.values()).map(j => j.getStatistics()),
                incidents: incidents.getStatistics(),
                weather: weather?.getState(),
                vehicles: vehicleSimulator?.getStatistics()
            });
        });

        // Request emergency status
        socket.on('requestEmergency', () => {
            socket.emit('emergencyStatus', emergency.getState());
        });

        // Cancel emergency
        socket.on('cancelEmergency', () => {
            cancelEmergency();
            io.emit('cityData', getSnapshot());
            console.log(`[Socket] Emergency cancelled`);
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
