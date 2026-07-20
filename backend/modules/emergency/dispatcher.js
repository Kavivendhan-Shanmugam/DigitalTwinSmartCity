/**
 * Emergency Vehicle Preemption (EVP) Module
 * Handles emergency vehicle detection and priority signal control
 *
 * Based on Tamil Nadu Traffic Control Standards:
 * - Priority hierarchy: Fire > Ambulance > Police
 * - Configurable all-red clearance and recovery
 * - Resume at the next logical phase after preemption
 * - Multiple emergency queue handling
 */

const config = require('../../lib/config');
const logger = require('../../lib/logger');
const { SIGNAL_PHASES } = require('../traffic/controller');

const PRIORITY_LEVELS = {
    fire: 3,
    ambulance: 2,
    police: 1
};

const EMERGENCY_STAGES = {
    IDLE: 'idle',
    DETECTED: 'detected',
    MIN_GREEN: 'min_green',
    CLEARANCE: 'clearance',
    PRIORITY: 'priority',
    RECOVERY_WAIT: 'recovery_wait'
};

class EmergencyDispatcher {
    constructor(trafficController) {
        this.trafficController = trafficController;
        this.log = logger.module('Emergency');

        // Load configuration
        const emergencyConfig = config.getSection('emergency');
        this.config = {
            enabled: emergencyConfig.enabled !== false,
            minGreenDelay: emergencyConfig.minGreenDelay || 8,
            priorityDuration: emergencyConfig.priorityDuration || 24,
            clearanceDuration: emergencyConfig.clearanceDuration || 3,
            recoveryDuration: emergencyConfig.recoveryDuration || 2,  // All-red pause before resuming
            priorityLevels: emergencyConfig.priorityLevels || PRIORITY_LEVELS
        };

        // State
        this.active = false;
        this.currentEmergency = null;
        this.emergencyQueue = [];
        this.stage = EMERGENCY_STAGES.IDLE;
        this.stageElapsed = 0;  // Accumulated delta time for stage
        this.preemptedPhase = null;
        this.preemptedElapsed = 0;
        this.resumePhase = null;
        this.minGreenRemaining = 0;
        this.sequenceDurations = {
            minGreen: 0,
            clearance: this.config.clearanceDuration,
            priority: this.config.priorityDuration,
            recovery: this.config.recoveryDuration
        };

        this.log.info('Emergency dispatcher initialized');
    }

    /**
     * Get current emergency state
     */
    getState() {
        const progressPercent = this.getProgress();

        return {
            active: this.active,
            stage: this.stage,
            type: this.currentEmergency?.type || null,
            route: this.currentEmergency?.route || null,
            currentEmergency: this.currentEmergency,
            queueLength: this.emergencyQueue.length,
            preemptedPhase: this.preemptedPhase,
            resumePhase: this.resumePhase,
            etaSeconds: this.getETA(),
            progressPercent,
            stageProgress: this.getStageProgress()
        };
    }

    /**
     * Dispatch an emergency vehicle
     * @param {string} type - 'ambulance', 'fire', or 'police'
     * @param {string} route - 'north', 'east', 'south', or 'west'
     * @param {number} eta - Estimated time of arrival in seconds
     */
    dispatch(type, route, eta = 15) {
        if (!this.config.enabled) {
            this.log.warn('Emergency dispatch attempted but system disabled');
            return false;
        }

        const priority = this.config.priorityLevels[type] || 1;
        const normalizedRoute = this.estimateRoute(route);
        const normalizedEta = Number.isFinite(Number(eta)) ? Math.max(0, Number(eta)) : 15;

        const emergency = {
            id: Date.now(),
            type,
            route: normalizedRoute,
            eta: normalizedEta,
            priority,
            dispatchedAt: Date.now()
        };

        this.log.info('Emergency dispatched', emergency);

        if (this.active) {
            if (this.stage === EMERGENCY_STAGES.RECOVERY_WAIT) {
                this.log.info('New emergency received during recovery; starting fresh preemption', emergency);
                this.currentEmergency = null;
                this.active = false;
                this.stage = EMERGENCY_STAGES.IDLE;
                this.stageElapsed = 0;
                return this.startEmergency(emergency);
            }

            // Add to queue if another emergency is active
            this.emergencyQueue.push(emergency);
            this.emergencyQueue.sort((a, b) => {
                if (b.priority !== a.priority) return b.priority - a.priority;
                return a.eta - b.eta;
            });
            this.log.info('Emergency queued', { queueLength: this.emergencyQueue.length });
            return true;
        }

        // Start emergency sequence
        return this.startEmergency(emergency);
    }

