/**
 * Vehicle Simulation Module
 * Simulates vehicles moving through the traffic network
 *
 * Features:
 * - Multiple vehicle types (car, bus, truck, ambulance, fire, police)
 * - Queue management per lane
 * - Spawn/despawn based on traffic demand
 * - Speed affected by weather and signal states
 */

const config = require('../../lib/config');
const logger = require('../../lib/logger');
const db = require('../../lib/database');

const VEHICLE_TYPES = {
    car: { speed: 40, length: 4, width: 1.8, probability: 0.6 },
    bus: { speed: 30, length: 12, width: 2.5, probability: 0.1 },
    truck: { speed: 25, length: 8, width: 2.2, probability: 0.1 },
    motorcycle: { speed: 45, length: 2, width: 0.8, probability: 0.15 },
    taxi: { speed: 40, length: 4, width: 1.8, probability: 0.1 },
    delivery: { speed: 30, length: 6, width: 2, probability: 0.1 },
    ev: { speed: 45, length: 4, width: 1.8, probability: 0.15 }
};

const EMERGENCY_TYPES = {
    ambulance: { speed: 60, length: 5, width: 2, priority: 'high', color: '#ff4161' },
    fire: { speed: 50, length: 8, width: 2.5, priority: 'high', color: '#ff7a45' },
    police: { speed: 55, length: 5, width: 2, priority: 'medium', color: '#468cff' }
};

const LANE_CONFIGS = {
    straight: { offset: 0 },
    left: { offset: -2.5 },
    right: { offset: 2.5 }
};

class Vehicle {
    constructor(id, type, lane, arm, position = 0) {
        this.id = id;
        this.type = type;
        this.lane = lane;
        this.arm = arm; // north, south, east, west
        this.position = position; // Distance from intersection
        this.speed = 0;
        this.targetSpeed = VEHICLE_TYPES[type]?.speed || 40;
        this.length = VEHICLE_TYPES[type]?.length || 4;
        this.width = VEHICLE_TYPES[type]?.width || 1.8;
        this.state = 'moving'; // moving, stopped, cleared
        this.stoppedTime = 0;
        this.waitTime = 0;
        this.maxWait = 0;
        this.color = null;
    }

    update(deltaSeconds, signalState, weatherMultiplier = 1) {
        const targetSpeed = this.targetSpeed * weatherMultiplier;

        if (signalState === 'red' && this.position <= 50) {
            // Stop for red signal
            this.speed = Math.max(0, this.speed - 5 * deltaSeconds);
            this.state = 'stopped';
            this.stoppedTime += deltaSeconds;
        } else if (signalState === 'yellow' && this.position <= 30) {
            // Slow down for yellow
            this.speed = Math.max(0, this.speed - 3 * deltaSeconds);
            if (this.speed === 0) this.state = 'stopped';
        } else {
            // Accelerate to target speed
            this.speed = Math.min(targetSpeed, this.speed + 3 * deltaSeconds);
            this.state = 'moving';
        }

        // Update position
        this.position += this.speed * deltaSeconds / 3.6; // km/h to m/s

        // Track wait time
        if (this.state === 'stopped') {
            this.waitTime += deltaSeconds;
            this.maxWait = Math.max(this.maxWait, this.waitTime);
        } else {
            this.waitTime = 0;
        }

        // Check if cleared intersection
        if (this.position > 100) {
            this.state = 'cleared';
        }
    }

    toJSON() {
        return {
            id: this.id,
            type: this.type,
            lane: this.lane,
            arm: this.arm,
            position: Math.round(this.position * 10) / 10,
            speed: Math.round(this.speed),
            state: this.state,
            waitTime: Math.round(this.waitTime * 10) / 10
        };
    }
}

class VehicleSimulator {
    constructor(junctionId = 'J1') {
        this.junctionId = junctionId;
        this.log = logger.module(`Vehicles:${junctionId}`);

        // Load configuration
        const vehicleConfig = config.getSection('vehicles');
        const trafficConfig = config.getSection('traffic');

        this.config = {
            spawnRate: vehicleConfig.spawnRate || 2,
            vehicleTypes: vehicleConfig.types || Object.keys(VEHICLE_TYPES),
            speeds: vehicleConfig.speeds || {},
            maxPerLane: trafficConfig.vehicle?.maxPerLane || 20,
            arrivalRateBase: trafficConfig.vehicle?.arrivalRateBase || 1.0,
            saturationFlow: trafficConfig.vehicle?.saturationFlow || 1800
        };

        // Vehicle state
        this.vehicles = new Map();
        this.vehicleIdCounter = 0;

        // Queue state (for traffic controller)
        this.queues = { north: 0, east: 0, south: 0, west: 0 };

        // Spawn timers
        this.spawnTimers = { north: 0, east: 0, south: 0, west: 0 };
        this.spawnRates = { north: 1.0, east: 1.2, south: 0.9, west: 1.1 };

        // Statistics
        this.stats = {
            totalSpawned: 0,
            totalCleared: 0,
            avgWaitTime: 0,
            maxWaitTime: 0
        };

        this.log.info('Vehicle simulator initialized', { junctionId });
    }

    /**
     * Set signal state for an arm
     */
    setSignalState(arm, state) {
        // This will be updated by the traffic controller
        this.signalStates = this.signalStates || {};
        this.signalStates[arm] = state;
    }

    /**
     * Get queue count for an arm
     */
    getQueueCount(arm) {
        return this.queues[arm];
    }

