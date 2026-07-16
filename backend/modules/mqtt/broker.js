/**
 * MQTT Integration Service
 * Publishes backend telemetry and accepts inbound sensor readings.
 */

const config = require('../../lib/config');
const logger = require('../../lib/logger');
const { validateTelemetry, ValidationError } = require('../../lib/validation');

class MqttBrokerIntegration {
    constructor({ telemetrySimulator, getSnapshot } = {}) {
        this.log = logger.module('MQTT');
        this.telemetrySimulator = telemetrySimulator;
        this.getSnapshot = getSnapshot;
        this.client = null;
        this.connected = false;
        this.started = false;
        this.publishTimer = null;
        this.mqtt = null;
        this.reconnectCount = 0;
        this.messagesReceived = 0;
        this.lastSensorAt = null;
        this.lastPublishAt = null;
        this.lastError = null;

        const mqttConfig = config.getSection('iot')?.mqtt || {};
        this.config = {
            enabled: config.get('iot.enabled', false) && mqttConfig.enabled === true,
            broker: mqttConfig.broker || 'mqtt://localhost:1883',
            clientId: mqttConfig.clientId || `sentinel-x-backend-${process.pid}`,
            username: mqttConfig.username || undefined,
            password: mqttConfig.password || undefined,
            reconnectPeriod: mqttConfig.reconnectPeriod ?? 3000,
            connectTimeout: mqttConfig.connectTimeout ?? 10000,
            publishInterval: mqttConfig.publishInterval ?? 5000,
            qos: mqttConfig.qos ?? 0,
            retain: mqttConfig.retain === true,
            topics: {
                telemetryPublish: mqttConfig.topics?.telemetryPublish || 'sentinel-x/telemetry',
                statusPublish: mqttConfig.topics?.statusPublish || 'sentinel-x/status',
                sensorSubscribe: mqttConfig.topics?.sensorSubscribe || ['sentinel-x/sensors/+/telemetry']
            }
        };
    }

    /**
     * Start MQTT connection and periodic publishing.
     */
    start() {
        if (this.started) return false;
        this.started = true;

        if (!this.config.enabled) {
            this.log.info('MQTT integration disabled by YAML config');
            return false;
        }

        try {
            this.mqtt = require('mqtt');
        } catch (err) {
            this.log.warn('MQTT package not installed; integration disabled', {
                hint: 'Run npm install mqtt in backend to enable broker connectivity'
            });
            return false;
        }

        this.client = this.mqtt.connect(this.config.broker, {
            clientId: this.config.clientId,
            username: this.config.username,
            password: this.config.password,
            reconnectPeriod: this.config.reconnectPeriod,
            connectTimeout: this.config.connectTimeout,
            clean: true
        });

        this.attachHandlers();
        this.startPublishing();
        this.log.info('MQTT integration starting', {
            broker: this.config.broker,
            clientId: this.config.clientId
        });
        return true;
    }

    attachHandlers() {
        this.client.on('connect', () => {
            this.connected = true;
            this.lastError = null;
            this.log.info('MQTT broker connected', {
                reconnectCount: this.reconnectCount
            });
            this.subscribeToSensors();
            this.publishStatus('online');
        });

        this.client.on('reconnect', () => {
            this.reconnectCount += 1;
            this.log.info('MQTT reconnecting', { attempt: this.reconnectCount });
        });

        this.client.on('offline', () => {
            this.connected = false;
            this.log.warn('MQTT broker offline');
        });

        this.client.on('close', () => {
            this.connected = false;
        });

        this.client.on('error', (err) => {
            this.lastError = err.message;
            this.log.warn('MQTT error', { error: err.message });
        });

        this.client.on('message', (topic, payload) => {
            this.handleSensorMessage(topic, payload);
        });
    }

    subscribeToSensors() {
        const topics = Array.isArray(this.config.topics.sensorSubscribe)
            ? this.config.topics.sensorSubscribe
            : [this.config.topics.sensorSubscribe];

        for (const topic of topics.filter(Boolean)) {
            this.client.subscribe(topic, { qos: this.config.qos }, (err) => {
                if (err) {
                    this.log.warn('MQTT subscribe failed', { topic, error: err.message });
                } else {
                    this.log.info('MQTT subscribed', { topic });
                }
            });
        }
    }