    /**
     * Start emergency preemption sequence
     */
    startEmergency(emergency) {
        this.active = true;
        this.currentEmergency = emergency;
        this.preemptedPhase = this.trafficController.currentPhase;
        this.preemptedElapsed = this.trafficController.elapsed;
        this.resumePhase = this.getNextGreenPhase(this.preemptedPhase);
        this.stageElapsed = 0;  // Reset stage timer

        // Check if we need to honor minimum green
        this.minGreenRemaining = this.calculateMinGreenRemaining();
        this.sequenceDurations = {
            minGreen: this.minGreenRemaining,
            clearance: this.config.clearanceDuration,
            priority: this.config.priorityDuration,
            recovery: this.config.recoveryDuration
        };

        // Set traffic controller to emergency mode before forcing any EVP phase
        this.trafficController.setMode('emergency_preempt');

        if (this.minGreenRemaining > 0) {
            // Honor minimum green before preemption
            this.stage = EMERGENCY_STAGES.MIN_GREEN;
            this.log.info('Honoring minimum green', {
                remaining: this.minGreenRemaining
            });
        } else {
            this.beginClearance();
        }

        return true;
    }

    /**
     * Calculate remaining minimum green time
     */
    calculateMinGreenRemaining() {
        const phase = SIGNAL_PHASES[this.preemptedPhase];
        if (!phase || phase.movements.length === 0) {
            return 0;
        }

        const minDuration = this.config.minGreenDelay;
        return Math.max(0, minDuration - this.preemptedElapsed);
    }

    /**
     * Get the next green phase after the current one
     */
    getNextGreenPhase(currentPhase) {
        let candidate = currentPhase;
        const visited = new Set();

        while (candidate && SIGNAL_PHASES[candidate] && !visited.has(candidate)) {
            visited.add(candidate);
            candidate = SIGNAL_PHASES[candidate].next || 'PHASE_1';

            const phase = SIGNAL_PHASES[candidate];
            if (phase?.movements?.length > 0) {
                return candidate;
            }
        }

        return 'PHASE_1';
    }

    /**
     * Update emergency state - called every tick
     */
    update(deltaSeconds) {
        if (!this.active) {
            return;
        }

        this.stageElapsed += deltaSeconds;

        switch (this.stage) {
            case EMERGENCY_STAGES.MIN_GREEN:
                this.updateMinGreen(this.stageElapsed);
                break;

            case EMERGENCY_STAGES.CLEARANCE:
                this.updateClearance(this.stageElapsed);
                break;

            case EMERGENCY_STAGES.PRIORITY:
                this.updatePriority(this.stageElapsed);
                break;

            case EMERGENCY_STAGES.RECOVERY_WAIT:
                this.updateRecoveryWait(this.stageElapsed);
                break;
        }
    }

    /**
     * Update minimum green stage
     */
    updateMinGreen(stageElapsed) {
        const remaining = this.minGreenRemaining - stageElapsed;

        if (remaining <= 0) {
            this.log.info('Minimum green satisfied, starting clearance');
            this.beginClearance();
        }
    }

    /**
     * Begin all-red clearance before emergency priority green
     */
    beginClearance() {
        this.transitionTo(EMERGENCY_STAGES.CLEARANCE);
        this.trafficController.forcePhase('EMERGENCY_CLEAR', this.config.clearanceDuration);
        this.log.info('Starting emergency all-red clearance');
    }

