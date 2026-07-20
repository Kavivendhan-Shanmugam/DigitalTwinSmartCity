/**
 * Junction Manager
 * Owns all runtime state for one or more junctions.
 */

const logger = require('../../lib/logger');
const db = require('../../lib/database');
const { TrafficController } = require('../traffic');
const { EmergencyDispatcher } = require('../emergency');
const { VehicleSimulator } = require('../vehicles');

const DEFAULT_ARMS = ['north', 'south', 'east', 'west'];

class JunctionManager {
    constructor(options = {}) {
        this.log = logger.module('Junctions');
        this.primaryJunctionId = options.primaryJunctionId || 'J1';
        this.junctions = new Map();

        // Backward-compatible view used by older routes/helpers.
        this.controllers = new Map();
    }

    /**
     * Register a junction dynamically. Existing junctions are updated in-place.
     */
    registerJunction(id, options = {}) {
        const junctionId = this.normalizeId(id);
        if (!junctionId) {
            throw new Error('Junction id is required');
        }

        if (this.junctions.has(junctionId)) {
            const existing = this.junctions.get(junctionId);
            existing.meta = { ...existing.meta, ...this.buildMetadata(junctionId, options) };
            this.persistMetadata(existing.meta);
            return existing;
        }

        const trafficController = new TrafficController(junctionId);
        const emergencyDispatcher = new EmergencyDispatcher(trafficController);
        const vehicleSimulator = new VehicleSimulator(junctionId);
        emergencyDispatcher.vehicleSimulator = vehicleSimulator;

        const record = {
            id: junctionId,
            meta: this.buildMetadata(junctionId, options),
            trafficController,
            emergencyDispatcher,
            vehicleSimulator
        };

        this.junctions.set(junctionId, record);
        this.controllers.set(junctionId, trafficController);
        this.persistMetadata(record.meta);

        if (!this.junctions.has(this.primaryJunctionId)) {
            this.primaryJunctionId = junctionId;
        }

        this.log.info('Junction registered', { id: junctionId });
        return record;
    }

    /**
     * Register a configured list of junction ids.
     */
    registerInitial(junctionIds = []) {
        const ids = Array.isArray(junctionIds) && junctionIds.length ? junctionIds : [this.primaryJunctionId];
        for (const id of ids) {
            this.registerJunction(id);
        }

        if (!this.junctions.has(this.primaryJunctionId)) {
            this.registerJunction(this.primaryJunctionId);
        }
    }

    normalizeId(id) {
        return String(id || '').trim();
    }

    buildMetadata(id, options = {}) {
        return {
            id,
            name: options.name || `Junction ${id}`,
            x: Number(options.x ?? 0),
            y: Number(options.y ?? 0),
            type: options.type || 'four_way',
            status: options.status || 'online'
        };
    }

    persistMetadata(meta) {
        try {
            if (db.initialized) {
                db.upsertJunction(meta);
            }
        } catch (err) {
            this.log.warn('Failed to persist junction metadata', { id: meta.id, error: err.message });
        }
    }

    get(id = this.primaryJunctionId) {
        return this.junctions.get(this.normalizeId(id));
    }

    require(id = this.primaryJunctionId) {
        const junction = this.get(id);
        if (!junction) {
            throw new Error(`Junction not found: ${id}`);
        }
        return junction;
    }

    getPrimary() {
        return this.require(this.primaryJunctionId);
    }

    values() {
        return Array.from(this.junctions.values());
    }

    updateAll(deltaSeconds, weatherEffects = {}) {
        for (const junction of this.values()) {
            this.updateJunction(junction, deltaSeconds, weatherEffects);
        }
    }

    updateJunction(junction, deltaSeconds, weatherEffects = {}) {
        const { trafficController, emergencyDispatcher, vehicleSimulator } = junction;

        trafficController.update(deltaSeconds);
        emergencyDispatcher.update(deltaSeconds);

        for (const arm of DEFAULT_ARMS) {
            vehicleSimulator.setSignalState(arm, trafficController.getArmSignal(arm));
        }

        vehicleSimulator.update(deltaSeconds, weatherEffects.speedMultiplier || 1);
        vehicleSimulator.handleSpawning(deltaSeconds);
        trafficController.updateQueues(vehicleSimulator.getQueueCounts());
    }

    dispatchEmergency(junctionId, type, route = 'north', eta = 15) {
        const junction = this.get(junctionId);
        if (!junction) return false;

        const normalizedRoute = junction.emergencyDispatcher.estimateRoute(route);
        const result = junction.emergencyDispatcher.dispatch(type, normalizedRoute, eta);
        if (!result) return false;

        junction.vehicleSimulator.spawnEmergencyVehicle(type, normalizedRoute);
        return true;
    }

    cancelEmergency(junctionId = this.primaryJunctionId) {
        const junction = this.get(junctionId);
        if (!junction) return false;

        junction.emergencyDispatcher.cancel();
        return true;
    }

    setSignalMode(junctionId, mode, manualHold = false) {
        const junction = this.require(junctionId);
        junction.trafficController.setMode(mode, manualHold);
        return junction.trafficController.getState();
    }

    recoverAll() {
        for (const junction of this.values()) {
            junction.trafficController.setMode('fixed_time');
            junction.trafficController.resumeFromPhase('PHASE_1');
            junction.emergencyDispatcher.cancel();

            for (const [id] of junction.vehicleSimulator.vehicles) {
                if (Math.random() > 0.5) {
                    junction.vehicleSimulator.vehicles.delete(id);
                }
            }
            junction.vehicleSimulator.getQueueCounts();
        }
    }

    getJunctionState(id = this.primaryJunctionId) {
        const junction = this.require(id);
        const trafficState = junction.trafficController.getState();

        return {
            ...trafficState,
            id: junction.id,
            name: junction.meta.name,
            type: junction.meta.type,
            status: junction.meta.status,
            location: { x: junction.meta.x, y: junction.meta.y },
            emergency: junction.emergencyDispatcher.getState(),
            vehicles: junction.vehicleSimulator.getStatistics()
        };
    }

    getStatistics(id) {
        const junction = this.require(id);
        return {
            id: junction.id,
            name: junction.meta.name,
            type: junction.meta.type,
            status: junction.meta.status,
            location: { x: junction.meta.x, y: junction.meta.y },
            ...junction.trafficController.getStatistics(),
            emergency: junction.emergencyDispatcher.getState(),
            vehicles: junction.vehicleSimulator.getStatistics()
        };
    }

    getAllStatistics() {
        return this.values().map(junction => this.getStatistics(junction.id));
    }

    getEmergencyState(id = this.primaryJunctionId) {
        return this.require(id).emergencyDispatcher.getState();
    }

    getActiveVehicles(id = null) {
        const junctions = id ? [this.require(id)] : this.values();
        return junctions.flatMap(junction =>
            junction.vehicleSimulator.getActiveVehicles().map(vehicle => ({
                ...vehicle,
                junctionId: junction.id
            }))
        );
    }
}

module.exports = { JunctionManager };