    startPublishing() {
        if (this.publishTimer || this.config.publishInterval <= 0) return;

        this.publishTimer = setInterval(() => {
            this.publishTelemetry();
        }, this.config.publishInterval);
    }

    publishTelemetry() {
        if (!this.connected || !this.getSnapshot) return false;

        const snapshot = this.getSnapshot();
        const payload = {
            timestamp: snapshot.serverTime || new Date().toISOString(),
            mode: snapshot.mode,
            environment: snapshot.environment,
            power: snapshot.power,
            network: snapshot.network,
            traffic: snapshot.traffic,
            emergency: snapshot.emergency
        };

        return this.publishJson(this.config.topics.telemetryPublish, payload);
    }

    publishStatus(status) {
        return this.publishJson(this.config.topics.statusPublish, {
            status,
            clientId: this.config.clientId,
            timestamp: new Date().toISOString()
        }, true);
    }

    publishJson(topic, payload, retainOverride = null) {
        if (!this.connected || !this.client || !topic) return false;

        this.client.publish(topic, JSON.stringify(payload), {
            qos: this.config.qos,
            retain: retainOverride === null ? this.config.retain : retainOverride
        }, (err) => {
            if (err) {
                this.lastError = err.message;
                this.log.warn('MQTT publish failed', { topic, error: err.message });
            } else {
                this.lastPublishAt = new Date().toISOString();
            }
        });

        return true;
    }

    handleSensorMessage(topic, payload) {
        try {
            const parsed = JSON.parse(payload.toString());
            const normalized = this.normalizeSensorPayload(topic, parsed);

            if (!normalized.nodeId || !normalized.telemetry || Object.keys(normalized.telemetry).length === 0) {
                this.log.warn('MQTT sensor payload ignored', { topic, reason: 'missing nodeId or telemetry' });
                return false;
            }

            validateTelemetry({
                nodeId: normalized.nodeId,
                telemetry: normalized.telemetry
            });

            this.telemetrySimulator.submitHardwareTelemetry(normalized.nodeId, normalized.telemetry);
            this.messagesReceived += 1;
            this.lastSensorAt = new Date().toISOString();
            this.log.info('MQTT sensor telemetry accepted', {
                topic,
                nodeId: normalized.nodeId
            });
            return true;
        } catch (err) {
            const reason = err instanceof ValidationError ? 'validation failed' : err.message;
            this.log.warn('MQTT sensor payload failed', { topic, reason });
            return false;
        }
    }

    normalizeSensorPayload(topic, payload) {
        const topicParts = String(topic || '').split('/');
        const topicNodeId = topicParts.length >= 4 ? topicParts[2] : null;
        const nodeId = payload.nodeId || payload.node || topicNodeId;
        const telemetry = payload.telemetry || payload.data || this.pickTelemetryFields(payload);

        return { nodeId, telemetry };
    }

    pickTelemetryFields(payload) {
        const allowed = ['temperature', 'humidity', 'airQuality', 'light', 'voltage', 'current', 'watts', 'gridLoad'];
        return Object.fromEntries(
            allowed
                .filter(key => payload[key] !== undefined)
                .map(key => [key, payload[key]])
        );
    }

    stop() {
        if (this.publishTimer) {
            clearInterval(this.publishTimer);
            this.publishTimer = null;
        }

        if (this.client) {
            if (this.connected) {
                this.publishStatus('offline');
            }
            this.client.end(true);
            this.client = null;
        }

        this.connected = false;
        this.started = false;
    }

    getState() {
        return {
            enabled: this.config.enabled,
            started: this.started,
            connected: this.connected,
            broker: this.config.broker,
            clientId: this.config.clientId,
            topics: this.config.topics,
            reconnectCount: this.reconnectCount,
            messagesReceived: this.messagesReceived,
            lastSensorAt: this.lastSensorAt,
            lastPublishAt: this.lastPublishAt,
            lastError: this.lastError
        };
    }
}

module.exports = { MqttBrokerIntegration };
