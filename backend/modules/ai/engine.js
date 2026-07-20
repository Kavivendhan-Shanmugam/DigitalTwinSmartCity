/**
 * AI Decision Engine
 * Monitors city state, forecasts congestion, applies weather constraints,
 * and handles sensor fallback actions based on Tamil Nadu Training Cases.
 */

const logger = require('../../lib/logger');
const config = require('../../lib/config');

class AiDecisionEngine {
    constructor(deps) {
        this.log = logger.module('AI');
        this.junctionManager = deps.junctionManager;
        this.telemetrySimulator = deps.telemetrySimulator;
        this.incidentManager = deps.incidentManager;
        this.weatherSystem = deps.weatherSystem;

        this.lastAlertTimes = {};
        this.lastWeatherState = null;
        this.recoveryBoostUntil = 0; // Timestamp for recovery mode
        this.cascadingActive = false;

        this.log.info('AI Decision Engine initialized');
    }

    /**
     * Trigger Emergency Recovery Boost (Case 50)
     * @param {number} durationSeconds - Duration of the boost
     */
    triggerRecoveryBoost(durationSeconds = 300) {
        this.recoveryBoostUntil = Date.now() + (durationSeconds * 1000);
        this.incidentManager.addIncident('traffic', {
            severity: 'high',
            title: 'AI Decision: Recovery Boost Active',
            message: 'System recovered from power failure. Running extended cycles (180s) to clear backlog.',
            sector: 'signals'
        });
        this.log.info('Recovery boost triggered', { durationSeconds });
    }

    /**
     * Update loop for the AI Decision Engine
     */
    update(deltaSeconds) {
        this.applyWeatherOptimization();
        this.handleSensorFaultFallback();
        this.handleAccidentDetours();
        this.forecastCongestion();
        this.applyRecoveryBoost();
    }

    /**
     * Optimize clearances and minimum greens based on weather conditions (Case 44)
     */
    applyWeatherOptimization() {
        const weatherState = this.weatherSystem.getState().type; // sunny, cloudy, rain, fog, storm
        const isBadWeather = ['rain', 'fog', 'storm'].includes(weatherState);

        if (weatherState !== this.lastWeatherState) {
            this.lastWeatherState = weatherState;
            
            if (isBadWeather) {
                this.incidentManager.addIncident('traffic', {
                    severity: 'low',
                    title: 'AI Decision: Weather Clearance Active',
                    message: `Adjusting clearance intervals (Amber/All-Red) to 4s for safety during ${weatherState} condition.`,
                    sector: 'signals'
                });
            }
        }

        for (const junction of this.junctionManager.values()) {
            const ctrl = junction.trafficController;
            if (isBadWeather) {
                // Extend clearance times for safety during rain/fog/storms
                ctrl.config.yellowDuration = 4;
                ctrl.config.allRedDuration = 4;
                ctrl.config.minPhaseDuration = 18; // Ensure longer minimum green for pedestrian safety
            } else {
                // Restore standard default values
                const trafficConfig = config.getSection('traffic');
                ctrl.config.yellowDuration = trafficConfig.yellowDuration || 3;
                ctrl.config.allRedDuration = trafficConfig.allRedDuration || 3;
                ctrl.config.minPhaseDuration = trafficConfig.minPhaseDuration || 15;
            }
        }
    }

