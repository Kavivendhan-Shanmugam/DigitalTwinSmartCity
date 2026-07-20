/**
 * Traffic Signal Controller
 * Implements the Fair Dynamic Allocation Algorithm (FDAA) for traffic signal control
 * Based on Tamil Nadu Traffic Control Standards
 *
 * Features:
 * - Webster's method for base cycle length
 * - Dynamic green time allocation based on queue lengths
 * - Priority credit system to prevent starvation
 * - Phase skipping prevention
 * - Emergency vehicle preemption
 */

const config = require('../../lib/config');
const logger = require('../../lib/logger');
const db = require('../../lib/database');

// Constants for signal arms
const ARM_CODES = { north: 'N', south: 'S', east: 'E', west: 'W' };
const CODE_TO_ARM = { N: 'north', S: 'south', E: 'east', W: 'west' };
const TRAFFIC_ARMS = ['north', 'east', 'south', 'west'];

// Movement definitions
const MOVEMENTS = {
    N_STRAIGHT: { arm: 'N', type: 'straight', axis: 'NS' },
    N_LEFT: { arm: 'N', type: 'left', axis: 'NS' },
    N_RIGHT: { arm: 'N', type: 'right', axis: 'NS' },
    S_STRAIGHT: { arm: 'S', type: 'straight', axis: 'NS' },
    S_LEFT: { arm: 'S', type: 'left', axis: 'NS' },
    S_RIGHT: { arm: 'S', type: 'right', axis: 'NS' },
    E_STRAIGHT: { arm: 'E', type: 'straight', axis: 'EW' },
    E_LEFT: { arm: 'E', type: 'left', axis: 'EW' },
    E_RIGHT: { arm: 'E', type: 'right', axis: 'EW' },
    W_STRAIGHT: { arm: 'W', type: 'straight', axis: 'EW' },
    W_LEFT: { arm: 'W', type: 'left', axis: 'EW' },
    W_RIGHT: { arm: 'W', type: 'right', axis: 'EW' }
};

// Safe-default conflict matrix for Scheme A: only one approach arm can receive green
// at a time. Movements from the same approach arm may run together.
const CONFLICT_MATRIX = Object.fromEntries(
    Object.keys(MOVEMENTS).map((movementA) => [
        movementA,
        Object.fromEntries(
            Object.keys(MOVEMENTS).map((movementB) => [
                movementB,
                MOVEMENTS[movementA].arm !== MOVEMENTS[movementB].arm
            ])
        )
    ])
);

// Signal phases with timings
const SIGNAL_PHASES = {
    PHASE_1: {
        label: 'North Arm - Straight/Left/Right',
        movements: ['N_STRAIGHT', 'N_LEFT', 'N_RIGHT'],
        baseDuration: 24,
        minDuration: 15,
        maxDuration: 60,
        extendable: true,
        next: 'CLEAR_1'
    },
    CLEAR_1: {
        label: 'All-Red Clearance',
        movements: [],
        duration: 3,
        extendable: false,
        next: 'PHASE_2'
    },
    PHASE_2: {
        label: 'East Arm - Straight/Left/Right',
        movements: ['E_STRAIGHT', 'E_LEFT', 'E_RIGHT'],
        baseDuration: 24,
        minDuration: 15,
        maxDuration: 60,
        extendable: true,
        next: 'CLEAR_2'
    },
    CLEAR_2: {
        label: 'All-Red Clearance',
        movements: [],
        duration: 3,
        extendable: false,
        next: 'PHASE_3'
    },
    PHASE_3: {
        label: 'South Arm - Straight/Left/Right',
        movements: ['S_STRAIGHT', 'S_LEFT', 'S_RIGHT'],
        baseDuration: 24,
        minDuration: 15,
        maxDuration: 60,
        extendable: true,
        next: 'CLEAR_3'
    },
    CLEAR_3: {
        label: 'All-Red Clearance',
        movements: [],
        duration: 3,
        extendable: false,
        next: 'PHASE_4'
    },
    PHASE_4: {
        label: 'West Arm - Straight/Left/Right',
        movements: ['W_STRAIGHT', 'W_LEFT', 'W_RIGHT'],
        baseDuration: 24,
        minDuration: 15,
        maxDuration: 60,
        extendable: true,
        next: 'CLEAR_4'
    },
    CLEAR_4: {
        label: 'All-Red Clearance',
        movements: [],
        duration: 3,
        extendable: false,
        next: 'PHASE_1'
    },
    // Emergency vehicle preemption phases (used during EVP sequence)
    EMERGENCY_CLEAR: {
        label: 'Emergency All-Red Clearance',
        movements: [],
        duration: 3,
        extendable: false,
        next: null  // Set dynamically by emergency dispatcher
    }
};

