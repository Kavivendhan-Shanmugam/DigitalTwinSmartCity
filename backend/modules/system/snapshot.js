/**
 * Snapshot Service Module
 * Builds complete system snapshot for API responses and Socket.IO broadcasts
 *
 * Responsibilities:
 * - Aggregate state from all modules (traffic, emergency, weather, vehicles, telemetry, incidents)
 * - Calculate derived metrics (risk levels, sector health, threat score, city health)
 * - Provide consistent snapshot format for all consumers
 */

const logger = require('../../lib/logger');

class SnapshotService {
    /**
     * @param {Object} deps - Module dependencies
     * @param {Object} deps.trafficController - Traffic controller instance
     * @param {Object} deps.emergencyDispatcher - Emergency dispatcher instance
     * @param {Object} deps.weatherSystem - Weather system instance
     * @param {Object} deps.vehicleSimulator - Vehicle simulator instance
     * @param {Object} deps.telemetrySimulator - Telemetry simulator instance
     * @param {Object} deps.incidentManager - Incident manager instance
     * @param {number} deps.serverStartTime - Server start timestamp (Date.now())
     */
    constructor(deps) {
        this.log = logger.module('Snapshot');

        this.trafficController = deps.trafficController;
        this.emergencyDispatcher = deps.emergencyDispatcher;
        this.weatherSystem = deps.weatherSystem;
        this.vehicleSimulator = deps.vehicleSimulator;
        this.telemetrySimulator = deps.telemetrySimulator;
        this.incidentManager = deps.incidentManager;
        this.serverStartTime = deps.serverStartTime;

        this.log.info('Snapshot service initialized');
    }

    /**
     * Get current lighting mode based on environment variable
     * @returns {string} 'FORCED ON', 'FORCED OFF', or 'AUTO'
     */
    getLightingMode() {
        const env = process.env.LIGHTING_MODE;
        if (env === 'FORCED ON') return 'FORCED ON';
        if (env === 'FORCED OFF') return 'FORCED OFF';
        return 'AUTO';
    }

    /**
     * Calculate risk level for air quality
     * @param {Object} env - Environment telemetry
     * @returns {number} Risk score 0-100
     */
    calculateAirRisk(env) {
        return Math.max(0, Math.min(100, (env.airQuality - 45) / 2.4));
    }

    /**
     * Calculate risk level for power grid
     * @param {Object} power - Power telemetry
     * @returns {number} Risk score 0-100
     */
    calculatePowerRisk(power) {
        return Math.max(0, Math.min(100, (power.gridLoad - 38) * 1.45));
    }

    /**
     * Calculate risk level for traffic
     * @param {Object} vehicleStats - Vehicle statistics
     * @returns {number} Risk score 0-100
     */
    calculateTrafficRisk(vehicleStats) {
        const totalQueue = vehicleStats.queues
            ? Object.values(vehicleStats.queues).reduce((a, b) => a + b, 0)
            : 0;
        return Math.max(0, Math.min(100, (totalQueue - 22) * 1.25));
    }

    /**
     * Calculate risk level for network
     * @param {Object} network - Network telemetry
     * @returns {number} Risk score 0-100
     */
    calculateNetworkRisk(network) {
        return Math.max(0, Math.min(100, network.packetLoss * 3.3));
    }

    /**
     * Calculate sector health from risk level
     * @param {number} risk - Risk score
     * @param {number} weight - Health weight factor
     * @returns {number} Health score 0-100
     */
    calculateHealth(risk, weight = 1) {
        return Math.max(0, Math.min(100, 100 - risk * weight));
    }

    /**
     * Calculate threat level and score from individual risks
     * @param {Object} risks - Object containing airRisk, powerRisk, trafficRisk, networkRisk
     * @returns {Object} { score: number, level: string }
     */
    calculateThreat(risks) {
        const { airRisk, powerRisk, trafficRisk, networkRisk } = risks;

        const weightedThreat = airRisk * 0.30 + powerRisk * 0.24 + trafficRisk * 0.16 + networkRisk * 0.20;
        const maxThreat = Math.max(airRisk, powerRisk, trafficRisk, networkRisk);
        const threatScore = Math.round(weightedThreat * 0.55 + maxThreat * 0.45);

        let threatLevel = 'NORMAL';
        if (threatScore >= 80) threatLevel = 'CRITICAL';
        else if (threatScore >= 60) threatLevel = 'HIGH';
        else if (threatScore >= 38) threatLevel = 'MEDIUM';
        else if (threatScore >= 26) threatLevel = 'LOW';

        return { score: threatScore, level: threatLevel };
    }

