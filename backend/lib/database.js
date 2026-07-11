/**
 * Database Module
 * SQLite database interface for Sentinel-X Digital Twin
 * Stores: junctions, signals, telemetry, incidents, vehicles, events
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('./config');

class DatabaseManager {
    constructor() {
        this.db = null;
        this.initialized = false;
    }

    /**
     * Initialize database connection and create tables
     */
    initialize(dbPath = null) {
        if (this.initialized) return;

        // Get database path from config or use default
        if (!dbPath) {
            const dataDir = path.join(__dirname, '..', '..', 'data');
            if (!fs.existsSync(dataDir)) {
                fs.mkdirSync(dataDir, { recursive: true });
            }
            dbPath = path.join(dataDir, 'sentinel.db');
        }

        try {
            this.db = new Database(dbPath);
            this.db.pragma('journal_mode = WAL'); // Write-ahead logging for performance
            this.db.pragma('foreign_keys = ON');  // Enable foreign keys
            this.createTables();
            this.initialized = true;
            console.log(`[Database] Initialized at ${dbPath}`);
        } catch (error) {
            console.error(`[Database] Failed to initialize: ${error.message}`);
            throw error;
        }
    }

    /**
     * Create all database tables
     */
    createTables() {
        // Junctions table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS junctions (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                x REAL NOT NULL,
                y REAL NOT NULL,
                type TEXT DEFAULT 'four_way',
                status TEXT DEFAULT 'online',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Traffic Signals table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS signals (
                id TEXT PRIMARY KEY,
                junction_id TEXT REFERENCES junctions(id),
                arm TEXT NOT NULL,
                current_state TEXT DEFAULT 'red',
                vehicle_count INTEGER DEFAULT 0,
                wait_time REAL DEFAULT 0,
                mode TEXT DEFAULT 'fixed_time',
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Telemetry Readings table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS telemetry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                node_id TEXT NOT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                temperature REAL,
                humidity REAL,
                air_quality REAL,
                light REAL,
                voltage REAL,
                current REAL,
                watts REAL,
                grid_load REAL,
                source TEXT DEFAULT 'simulation'
            )
        `);

        // Incidents table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS incidents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT,
                sector TEXT,
                junction_id TEXT,
                resolved BOOLEAN DEFAULT FALSE,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                resolved_at DATETIME
            )
        `);

        // Vehicles table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS vehicles (
                id TEXT PRIMARY KEY,
                junction_id TEXT REFERENCES junctions(id),
                type TEXT NOT NULL,
                x REAL NOT NULL,
                y REAL NOT NULL,
                speed REAL DEFAULT 0,
                destination_junction TEXT,
                route_id TEXT,
                status TEXT DEFAULT 'active',
                arm TEXT,
                lane INTEGER DEFAULT 1,
                last_update DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Events Log table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                source TEXT NOT NULL,
                data TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // KPI History table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS kpi_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                junction_id TEXT,
                metric TEXT NOT NULL,
                value REAL NOT NULL
            )
        `);

        // Signal Timing History
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS signal_timing (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                junction_id TEXT,
                phase TEXT NOT NULL,
                green_time REAL,
                vehicles_served INTEGER,
                max_queue INTEGER
            )
        `);

        // Create indexes for performance
        this.db.exec(`
            CREATE INDEX IF NOT EXISTS idx_telemetry_timestamp ON telemetry(timestamp);
            CREATE INDEX IF NOT EXISTS idx_telemetry_node ON telemetry(node_id);
            CREATE INDEX IF NOT EXISTS idx_incidents_timestamp ON incidents(created_at);
            CREATE INDEX IF NOT EXISTS idx_vehicles_junction ON vehicles(junction_id);
            CREATE INDEX IF NOT EXISTS idx_kpi_timestamp ON kpi_history(timestamp);
            CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
        `);

        console.log('[Database] Tables created successfully');
    }

    /**
     * Insert or update a junction
     */
    upsertJunction(junction) {
        const stmt = this.db.prepare(`
            INSERT INTO junctions (id, name, x, y, type, status)
            VALUES (@id, @name, @x, @y, @type, @status)
            ON CONFLICT(id) DO UPDATE SET
                name = @name,
                x = @x,
                y = @y,
                type = @type,
                status = @status
        `);
        return stmt.run(junction);
    }

    /**
     * Get all junctions
     */
    getJunctions() {
        return this.db.prepare('SELECT * FROM junctions ORDER BY id').all();
    }

    /**
     * Get single junction
     */
    getJunction(id) {
        return this.db.prepare('SELECT * FROM junctions WHERE id = ?').get(id);
    }

    /**
     * Insert telemetry reading
     */
    insertTelemetry(telemetry) {
        const stmt = this.db.prepare(`
            INSERT INTO telemetry (node_id, temperature, humidity, air_quality, light, voltage, current, watts, grid_load, source)
            VALUES (@nodeId, @temperature, @humidity, @airQuality, @light, @voltage, @current, @watts, @gridLoad, @source)
        `);
        return stmt.run({
            nodeId: telemetry.nodeId,
            temperature: telemetry.temperature,
            humidity: telemetry.humidity,
            airQuality: telemetry.airQuality,
            light: telemetry.light,
            voltage: telemetry.voltage,
            current: telemetry.current,
            watts: telemetry.watts,
            gridLoad: telemetry.gridLoad,
            source: telemetry.source || 'simulation'
        });
    }

    /**
     * Get telemetry history
     */
    getTelemetryHistory(nodeId, limit = 100) {
        return this.db.prepare(`
            SELECT * FROM telemetry
            WHERE node_id = ?
            ORDER BY timestamp DESC
            LIMIT ?
        `).all(nodeId, limit);
    }

    /**
     * Insert incident
     */
    insertIncident(incident) {
        const stmt = this.db.prepare(`
            INSERT INTO incidents (type, severity, title, message, sector, junction_id)
            VALUES (@type, @severity, @title, @message, @sector, @junctionId)
        `);
        const result = stmt.run({
            type: incident.type,
            severity: incident.severity,
            title: incident.title,
            message: incident.message,
            sector: incident.sector,
            junctionId: incident.junctionId || null
        });
        return { id: result.lastInsertRowid, ...incident };
    }

    /**
     * Get recent incidents
     */
    getIncidents(limit = 50) {
        return this.db.prepare(`
            SELECT * FROM incidents
            ORDER BY created_at DESC
            LIMIT ?
        `).all(limit);
    }

    /**
     * Resolve an incident
     */
    resolveIncident(id) {
        const stmt = this.db.prepare(`
            UPDATE incidents
            SET resolved = TRUE, resolved_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `);
        return stmt.run(id);
    }

    /**
     * Insert or update vehicle
     */
    upsertVehicle(vehicle) {
        const stmt = this.db.prepare(`
            INSERT INTO vehicles (id, junction_id, type, x, y, speed, destination_junction, route_id, status, arm, lane)
            VALUES (@id, @junctionId, @type, @x, @y, @speed, @destinationJunction, @routeId, @status, @arm, @lane)
            ON CONFLICT(id) DO UPDATE SET
                junction_id = @junctionId,
                x = @x,
                y = @y,
                speed = @speed,
                status = @status,
                arm = @arm,
                lane = @lane,
                last_update = CURRENT_TIMESTAMP
        `);
        return stmt.run(vehicle);
    }

    /**
     * Get vehicles at a junction
     */
    getVehiclesAtJunction(junctionId) {
        return this.db.prepare(`
            SELECT * FROM vehicles
            WHERE junction_id = ? AND status = 'active'
            ORDER BY last_update DESC
        `).all(junctionId);
    }

    /**
     * Remove vehicle
     */
    removeVehicle(id) {
        return this.db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    }

    /**
     * Log an event
     */
    logEvent(eventType, source, data = null) {
        const stmt = this.db.prepare(`
            INSERT INTO events (event_type, source, data)
            VALUES (?, ?, ?)
        `);
        return stmt.run(eventType, source, data ? JSON.stringify(data) : null);
    }

    /**
     * Record KPI value
     */
    recordKPI(junctionId, metric, value) {
        const stmt = this.db.prepare(`
            INSERT INTO kpi_history (junction_id, metric, value)
            VALUES (?, ?, ?)
        `);
        return stmt.run(junctionId, metric, value);
    }

    /**
     * Get KPI history
     */
    getKPIHistory(junctionId, metric, limit = 100) {
        return this.db.prepare(`
            SELECT * FROM kpi_history
            WHERE junction_id = ? AND metric = ?
            ORDER BY timestamp DESC
            LIMIT ?
        `).all(junctionId, metric, limit);
    }

    /**
     * Record signal timing
     */
    recordSignalTiming(junctionId, phase, greenTime, vehiclesServed, maxQueue) {
        const stmt = this.db.prepare(`
            INSERT INTO signal_timing (junction_id, phase, green_time, vehicles_served, max_queue)
            VALUES (?, ?, ?, ?, ?)
        `);
        return stmt.run(junctionId, phase, greenTime, vehiclesServed, maxQueue);
    }

    /**
     * Get aggregate statistics
     */
    getStatistics(timeRange = '24 hours') {
        const queries = {
            totalIncidents: this.db.prepare(`
                SELECT COUNT(*) as count FROM incidents
                WHERE created_at > datetime('now', '-${timeRange}')
            `).get(),

            totalVehicles: this.db.prepare(`
                SELECT COUNT(*) as count FROM vehicles
                WHERE status = 'active'
            `).get(),

            avgTelemetry: this.db.prepare(`
                SELECT AVG(temperature) as avgTemp, AVG(air_quality) as avgAir
                FROM telemetry
                WHERE timestamp > datetime('now', '-1 hour')
            `).get(),

            incidentTypes: this.db.prepare(`
                SELECT type, COUNT(*) as count
                FROM incidents
                WHERE created_at > datetime('now', '-${timeRange}')
                GROUP BY type
            `).all()
        };

        return {
            incidents: queries.totalIncidents.count,
            activeVehicles: queries.totalVehicles.count,
            avgTemperature: queries.avgTelemetry.avgTemp || 0,
            avgAirQuality: queries.avgTelemetry.avgAir || 0,
            incidentBreakdown: queries.incidentTypes
        };
    }

    /**
     * Close database connection
     */
    close() {
        if (this.db) {
            this.db.close();
            this.initialized = false;
            console.log('[Database] Connection closed');
        }
    }

    /**
     * Run raw SQL query (use with caution)
     */
    query(sql, params = []) {
        return this.db.prepare(sql).all(...params);
    }
}

// Singleton instance
const db = new DatabaseManager();

module.exports = db;
