/**
 * Telemetry Module
 * Handles sensor data collection and simulation
 */

const config = require('../../lib/config');
const logger = require('../../lib/logger');
const db = require('../../lib/database');

class TelemetrySimulator {
    constructor() {
        this.log = logger.module('Telemetry');

        // Load configuration
        const envConfig = config.getSection('sensors')?.environmental || {};
        const simConfig = config.getSection('simulation') || {};

        this.config = {
            reportInterval: envConfig.reportInterval || 5000,
            tickRate: simConfig.tickRate || 1000
        };

        // State
        this.tick = 0;
        this.liveTelemetryUntil = 0;

        // Telemetry data
        this.telemetry = {
            environment: {
                temperature: 30.2,
                humidity: 61.4,
                airQuality: 74,
                light: 680,
                waterLevel: 74.5
            },
            power: {
                voltage: 12.08,
                current: 1.64,
                watts: 19.8,
                gridLoad: 42
            },
            network: {
                rssi: -73,
                packetLoss: 0.4,
                latency: 48
            }
        };

        // Node status
        this.nodes = {
            environment: { online: true, lastSeen: Date.now() },
            power: { online: true, lastSeen: Date.now() },
            gateway: { online: true, lastSeen: Date.now() }
        };

        this.log.info('Telemetry simulator initialized');
    }

    /**
     * Get current telemetry
     */
    getTelemetry() {
        return { ...this.telemetry };
    }

    /**
     * Get node status
     */
    getNodes() {
        return { ...this.nodes };
    }

    /**
     * Submit hardware telemetry
     */
    submitHardwareTelemetry(nodeId, data) {
        if (!['environment', 'power'].includes(nodeId)) {
            throw new Error(`Unknown node: ${nodeId}`);
        }

        // Update telemetry from hardware
        if (data.temperature !== undefined) {
            this.telemetry[nodeId].temperature = data.temperature;
        }
        if (data.humidity !== undefined) {
            this.telemetry[nodeId].humidity = data.humidity;
        }
        if (data.airQuality !== undefined) {
            this.telemetry[nodeId].airQuality = data.airQuality;
        }
        if (data.light !== undefined) {
            this.telemetry[nodeId].light = data.light;
        }
        if (data.voltage !== undefined) {
            this.telemetry[nodeId].voltage = data.voltage;
        }
        if (data.current !== undefined) {
            this.telemetry[nodeId].current = data.current;
        }
        if (data.watts !== undefined) {
            this.telemetry[nodeId].watts = data.watts;
        }
        if (data.gridLoad !== undefined) {
            this.telemetry[nodeId].gridLoad = data.gridLoad;
        }

        // Update node status
        this.nodes[nodeId].online = true;
        this.nodes[nodeId].lastSeen = Date.now();

        // Extend hardware mode timeout
        this.liveTelemetryUntil = Date.now() + (config.get('iot.hardwareModeTimeout') || 10000);

        this.log.debug('Hardware telemetry received', { nodeId, data });

        // Store in database
        try {
            db.insertTelemetry({
                nodeId,
                ...data,
                source: 'hardware'
            });
        } catch (err) {
            this.log.warn('Failed to store telemetry', { error: err.message });
        }

        return true;
    }

    /**
     * Check if in hardware mode
     */
    isHardwareMode() {
        return Date.now() < this.liveTelemetryUntil;
    }

    /**
     * Get current mode
     */
    getMode() {
        return this.isHardwareMode() ? 'HARDWARE' : 'SIMULATION';
    }

    /**
     * Update simulation (called every tick)
     */
    updateSimulation(deltaSeconds) {
        this.tick++;

        // Skip simulation if in hardware mode
        if (this.isHardwareMode()) {
            return;
        }

        const tickSeconds = deltaSeconds || 1;
        const wave = Math.sin(this.tick / 18);

        // Environment simulation
        this.telemetry.environment.temperature = this.clamp(
            30.2 + wave * 1.3 + (Math.random() - 0.5) * 0.36,
            18, 55
        );
        this.telemetry.environment.humidity = this.clamp(
            61 - wave * 2.6 + (Math.random() - 0.5) * 0.8,
            15, 98
        );
        this.telemetry.environment.airQuality = this.clamp(
            72 + (Math.random() - 0.5) * 6,
            0, 500
        );
        this.telemetry.environment.waterLevel = this.clamp(
            74.5 + Math.sin(this.tick / 24) * 3.5 + (Math.random() - 0.5) * 0.6,
            0, 100
        );

        // Light based on time of day
        const hour = new Date().getHours();
        const isNight = hour < 6 || hour >= 18;
        this.telemetry.environment.light = isNight
            ? this.randomBetween(8, 34)
            : this.randomBetween(610, 760);

        // Power simulation
        this.telemetry.power.gridLoad = this.clamp(
            42 + Math.sin(this.tick / 13) * 5,
            5, 100
        );
        this.telemetry.power.voltage = this.clamp(
            12.08 + (Math.random() - 0.5) * 0.1,
            8.5, 13
        );
        this.telemetry.power.current = this.clamp(
            1.55 + this.telemetry.power.gridLoad * 0.018 + (Math.random() - 0.5) * 0.12,
            0, 6
        );
        this.telemetry.power.watts = this.telemetry.power.voltage * this.telemetry.power.current;

        // Network simulation
        this.telemetry.network.rssi = this.clamp(
            -72 + (Math.random() - 0.5) * 7,
            -122, -45
        );
        this.telemetry.network.packetLoss = this.clamp(
            0.35 + Math.random() * 0.35,
            0, 35
        );
        this.telemetry.network.latency = Math.round(this.clamp(
            42 + (Math.random() - 0.5) * 26,
            20, 360
        ));
    }

    /**
     * Clamp value between min and max
     */
    clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    /**
     * Random between two values
     */
    randomBetween(min, max) {
        return min + Math.random() * (max - min);
    }

    /**
     * Get data snapshot
     */
    getSnapshot() {
        return {
            environment: {
                temperature: Math.round(this.telemetry.environment.temperature * 10) / 10,
                humidity: Math.round(this.telemetry.environment.humidity * 10) / 10,
                airQuality: Math.round(this.telemetry.environment.airQuality),
                light: Math.round(this.telemetry.environment.light),
                waterLevel: Math.round(this.telemetry.environment.waterLevel * 10) / 10
            },
            power: {
                voltage: Math.round(this.telemetry.power.voltage * 100) / 100,
                current: Math.round(this.telemetry.power.current * 100) / 100,
                watts: Math.round(this.telemetry.power.watts),
                gridLoad: Math.round(this.telemetry.power.gridLoad)
            },
            network: {
                rssi: Math.round(this.telemetry.network.rssi),
                packetLoss: Math.round(this.telemetry.network.packetLoss * 100) / 100,
                latency: this.telemetry.network.latency
            },
            nodes: { ...this.nodes },
            mode: this.getMode()
        };
    }
}

module.exports = { TelemetrySimulator };