    /**
     * Get all vehicle counts per arm
     */
    getQueueCounts() {
        const counts = { north: 0, east: 0, south: 0, west: 0 };

        for (const vehicle of this.vehicles.values()) {
            if (vehicle.state !== 'cleared' && vehicle.position < 150) {
                counts[vehicle.arm]++;
            }
        }

        this.queues = counts;
        return counts;
    }

    /**
     * Spawn a new vehicle
     */
    spawnVehicle(arm = null) {
        // Select arm if not specified
        if (!arm) {
            const arms = ['north', 'east', 'south', 'west'];
            arm = arms[Math.floor(Math.random() * arms.length)];
        }

        // Check max vehicles per lane
        if (this.queues[arm] >= this.config.maxPerLane) {
            return null;
        }

        // Select vehicle type
        const type = this.selectVehicleType();

        // Select lane (straight, left, right)
        const lanes = ['straight', 'left', 'right'];
        const lane = lanes[Math.floor(Math.random() * lanes.length)];

        // Create vehicle
        const id = `V${++this.vehicleIdCounter}`;
        const vehicle = new Vehicle(id, type, lane, arm, -50 - Math.random() * 100);

        this.vehicles.set(id, vehicle);
        this.stats.totalSpawned++;

        this.log.debug('Vehicle spawned', { id, type, arm, lane });

        return vehicle;
    }

    /**
     * Select vehicle type based on probabilities
     */
    selectVehicleType() {
        const rand = Math.random();
        let cumulative = 0;

        for (const [type, properties] of Object.entries(VEHICLE_TYPES)) {
            cumulative += properties.probability;
            if (rand <= cumulative) {
                return type;
            }
        }

        return 'car';
    }

    /**
     * Spawn emergency vehicle
     */
    spawnEmergencyVehicle(type, arm) {
        if (!EMERGENCY_TYPES[type]) {
            this.log.warn('Unknown emergency type', { type });
            return null;
        }

        const id = `E${type[0].toUpperCase()}${++this.vehicleIdCounter}`;
        const vehicle = new Vehicle(id, type, 'straight', arm, -50);
        vehicle.targetSpeed = EMERGENCY_TYPES[type].speed;
        vehicle.length = EMERGENCY_TYPES[type].length;
        vehicle.width = EMERGENCY_TYPES[type].width;
        vehicle.color = EMERGENCY_TYPES[type].color;
        vehicle.state = 'emergency';

        this.vehicles.set(id, vehicle);
        this.log.info('Emergency vehicle spawned', { id, type, arm });

        return vehicle;
    }

    /**
     * Update all vehicles
     */
    update(deltaSeconds, weatherMultiplier = 1) {
        const toRemove = [];

        for (const [id, vehicle] of this.vehicles) {
            const signalState = this.signalStates?.[vehicle.arm] || 'red';
            vehicle.update(deltaSeconds, signalState, weatherMultiplier);

            if (vehicle.state === 'cleared') {
                this.stats.totalCleared++;
                this.stats.maxWaitTime = Math.max(this.stats.maxWaitTime, vehicle.maxWait);
                toRemove.push(id);
            }
        }

        // Remove cleared vehicles
        for (const id of toRemove) {
            this.vehicles.delete(id);
        }

        // Update queue counts
        this.getQueueCounts();
    }

    /**
     * Handle spawning based on timers
     */
    handleSpawning(deltaSeconds, congestionBoost = 0) {
        for (const arm of ['north', 'east', 'south', 'west']) {
            const rate = this.spawnRates[arm] * this.config.arrivalRateBase + congestionBoost * 0.5;
            const interval = 1 / rate; // Seconds between spawns

            this.spawnTimers[arm] += deltaSeconds;

            if (this.spawnTimers[arm] >= interval) {
                this.spawnTimers[arm] = 0;

                // Random chance to spawn
                if (Math.random() < 0.8) {
                    this.spawnVehicle(arm);
                }
            }
        }
    }

    /**
     * Get vehicles at a specific position
     */
    getVehiclesNear(position, arm, tolerance = 10) {
        const result = [];
        for (const vehicle of this.vehicles.values()) {
            if (vehicle.arm === arm && Math.abs(vehicle.position - position) < tolerance) {
                result.push(vehicle);
            }
        }
        return result;
    }

    /**
     * Get all active vehicles
     */
    getActiveVehicles() {
        return Array.from(this.vehicles.values())
            .filter(v => v.state !== 'cleared')
            .map(v => v.toJSON());
    }

    /**
     * Get statistics
     */
    getStatistics() {
        const totalActive = this.vehicles.size;
        const totalWaitTime = Array.from(this.vehicles.values())
            .reduce((sum, v) => sum + v.waitTime, 0);

        return {
            junctionId: this.junctionId,
            activeVehicles: totalActive,
            queues: { ...this.queues },
            totalSpawned: this.stats.totalSpawned,
            totalCleared: this.stats.totalCleared,
            avgWaitTime: totalActive > 0 ? totalWaitTime / totalActive : 0,
            maxWaitTime: this.stats.maxWaitTime
        };
    }

    /**
     * Clear all vehicles (for testing or reset)
     */
    clear() {
        const count = this.vehicles.size;
        this.vehicles.clear();
        this.queues = { north: 0, east: 0, south: 0, west: 0 };
        this.log.info('All vehicles cleared', { count });
    }
}

module.exports = {
    VehicleSimulator,
    Vehicle,
    VEHICLE_TYPES,
    EMERGENCY_TYPES
};