class TrafficController {
    constructor(junctionId = 'J1') {
        this.junctionId = junctionId;
        this.log = logger.module(`Traffic:${junctionId}`);

        // Load configuration
        const trafficConfig = config.getSection('traffic');
        this.config = {
            defaultPhaseDuration: trafficConfig.defaultPhaseDuration || 24,
            minPhaseDuration: trafficConfig.minPhaseDuration || 15,
            maxPhaseDuration: trafficConfig.maxPhaseDuration || 60,
            yellowDuration: trafficConfig.yellowDuration || 3,
            allRedDuration: trafficConfig.allRedDuration || 3,
            phaseScheme: trafficConfig.junction?.phaseScheme || 'sequential',
            fdaa: trafficConfig.fdaa || {}
        };

        // State
        this.currentPhase = 'PHASE_1';
        this.elapsed = 0;
        this.mode = 'fixed_time';
        this.manualHold = false;

        // Queue state (vehicle counts per arm)
        this.queues = { north: 0, east: 0, south: 0, west: 0 };

        // Priority credits for FDAA
        this.credits = { north: 0, east: 0, south: 0, west: 0 };

        // Adjusted timings from FDAA
        this.adjustedTimings = {};
        
        // Fallback phases set for sensor failures
        this.fallbackPhases = new Set();

        // Track green times served
        this.cycleStartTime = Date.now();
        this.greenTimesServed = { north: 0, east: 0, south: 0, west: 0 };

        this.validatePhaseDesign();
        this.log.info('Traffic controller initialized', { junctionId });
    }

    /**
     * Validate phase design against the conflict matrix
     */
    validatePhaseDesign() {
        for (const [phaseName, phase] of Object.entries(SIGNAL_PHASES)) {
            const movements = phase.movements || [];

            for (let i = 0; i < movements.length; i += 1) {
                for (let j = i + 1; j < movements.length; j += 1) {
                    if (CONFLICT_MATRIX[movements[i]]?.[movements[j]]) {
                        throw new Error(`Unsafe conflicting movements in ${phaseName}: ${movements[i]} and ${movements[j]}`);
                    }
                }
            }
        }
    }

    /**
     * Get current signal state
     */
    getState() {
        return {
            junctionId: this.junctionId,
            currentPhase: this.currentPhase,
            phaseScheme: this.config.phaseScheme,
            phaseTimer: this.getRemainingTime(),
            elapsed: this.elapsed,
            mode: this.mode,
            queues: { ...this.queues },
            credits: { ...this.credits },
            signals: this.getSignalStates(),
            activeMovements: this.getActiveMovements(),
            fallbackPhases: Array.from(this.fallbackPhases),
            config: {
                minPhaseDuration: this.config.minPhaseDuration,
                maxPhaseDuration: this.config.maxPhaseDuration,
                yellowDuration: this.config.yellowDuration,
                allRedDuration: this.config.allRedDuration,
                fdaa: {
                    enabled: this.config.fdaa.enabled
                }
            }
        };
    }

    /**
     * Get remaining time in current phase
     */
    getRemainingTime() {
        const duration = this.getPhaseDuration(this.currentPhase);
        return Math.max(0, duration - this.elapsed);
    }

    /**
     * Get configured duration for a phase
     */
    getPhaseDuration(phaseName) {
        const phase = SIGNAL_PHASES[phaseName];
        if (!phase) return 0;

        if (this.adjustedTimings[phaseName] !== undefined) {
            return this.adjustedTimings[phaseName];
        }

        if (phaseName?.startsWith('CLEAR')) {
            return this.config.allRedDuration;
        }

        return phase.baseDuration || phase.duration || this.config.defaultPhaseDuration;
    }