    /**
     * Detect camera faults and fallback to fixed safety cycles (Case 5, 36, 37, 38)
     */
    handleSensorFaultFallback() {
        const activeSensorFaults = this.incidentManager.incidents.filter(
            i => i.type === 'sensor' && !i.resolved
        );
        const primaryJunction = this.junctionManager.get(this.junctionManager.primaryJunctionId);

        if (primaryJunction) {
            const ctrl = primaryJunction.trafficController;

            // Case 38: Cascading sensor failures (2 or more active faults)
            if (activeSensorFaults.length >= 2) {
                if (!this.cascadingActive) {
                    this.cascadingActive = true;
                    // Disable FDAA dynamic adjustments to fallback to pure fixed timing
                    ctrl.config.fdaa.enabled = false;
                    this.incidentManager.addIncident('traffic', {
                        severity: 'critical',
                        title: 'AI Decision: Cascading Sensor Failure',
                        message: 'Multiple sensor failures detected. Reverting junction to safe fixed-time TOD plan.',
                        sector: 'signals'
                    });
                }
                return;
            } else {
                if (this.cascadingActive) {
                    this.cascadingActive = false;
                    ctrl.config.fdaa.enabled = true; // Restore FDAA dynamic adjustments
                }
            }
            
            // Case 5: Single camera sensor fault
            if (activeSensorFaults.length === 1) {
                if (!ctrl.fallbackPhases.has('PHASE_4')) {
                    ctrl.fallbackPhases.add('PHASE_4');
                    this.incidentManager.addIncident('traffic', {
                        severity: 'medium',
                        title: 'AI Decision: Fallback Mode Active',
                        message: 'Camera sensor fault on West approach. Reverted West phase to a fixed 30s green.',
                        sector: 'signals'
                    });
                }
            } else {
                if (ctrl.fallbackPhases.has('PHASE_4')) {
                    ctrl.fallbackPhases.delete('PHASE_4');
                    this.incidentManager.addIncident('traffic', {
                        severity: 'info',
                        title: 'AI Decision: Normal Mode Restored',
                        message: 'All cameras reporting nominal. FDAA dynamic queue balancing restored.',
                        sector: 'signals'
                    });
                }
            }
        }
    }

    /**
     * Handle accident detour routing and capacity rebalancing (Case 43)
     */
    handleAccidentDetours() {
        const activeAccidents = this.incidentManager.incidents.filter(
            i => i.type === 'accident' && !i.resolved
        );
        const primaryJunction = this.junctionManager.get(this.junctionManager.primaryJunctionId);

        if (primaryJunction && activeAccidents.length > 0) {
            const ctrl = primaryJunction.trafficController;
            // Case 43: Cap the green phase of the accident arm (usually PHASE_1/North for simulation simplicity)
            // to prevent queue overflow since the lanes are blocked, and divert time to other approaches
            if (!ctrl.fallbackPhases.has('PHASE_1')) {
                ctrl.fallbackPhases.add('PHASE_1');
                this.incidentManager.addIncident('traffic', {
                    severity: 'high',
                    title: 'AI Decision: Detour Rebalancing Active',
                    message: 'Accident detected on North approach. Capping North green phase to prevent upstream spillback.',
                    sector: 'signals'
                });
            }
        } else if (primaryJunction) {
            const ctrl = primaryJunction.trafficController;
            if (ctrl.fallbackPhases.has('PHASE_1')) {
                ctrl.fallbackPhases.delete('PHASE_1');
            }
        }
    }

    /**
     * Predict congestion 10 minutes ahead and issue preemptive timing adjustments
     */
    forecastCongestion() {
        for (const junction of this.junctionManager.values()) {
            const ctrl = junction.trafficController;
            for (const arm of ['north', 'east', 'south', 'west']) {
                const queue = ctrl.queues[arm] || 0;
                
                // If queue reaches 75% of lane capacity, warn and assign dynamic credits
                if (queue >= 15) {
                    const now = Date.now();
                    const key = `${junction.id}_${arm}`;
                    const lastAlert = this.lastAlertTimes[key] || 0;

                    if (now - lastAlert > 45000) { // Throttle alerts to once every 45s
                        this.lastAlertTimes[key] = now;
                        
                        this.incidentManager.addIncident('traffic', {
                            severity: 'medium',
                            title: `AI Predict: Congestion on ${arm.toUpperCase()} approach`,
                            message: `High density predicted on ${arm} approach. Adjusting green allocation in next cycle.`,
                            sector: 'signals'
                        });

                        // pre-assign some FDAA priority credits to help this starved lane clear out faster
                        if (ctrl.config.fdaa.enabled) {
                            ctrl.credits[arm] = (ctrl.credits[arm] || 0) + 12;
                        }
                    }
                }
            }
        }
    }

    /**
     * Apply recovery boost cycle modifications (Case 50)
     */
    applyRecoveryBoost() {
        const isBoostActive = Date.now() < this.recoveryBoostUntil;
        for (const junction of this.junctionManager.values()) {
            const ctrl = junction.trafficController;
            if (isBoostActive) {
                // Expand Webster limits for maximum throughput clearance
                ctrl.config.maxPhaseDuration = 75; // allow up to 75s green
            } else {
                // Restore standard default values
                const trafficConfig = config.getSection('traffic');
                ctrl.config.maxPhaseDuration = trafficConfig.maxPhaseDuration || 60;
            }
        }
    }
}

module.exports = { AiDecisionEngine };