    /**
     * Update clearance stage
     */
    updateClearance(stageElapsed) {
        if (stageElapsed >= this.config.clearanceDuration) {
            this.log.info('Clearance complete, starting priority phase');
            this.transitionTo(EMERGENCY_STAGES.PRIORITY);

            // Force green for emergency route
            const phaseName = this.getPhaseForRoute(this.currentEmergency.route);
            this.trafficController.forcePhase(phaseName, this.config.priorityDuration);
        }
    }

    updatePriority(stageElapsed) {
        // Step 5: Hold until clear (sensor confirms vehicle passed junction box)
        let isCleared = false;
        if (this.vehicleSimulator && this.currentEmergency) {
            const activeVehicles = this.vehicleSimulator.vehicles;
            let emergencyFound = false;
            for (const vehicle of activeVehicles.values()) {
                if ((vehicle.type === 'ambulance' || vehicle.type === 'fire' || vehicle.type === 'police' || vehicle.id.startsWith('E')) &&
                    vehicle.arm === this.currentEmergency.route) {
                    emergencyFound = true;
                    break;
                }
            }
            if (!emergencyFound) {
                isCleared = true;
            }
        } else {
            // Fallback to time-based if simulator reference is not set
            isCleared = stageElapsed >= this.config.priorityDuration;
        }

        // Apply a maximum safety duration (e.g. 30s or config.priorityDuration) to prevent starvation
        const maxDuration = Math.max(30, this.config.priorityDuration);
        if (isCleared || stageElapsed >= maxDuration) {
            this.log.info('Emergency vehicle cleared, starting recovery', {
                elapsed: stageElapsed,
                clearedBySensor: isCleared && this.vehicleSimulator !== undefined
            });
            this.transitionTo(EMERGENCY_STAGES.RECOVERY_WAIT);
            this.trafficController.forcePhase('EMERGENCY_CLEAR', this.config.recoveryDuration);
        }
    }

    /**
     * Update recovery wait stage - dispatcher-owned state, not a signal phase
     * Traffic controller is paused during this stage
     */
    updateRecoveryWait(stageElapsed) {
        if (stageElapsed >= this.config.recoveryDuration) {
            this.completeEmergency();
        }
    }

    /**
     * Transition to a new stage
     */
    transitionTo(stage) {
        this.stage = stage;
        this.stageElapsed = 0;  // Reset accumulated delta timer
    }

    /**
     * Get phase name for a route direction
     */
    getPhaseForRoute(route) {
        const routePhaseMap = {
            north: 'PHASE_1',
            south: 'PHASE_3',
            east: 'PHASE_2',
            west: 'PHASE_4'
        };
        return routePhaseMap[route] || 'PHASE_1';
    }

    /**
     * Complete emergency sequence and check queue
     */
    completeEmergency() {
        this.log.info('Emergency sequence complete', {
            emergency: this.currentEmergency,
            resumedFrom: this.resumePhase
        });

        // Resume normal traffic cycle
        this.trafficController.resumeFromPhase(this.resumePhase);

        // Clear current emergency
        this.currentEmergency = null;
        this.active = false;
        this.stage = EMERGENCY_STAGES.IDLE;
        this.stageElapsed = 0;
        this.minGreenRemaining = 0;

        // Process queued emergencies
        if (this.emergencyQueue.length > 0) {
            const next = this.emergencyQueue.shift();
            this.log.info('Processing next queued emergency', next);
            this.startEmergency(next);
        }
    }

    /**
     * Cancel current emergency (for manual override)
     */
    cancel() {
        this.log.warn('Emergency cancelled manually');

        this.trafficController.resumeFromPhase(this.resumePhase || 'PHASE_1');
        this.currentEmergency = null;
        this.active = false;
        this.stage = EMERGENCY_STAGES.IDLE;
        this.stageElapsed = 0;
        this.minGreenRemaining = 0;
        this.emergencyQueue = [];
    }

    /**
     * Clear emergency queue
     */
    clearQueue() {
        this.emergencyQueue = [];
    }