    /**
     * Get signal states for all arms
     */
    getSignalStates() {
        const signals = {};
        const currentPhaseData = SIGNAL_PHASES[this.currentPhase];
        const isClearance = !currentPhaseData || currentPhaseData.movements.length === 0 || this.currentPhase.startsWith('CLEAR');
        const remaining = this.getRemainingTime();

        for (const arm of TRAFFIC_ARMS) {
            const code = ARM_CODES[arm];

            if (isClearance) {
                signals[code] = { straight: 'red', left: 'red', right: 'red' };
            } else {
                const isGreen = currentPhaseData.movements.some(m => MOVEMENTS[m]?.arm === code);
                const isYellow = isGreen && remaining <= this.config.yellowDuration;
                const signal = isYellow ? 'yellow' : isGreen ? 'green' : 'red';

                signals[code] = {
                    straight: signal,
                    left: signal,
                    right: signal
                };
            }
        }

        return signals;
    }

    /**
     * Check if arm was green in previous green phase
     */
    wasGreenInPreviousPhase(arm) {
        return false; // Simplified - would track previous phase in full implementation
    }

    /**
     * Get active movements
     */
    getActiveMovements() {
        const phase = SIGNAL_PHASES[this.currentPhase];
        return phase?.movements || [];
    }

    /**
     * Get aggregate signal state for an arm
     */
    getArmSignal(arm) {
        const signals = this.getSignalStates();
        const code = ARM_CODES[arm];
        const armSignals = signals[code];

        if (!armSignals) return 'red';
        if (Object.values(armSignals).includes('green')) return 'green';
        if (Object.values(armSignals).includes('yellow')) return 'yellow';
        return 'red';
    }

    /**
     * Update queue lengths (from vehicle simulation or sensors)
     */
    updateQueues(queues) {
        for (const arm of TRAFFIC_ARMS) {
            if (queues[arm] !== undefined) {
                this.queues[arm] = Math.max(0, queues[arm]);
            }
        }
    }

    /**
     * Compute optimal cycle length using Webster's Method adaptation
     * C_opt = (1.5 * L + 5) / (1 - Y)
     */
    calculateWebstersCycleLength() {
        const s = this.config.fdaa.saturationFlow || 1800; // saturation flow (default 1800)
        const startupLostTime = 2.0; // 2 seconds startup loss per phase
        const totalClearance = 4 * this.config.allRedDuration; // total all-red/yellow clearance time
        const L = (4 * startupLostTime) + totalClearance; // total lost time (e.g., 20s)

        const phaseMapping = {
            'PHASE_1': 'north',
            'PHASE_2': 'east',
            'PHASE_3': 'south',
            'PHASE_4': 'west'
        };

        let Y = 0;
        for (const [phase, arm] of Object.entries(phaseMapping)) {
            // If the phase is in fallback (degraded sensor), we use a baseline queue size (e.g. 5) as proxy demand
            const queue = this.fallbackPhases.has(phase) ? 5 : (this.queues[arm] || 0);
            
            // Flow estimation: q = max(100, queue * 150) vehicles/hour
            const q = Math.max(100, queue * 150);
            const y_i = q / s;
            Y += y_i;
        }

        // Limit Y to prevent division by zero or extremely high/negative cycle lengths
        Y = Math.min(0.85, Y);

        let C_opt = (1.5 * L + 5) / (1 - Y);

        // Constrain to Tamil Nadu standards (60s to 150s)
        C_opt = Math.max(60, Math.min(C_opt, 150));

        this.log.debug("Webster's optimal cycle length calculated", { Y, L, C_opt });
        return Math.round(C_opt);
    }

