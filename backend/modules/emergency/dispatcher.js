/**
 * Emergency Vehicle Preemption (EVP) Module
 * Handles emergency vehicle detection and priority signal control
 *
 * Based on Tamil Nadu Traffic Control Standards:
 * - Priority hierarchy: Fire > Ambulance > Police
 * - 3s Amber + 2s All-Red clearance
 * - Resume interrupted phase after clearance
 * - Multiple emergency queue handling
 */

const config = require('../../lib/config');
const logger = require('../../lib/logger');
const { TrafficController } = require('../traffic/controller');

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

        this.log.info('Emergency dispatcher initialized');
    }

    /**
     * Get current emergency state
     */
    getState() {
        return {
            active: this.active,
            stage: this.stage,
            currentEmergency: this.currentEmergency,
            queueLength: this.emergencyQueue.length,
            preemptedPhase: this.preemptedPhase,
            resumePhase: this.resumePhase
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

        const emergency = {
            id: Date.now(),
            type,
            route,
            eta,
            priority,
            dispatchedAt: Date.now()
        };

        this.log.info('Emergency dispatched', emergency);

        if (this.active) {
            // Add to queue if another emergency is active
            this.emergencyQueue.push(emergency);
            this.emergencyQueue.sort((a, b) => b.priority - a.priority);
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
        const minGreenRemaining = this.calculateMinGreenRemaining();

        if (minGreenRemaining > 0) {
            // Honor minimum green before preemption
            this.stage = EMERGENCY_STAGES.MIN_GREEN;
            this.log.info('Honoring minimum green', {
                remaining: minGreenRemaining
            });
        } else {
            // Start clearance immediately
            this.stage = EMERGENCY_STAGES.CLEARANCE;
            this.log.info('Starting clearance');
        }
        // stageElapsed already reset to 0 above

        // Set traffic controller to emergency mode
        this.trafficController.setMode('emergency_preempt');

        return true;
    }

    /**
     * Calculate remaining minimum green time
     */
    calculateMinGreenRemaining() {
        if (this.preemptedPhase?.startsWith('CLEAR')) {
            return 0;
        }

        const minDuration = this.config.minGreenDelay;
        return Math.max(0, minDuration - this.preemptedElapsed);
    }

    /**
     * Get the next green phase after the current one
     */
    getNextGreenPhase(currentPhase) {
        const phases = ['PHASE_1', 'PHASE_2', 'PHASE_3', 'PHASE_4'];
        const currentIndex = phases.indexOf(currentPhase);

        if (currentIndex === -1) {
            return 'PHASE_1';
        }

        // Skip clearance phases
        const nextIndex = (currentIndex + 1) % phases.length;
        return phases[nextIndex];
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
        const remaining = this.config.minGreenDelay - stageElapsed;

        if (remaining <= 0) {
            this.log.info('Minimum green satisfied, starting clearance');
            this.transitionTo(EMERGENCY_STAGES.CLEARANCE);
            this.trafficController.forcePhase('EMERGENCY_CLEAR', this.config.clearanceDuration);
        }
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

    /**
     * Update priority green stage
     */
    updatePriority(stageElapsed) {
        if (stageElapsed >= this.config.priorityDuration) {
            this.log.info('Emergency vehicle cleared, starting recovery');
            this.transitionTo(EMERGENCY_STAGES.RECOVERY_WAIT);
            // Traffic controller is now PAUSED - no signal phase forced
            // The dispatcher owns the recovery timing
        }
    }

    /**
     * Update recovery wait stage - dispatcher-owned state, not a signal phase
     * Traffic controller is paused during this stage
     */
    updateRecoveryWait(stageElapsed) {
        if (stageElapsed >= this.config.recoveryDuration) {
            // Resume the interrupted phase after the recovery pause
            this.trafficController.resumeFromPhase(this.resumePhase);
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

        const stageElapsed = (Date.now() - this.stageStartTime) / 1000;
        let remaining = 0;

        switch (this.stage) {
            case EMERGENCY_STAGES.MIN_GREEN:
                remaining = this.config.minGreenDelay - stageElapsed;
                break;
            case EMERGENCY_STAGES.CLEARANCE:
                remaining = this.config.clearanceDuration - stageElapsed + this.config.priorityDuration;
                break;
            case EMERGENCY_STAGES.PRIORITY:
                remaining = this.config.priorityDuration - stageElapsed;
                break;
            case EMERGENCY_STAGES.RECOVERY:
                remaining = this.config.clearanceDuration - stageElapsed;
                break;
        }

        return Math.ceil(Math.max(0, remaining));
    }

    /**
     * Get progress percentage through emergency sequence
     */
    getProgress() {
        if (!this.active) return 0;

        const totalDuration =
            this.config.minGreenDelay +
            this.config.clearanceDuration +
            this.config.priorityDuration +
            this.config.clearanceDuration;

        const stageElapsed = (Date.now() - this.stageStartTime) / 1000;
        let elapsed = 0;

        switch (this.stage) {
            case EMERGENCY_STAGES.MIN_GREEN:
                elapsed = stageElapsed;
                break;
            case EMERGENCY_STAGES.CLEARANCE:
                elapsed = this.config.minGreenDelay + stageElapsed;
                break;
            case EMERGENCY_STAGES.PRIORITY:
                elapsed = this.config.minGreenDelay + this.config.clearanceDuration + stageElapsed;
                break;
            case EMERGENCY_STAGES.RECOVERY:
                elapsed = this.config.minGreenDelay + this.config.clearanceDuration + this.config.priorityDuration + stageElapsed;
                break;
        }

        return Math.min(100, (elapsed / totalDuration) * 100);
    }
}

module.exports = {
    EmergencyDispatcher,
    EMERGENCY_STAGES,
    PRIORITY_LEVELS
};