    /**
     * Detect emergency vehicle via sensor data
     */
    detectEmergency(sensorData) {
        // Check for siren detection
        if (sensorData.sirenDetected) {
            const type = this.classifySiren(sensorData.sirenType);
            const route = this.estimateRoute(sensorData.direction);
            const eta = sensorData.eta || 15;

            this.log.info('Emergency detected via sensor', {
                type,
                route,
                eta
            });

            return this.dispatch(type, route, eta);
        }

        // Check for GPS preemption
        if (sensorData.gpsPreemption) {
            const { type, route, eta } = sensorData.gpsPreemption;
            return this.dispatch(type, route, eta);
        }

        return false;
    }

    /**
     * Classify siren type from audio
     */
    classifySiren(sirenType) {
        const typeMap = {
            'fire': 'fire',
            'ambulance': 'ambulance',
            'police': 'police',
            'default': 'ambulance'
        };
        return typeMap[sirenType] || 'ambulance';
    }

    /**
     * Estimate approach route from direction
     */
    estimateRoute(direction) {
        const routeMap = {
            'north': 'north',
            'south': 'south',
            'east': 'east',
            'west': 'west',
            'N': 'north',
            'S': 'south',
            'E': 'east',
            'W': 'west'
        };
        return routeMap[direction] || 'north';
    }

    /**
     * Get ETA for emergency response
     */
    getETA() {
        if (!this.active) return 0;

        const stageElapsed = this.stageElapsed;
        let remaining = 0;
        const durations = this.sequenceDurations;

        switch (this.stage) {
            case EMERGENCY_STAGES.MIN_GREEN:
                remaining = (durations.minGreen - stageElapsed) +
                    durations.clearance +
                    durations.priority +
                    durations.recovery;
                break;
            case EMERGENCY_STAGES.CLEARANCE:
                remaining = (durations.clearance - stageElapsed) +
                    durations.priority +
                    durations.recovery;
                break;
            case EMERGENCY_STAGES.PRIORITY:
                remaining = (durations.priority - stageElapsed) +
                    durations.recovery;
                break;
            case EMERGENCY_STAGES.RECOVERY_WAIT:
                remaining = durations.recovery - stageElapsed;
                break;
        }

        return Math.ceil(Math.max(0, remaining));
    }

    /**
     * Get progress percentage through emergency sequence
     */
    getProgress() {
        if (!this.active) return 0;

        const durations = this.sequenceDurations;
        const totalDuration = Math.max(1,
            durations.minGreen +
            durations.clearance +
            durations.priority +
            durations.recovery
        );

        const stageElapsed = this.stageElapsed;
        let elapsed = 0;

        switch (this.stage) {
            case EMERGENCY_STAGES.MIN_GREEN:
                elapsed = stageElapsed;
                break;
            case EMERGENCY_STAGES.CLEARANCE:
                elapsed = durations.minGreen + stageElapsed;
                break;
            case EMERGENCY_STAGES.PRIORITY:
                elapsed = durations.minGreen + durations.clearance + stageElapsed;
                break;
            case EMERGENCY_STAGES.RECOVERY_WAIT:
                elapsed = durations.minGreen + durations.clearance + durations.priority + stageElapsed;
                break;
        }

        return Math.min(100, (elapsed / totalDuration) * 100);
    }

    /**
     * Get normalized progress through the current emergency stage
     */
    getStageProgress() {
        if (!this.active) return 0;

        const durations = this.sequenceDurations;
        let duration = 1;

        switch (this.stage) {
            case EMERGENCY_STAGES.MIN_GREEN:
                duration = durations.minGreen || 1;
                break;
            case EMERGENCY_STAGES.CLEARANCE:
                duration = durations.clearance || 1;
                break;
            case EMERGENCY_STAGES.PRIORITY:
                duration = durations.priority || 1;
                break;
            case EMERGENCY_STAGES.RECOVERY_WAIT:
                duration = durations.recovery || 1;
                break;
        }

        return Math.max(0, Math.min(1, this.stageElapsed / duration));
    }
}

module.exports = {
    EmergencyDispatcher,
    EMERGENCY_STAGES,
    PRIORITY_LEVELS
};