    /**
     * Calculate dynamic timing using FDAA
     * Fair Dynamic Allocation Algorithm
     *
     * Based on Tamil Nadu Traffic Control training document:
     * 1. Calculate required green time: G_req = Q * k + credits
     * 2. Apply constraints: G_adj = max(G_min, min(G_req, G_max))
     * 3. Balance excess/shortfall across phases
     * 4. Track credits for fairness
     */
    calculateFDAA() {
        const fdaaConfig = this.config.fdaa;
        if (!fdaaConfig.enabled) {
            return; // Use default timings
        }

        const kFactor = fdaaConfig.kFactor || 2.0;
        const G_min = this.config.minPhaseDuration;
        const G_max = this.config.maxPhaseDuration;

        // Phase mapping
        const phaseMapping = {
            'PHASE_1': 'north',
            'PHASE_2': 'east',
            'PHASE_3': 'south',
            'PHASE_4': 'west'
        };

        // Step 1: Calculate requested times including credits
        const requestedTimes = {};
        for (const [phase, arm] of Object.entries(phaseMapping)) {
            if (this.fallbackPhases.has(phase)) {
                // If North (PHASE_1) has an accident, cap to 20s; otherwise use 30s camera fault fallback
                requestedTimes[phase] = (phase === 'PHASE_1') ? 20 : 30;
            } else {
                const queue = this.queues[arm] || 0;
                const credit = fdaaConfig.enableCredits ? (this.credits[arm] || 0) : 0;
                requestedTimes[phase] = (queue * kFactor) + credit;
            }
        }

        // Step 2: Apply min/max constraints
        const constrainedTimes = {};
        for (const [phase, time] of Object.entries(requestedTimes)) {
            constrainedTimes[phase] = Math.max(G_min, Math.min(time, G_max));
        }

        // Step 3: Calculate total and adjust using Webster's cycle time
        const totalRequested = Object.values(constrainedTimes).reduce((a, b) => a + b, 0);
        const baseTotal = this.calculateWebstersCycleLength();

        this.adjustedTimings = { ...constrainedTimes };

        // Step 4: If total exceeds available time, distribute reduction
        if (totalRequested > baseTotal) {
            const excess = totalRequested - baseTotal;
            const reduciblePhases = Object.entries(constrainedTimes)
                .filter(([phase, time]) => time > G_min && !this.fallbackPhases.has(phase))
                .map(([phase, time]) => ({ phase, time, reduction: time - G_min }));

            const totalReducible = reduciblePhases.reduce((sum, p) => sum + p.reduction, 0);

            if (totalReducible > 0) {
                for (const phaseData of reduciblePhases) {
                    const proportion = phaseData.reduction / totalReducible;
                    const reduction = excess * proportion;
                    this.adjustedTimings[phaseData.phase] = Math.max(G_min, phaseData.time - reduction);

                    // Update credits for phases that were reduced
                    if (fdaaConfig.enableCredits) {
                        const arm = phaseMapping[phaseData.phase];
                        const actualReduction = phaseData.time - this.adjustedTimings[phaseData.phase];
                        this.credits[arm] = (this.credits[arm] || 0) + actualReduction;
                    }
                }
            }
        }

        // Step 5: If total is less, phases below request can accumulate credits
        if (totalRequested < baseTotal && fdaaConfig.enableCredits) {
            for (const [phase, time] of Object.entries(constrainedTimes)) {
                const arm = phaseMapping[phase];
                if (this.adjustedTimings[phase] >= requestedTimes[phase]) {
                    this.credits[arm] = 0; // Reset credit if fully served
                }
            }
        }

        // Decay credits over time
        if (fdaaConfig.enableCredits && fdaaConfig.creditDecay) {
            for (const arm of TRAFFIC_ARMS) {
                this.credits[arm] *= fdaaConfig.creditDecay;
                if (this.credits[arm] < 0.1) this.credits[arm] = 0;
            }
        }

        this.log.debug('FDAA calculated timings', {
            queues: this.queues,
            adjustedTimings: this.adjustedTimings,
            credits: this.credits
        });
    }

    /**
     * Check if should advance to next phase
     */
    shouldAdvance() {
        // Manual hold mode
        if (this.mode === 'manual_override' && this.manualHold) {
            return false;
        }

        // Emergency preempt mode: dispatcher controls every transition
        if (this.mode === 'emergency_preempt') {
            // Dispatcher owns min-green, all-red clearance, priority green, and recovery timing.
            return false;
        }

        // Clearance phases always advance after duration
        if (this.currentPhase.startsWith('CLEAR')) {
            return this.elapsed >= this.getPhaseDuration(this.currentPhase);
        }

        // Get current phase data
        const phase = SIGNAL_PHASES[this.currentPhase];
        if (!phase) return true;

        // Use FDAA-adjusted timing if available
        const duration = this.getPhaseDuration(this.currentPhase);

        // Actuated mode: extend if vehicles still present
        if (this.mode === 'actuated' && phase.extendable) {
            const activeVehicles = this.countActiveVehicles();
            const minDuration = phase.minDuration || this.config.minPhaseDuration;

            if (activeVehicles > 2 && this.elapsed < (phase.maxDuration || this.config.maxPhaseDuration)) {
                return false; // Extend green
            }
            if (this.elapsed < minDuration) {
                return false; // Minimum green required
            }
        }

        // Fixed time or standard check
        return this.elapsed >= duration;
    }