    /**
     * Build complete system snapshot
     * @returns {Object} Complete system state snapshot
     */
    getSnapshot() {
        const trafficState = this.trafficController.getState();
        const emergencyState = this.emergencyDispatcher.getState();
        const weatherState = this.weatherSystem.getState();
        const vehicleStats = this.vehicleSimulator.getStatistics();
        const telemetrySnapshot = this.telemetrySimulator.getSnapshot();
        const anomalyLevels = this.incidentManager.getAnomalyLevels();

        // Calculate risk levels
        const airRisk = this.calculateAirRisk(telemetrySnapshot.environment);
        const powerRisk = this.calculatePowerRisk(telemetrySnapshot.power);
        const trafficRisk = this.calculateTrafficRisk(vehicleStats);
        const networkRisk = this.calculateNetworkRisk(telemetrySnapshot.network);

        // Calculate sector health
        const environmentHealth = this.calculateHealth(airRisk, 0.7);
        const powerHealth = this.calculateHealth(powerRisk, 0.82);
        const networkHealth = this.calculateHealth(networkRisk, 0.84);

        // Calculate threat
        const threat = this.calculateThreat({ airRisk, powerRisk, trafficRisk, networkRisk });

        // Calculate city health
        const cityHealth = Math.round((environmentHealth + powerHealth + networkHealth + this.calculateHealth(threat.score * 0.8)) / 4);

        // Calculate individual risk scores for response
        const sensorRisk = Math.max(
            Math.abs(telemetrySnapshot.environment.temperature - 30) * 6,
            anomalyLevels.sensor || 0
        );
        const emergencyProgressPercent = this.emergencyDispatcher.getProgress();
        const emergencyRoute = emergencyState.route || emergencyState.currentEmergency?.route || null;
        const emergencyType = emergencyState.type || emergencyState.currentEmergency?.type || null;
        const emergencyEvent = {
            active: emergencyState.active,
            type: emergencyType,
            approach_arm: emergencyRoute ? emergencyRoute.slice(0, 1).toUpperCase() : null,
            route: emergencyRoute,
            detected_at: emergencyState.currentEmergency?.dispatchedAt || null,
            eta_seconds: this.emergencyDispatcher.getETA(),
            cleared: emergencyState.stage === 'recovery_wait'
        };

        const incidentsList = this.incidentManager.getIncidents(12);
        const activeAccidentsCount = incidentsList.filter(i => (i.type === 'accident' || i.title?.toLowerCase().includes('accident')) && !i.resolved).length;
        const trafficDensityVal = Math.round(this.trafficController.calculateDensity());
        const trafficCondition = trafficDensityVal >= 70 ? 'HIGH' : trafficDensityVal >= 35 ? 'MEDIUM' : 'LOW';
        const ambulanceStatus = emergencyState.active
            ? (emergencyState.stage === 'recovery_wait' || emergencyProgressPercent >= 90 ? 'ARRIVED' : 'EN ROUTE')
            : 'IDLE';

        return {
            // Telemetry data
            environment: telemetrySnapshot.environment,
            power: telemetrySnapshot.power,
            traffic: {
                density: trafficDensityVal,
                condition: trafficCondition,
                vehicles: vehicleStats.activeVehicles,
                meanSpeed: 42,
                junctionId: 'J1',
                phaseScheme: trafficState.phaseScheme || 'sequential',
                phase: trafficState.currentPhase,
                phaseTimer: trafficState.phaseTimer,
                mode: trafficState.mode,
                signals: trafficState.signals,
                armSignals: {
                    north: this.trafficController.getArmSignal('north'),
                    south: this.trafficController.getArmSignal('south'),
                    east: this.trafficController.getArmSignal('east'),
                    west: this.trafficController.getArmSignal('west')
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
                security: Math.round(this.calculateHealth(threat.score * 0.8))
            },
            risks: {
                air: Math.round(airRisk),
                power: Math.round(powerRisk),
                traffic: Math.round(trafficRisk),
                network: Math.round(networkRisk),
                sensor: Math.round(sensorRisk)
            },
            threat: {
                score: threat.score,
                level: threat.level
            },
            cityHealth: Math.round(cityHealth),
            incidents: incidentsList,
            activeAccidents: activeAccidentsCount,
            ambulanceStatus: ambulanceStatus,
            trafficCondition: trafficCondition,
            junctionState: {
                junction_id: 'J1',
                timestamp: Math.floor(Date.now() / 1000),
                phase_scheme: trafficState.phaseScheme || 'sequential',
                current_phase: trafficState.currentPhase,
                phase_time_remaining: trafficState.phaseTimer,
                signals: trafficState.signals,
                pedestrian: { N_S_crossing: 'dont_walk', E_W_crossing: 'dont_walk' },
                vehicle_counts: vehicleStats.queues,
                active_movements: trafficState.activeMovements,
                mode: trafficState.mode,
                emergency_event: emergencyEvent
            },
            nodes: telemetrySnapshot.nodes,
            packets: Math.floor(Date.now() / 1000) + 18000,
            uptimeSeconds: Math.floor((Date.now() - this.serverStartTime) / 1000),
            mode: telemetrySnapshot.mode,
            isNight: this.weatherSystem.isNight(),
            lightingMode: this.getLightingMode(),
            emergency: {
                ...emergencyState,
                status: ambulanceStatus,
                etaSeconds: this.emergencyDispatcher.getETA(),
                progress: emergencyProgressPercent / 100,
                progressPercent: emergencyProgressPercent,
                sensorConfirmed: emergencyState.stage === 'recovery_wait'
            },
            weather: weatherState,
            vehicles: vehicleStats,
            serverTime: new Date().toISOString()
        };
    }
}

module.exports = { SnapshotService };
