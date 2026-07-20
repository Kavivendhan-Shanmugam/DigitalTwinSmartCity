/**
 * Incidents Module
 * Manages incident logging, classification, and notifications
 */

const logger = require('../../lib/logger');
const db = require('../../lib/database');

const SEVERITY_LEVELS = ['low', 'medium', 'high', 'critical'];

const INCIDENT_DEFINITIONS = {
    gas: {
        severity: 'critical',
        title: 'Gas Concentration Surge',
        message: 'MQ sensor signature exceeded the safe air-quality envelope.',
        sector: 'environment'
    },
    power: {
        severity: 'high',
        title: 'Power Demand Spike',
        message: 'Grid load rose beyond the predicted operating band.',
        sector: 'power'
    },
    traffic: {
        severity: 'medium',
        title: 'Intersection Congestion',
        message: 'Queue buildup detected on the four-way signal grid.',
        sector: 'signals'
    },
    network: {
        severity: 'high',
        title: 'Environment Node Unreachable',
        message: 'LoRa heartbeat expired; failover monitoring enabled.',
        sector: 'network'
    },
    accident: {
        severity: 'critical',
        title: 'Traffic Accident Detected',
        message: 'Vehicle collision detected at intersection.',
        sector: 'signals'
    },
    fire: {
        severity: 'critical',
        title: 'Fire Alarm Triggered',
        message: 'Fire detection system activated in sector.',
        sector: 'security'
    },
    medical: {
        severity: 'high',
        title: 'Medical Emergency',
        message: 'Medical emergency reported in area.',
        sector: 'security'
    },
    police: {
        severity: 'medium',
        title: 'Police Activity',
        message: 'Police presence reported in sector.',
        sector: 'security'
    },
    sensor: {
        severity: 'high',
        title: 'Camera Sensor Fault',
        message: 'Video analytics visibility drop detected; fallback mode enabled.',
        sector: 'security'
    }
};

class IncidentManager {
    constructor() {
        this.log = logger.module('Incidents');

        // In-memory incidents (also persisted to DB)
        this.incidents = [];
        this.maxIncidents = 50;
        this.incidentIdCounter = 0;

        // Anomaly levels (decay over time)
        this.anomalies = {
            gas: 0,
            power: 0,
            traffic: 0,
            network: 0,
            sensor: 0
        };

        this.log.info('Incident manager initialized');
    }

    /**
     * Add a new incident
     */
    addIncident(type, customData = {}) {
        const definition = INCIDENT_DEFINITIONS[type];
        if (!definition) {
            this.log.warn('Unknown incident type', { type });
            return null;
        }

        const incident = {
            id: ++this.incidentIdCounter,
            timestamp: new Date().toISOString(),
            type,
            severity: customData.severity || definition.severity,
            title: customData.title || definition.title,
            message: customData.message || definition.message,
            sector: customData.sector || definition.sector,
            junctionId: customData.junctionId || null,
            resolved: false
        };

        // Add to in-memory list
        this.incidents.unshift(incident);
        if (this.incidents.length > this.maxIncidents) {
            this.incidents.pop();
        }

        // Set anomaly level
        this.setAnomalyLevel(type, customData.level || 70);

        // Persist to database
        try {
            db.insertIncident(incident);
        } catch (err) {
            this.log.warn('Failed to persist incident', { error: err.message });
        }

        this.log.info('Incident added', { id: incident.id, type, severity: incident.severity });

        return incident;
    }

    /**
     * Set anomaly level for a type
     */
    setAnomalyLevel(type, level) {
        if (this.anomalies.hasOwnProperty(type)) {
            this.anomalies[type] = Math.max(this.anomalies[type], level);
        }
    }

    /**
     * Decay anomaly levels over time
     */
    decayAnomalies(factor = 0.965) {
        for (const type of Object.keys(this.anomalies)) {
            if (this.anomalies[type] < 0.4) {
                this.anomalies[type] = 0;
            } else {
                this.anomalies[type] *= factor;
            }
        }
    }

    /**
     * Get current anomaly levels
     */
    getAnomalyLevels() {
        return { ...this.anomalies };
    }

    /**
     * Get all incidents
     */
    getIncidents(limit = 20) {
        return this.incidents.slice(0, limit);
    }

    /**
     * Get incidents by type
     */
    getIncidentsByType(type) {
        return this.incidents.filter(i => i.type === type);
    }

    /**
     * Get incidents by severity
     */
    getIncidentsBySeverity(severity) {
        return this.incidents.filter(i => i.severity === severity);
    }

    /**
     * Resolve an incident
     */
    resolveIncident(id) {
        const incident = this.incidents.find(i => i.id === id);
        if (incident) {
            incident.resolved = true;
            incident.resolvedAt = new Date().toISOString();
            this.log.info('Incident resolved', { id });
            return true;
        }
        return false;
    }

    /**
     * Clear all anomalies (recovery)
     */
    clearAnomalies() {
        this.anomalies = {
            gas: 0,
            power: 0,
            traffic: 0,
            network: 0,
            sensor: 0
        };
        this.incidents.forEach(i => {
            i.resolved = true;
        });
        this.log.info('All anomalies and incidents cleared/resolved');
    }

    /**
     * Get statistics
     */
    getStatistics() {
        const counts = {};
        for (const severity of SEVERITY_LEVELS) {
            counts[severity] = this.incidents.filter(i => i.severity === severity && !i.resolved).length;
        }

        return {
            total: this.incidents.length,
            unresolved: this.incidents.filter(i => !i.resolved).length,
            bySeverity: counts,
            byType: {
                gas: this.incidents.filter(i => i.type === 'gas').length,
                power: this.incidents.filter(i => i.type === 'power').length,
                traffic: this.incidents.filter(i => i.type === 'traffic').length,
                network: this.incidents.filter(i => i.type === 'network').length,
                sensor: this.incidents.filter(i => i.type === 'sensor').length
            }
        };
    }
}

module.exports = {
    IncidentManager,
    INCIDENT_DEFINITIONS,
    SEVERITY_LEVELS
};