    /**
     * Count active vehicles in green phases
     */
    countActiveVehicles() {
        const phase = SIGNAL_PHASES[this.currentPhase];
        if (!phase) return 0;

        let total = 0;
        for (const movement of phase.movements) {
            const arm = MOVEMENTS[movement]?.arm;
            if (arm) {
                const armName = CODE_TO_ARM[arm];
                total += this.queues[armName] || 0;
            }
        }
        return total;
    }

    /**
     * Advance to next phase
     */
    advance() {
        const phase = SIGNAL_PHASES[this.currentPhase];
        if (!phase) return;

        // Track green time served
        this.trackGreenTime();

        // Move to next phase
        this.currentPhase = phase.next || 'PHASE_1';
        this.elapsed = 0;

        // Recalculate FDAA for new cycle
        if (this.currentPhase === 'PHASE_1') {
            // New cycle started
            this.log.info('New cycle started', {
                junctionId: this.junctionId,
                queues: this.queues,
                credits: this.credits
            });
        }

        this.log.debug('Phase advanced', {
            currentPhase: this.currentPhase,
            elapsed: this.elapsed
        });
    }

    /**
     * Track green time served for KPI
     */
    trackGreenTime() {
        const phase = SIGNAL_PHASES[this.currentPhase];
        if (!phase || phase.movements.length === 0) return;

        for (const movement of phase.movements) {
            const armName = CODE_TO_ARM[MOVEMENTS[movement]?.arm];
            if (armName) {
                this.greenTimesServed[armName] += this.elapsed;
            }
        }
    }

    /**
     * Main update tick
     */
    update(deltaSeconds) {
        this.elapsed += deltaSeconds;

        // Recalculate FDAA at start of each green phase
        if (!this.currentPhase.startsWith('CLEAR') && this.elapsed < 0.1) {
            this.calculateFDAA();
        }

        // Check for phase advancement
        if (this.shouldAdvance()) {
            this.advance();
        }
    }

    /**
     * Set signal mode
     */
    setMode(mode, manualHold = false) {
        const validModes = ['fixed_time', 'actuated', 'emergency_preempt', 'manual_override'];
        if (!validModes.includes(mode)) {
            throw new Error(`Invalid mode: ${mode}`);
        }

        this.mode = mode;
        this.manualHold = manualHold;

        this.log.info('Signal mode changed', { mode, manualHold });
    }

    /**
     * Force a specific phase (for emergency preemption)
     */
    forcePhase(phaseName, duration = null) {
        if (!SIGNAL_PHASES[phaseName]) {
            throw new Error(`Invalid phase: ${phaseName}`);
        }

        this.currentPhase = phaseName;
        this.elapsed = 0;

        if (duration !== null) {
            // Temporarily override duration
            this.adjustedTimings[phaseName] = duration;
        }

        this.log.info('Phase forced', { phaseName, duration });
    }

    /**
     * Resume normal cycle after emergency
     */
    resumeFromPhase(phaseName) {
        if (!SIGNAL_PHASES[phaseName]) {
            phaseName = 'PHASE_1';
        }

        this.currentPhase = phaseName;
        this.elapsed = 0;
        delete this.adjustedTimings.EMERGENCY_CLEAR;
        this.mode = 'fixed_time';
        this.manualHold = false;

        this.calculateFDAA();

        this.log.info('Normal cycle resumed', { phase: phaseName });
    }

    /**
     * Get statistics for dashboard
     */
    getStatistics() {
        const phase = SIGNAL_PHASES[this.currentPhase];
        const greenArms = [...new Set(phase?.movements.map(m => CODE_TO_ARM[MOVEMENTS[m]?.arm]) || [])];

        return {
            junctionId: this.junctionId,
            phase: this.currentPhase,
            phaseLabel: phase?.label || '',
            remaining: this.getRemainingTime(),
            mode: this.mode,
            queues: this.queues,
            totalQueue: Object.values(this.queues).reduce((a, b) => a + b, 0),
            density: this.calculateDensity(),
            greenArms,
            redArms: TRAFFIC_ARMS.filter(a => !greenArms.includes(a))
        };
    }

    /**
     * Calculate traffic density
     */
    calculateDensity() {
        const total = Object.values(this.queues).reduce((a, b) => a + b, 0);
        const maxQueue = 80; // 4 arms * 20 max per lane
        return Math.min(100, (total / maxQueue) * 100);
    }
}

module.exports = {
    TrafficController,
    SIGNAL_PHASES,
    MOVEMENTS,
    CONFLICT_MATRIX,
    TRAFFIC_ARMS,
    ARM_CODES,
    CODE_TO_ARM
};
