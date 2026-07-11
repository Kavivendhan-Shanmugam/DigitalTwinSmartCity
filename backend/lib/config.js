/**
 * Configuration Loader
 * Loads and provides access to YAML configuration
 * Supports environment variable overrides
 */

const fs = require('fs');
const path = require('path');

class Config {
    constructor() {
        this.config = null;
        this.loaded = false;
    }

    /**
     * Load configuration from YAML file
     * @param {string} configPath - Path to config file
     */
    load(configPath = null) {
        if (this.loaded && this.config) {
            return this.config;
        }

        const yaml = require('js-yaml');

        // Default config path
        if (!configPath) {
            configPath = path.join(__dirname, '..', 'config', 'default.yaml');
        }

        try {
            const fileContents = fs.readFileSync(configPath, 'utf8');
            this.config = yaml.load(fileContents);
            this.applyEnvOverrides();
            this.loaded = true;
            console.log(`[Config] Loaded configuration from ${configPath}`);
            return this.config;
        } catch (error) {
            console.error(`[Config] Failed to load configuration: ${error.message}`);
            // Return default configuration
            this.config = this.getDefaults();
            this.loaded = true;
            return this.config;
        }
    }

    /**
     * Apply environment variable overrides
     * Format: SENTINEL_SECTION_KEY (e.g., SENTINEL_SERVER_PORT=3001)
     */
    applyEnvOverrides() {
        const envPrefix = 'SENTINEL_';

        for (const key of Object.keys(process.env)) {
            if (key.startsWith(envPrefix)) {
                const parts = key.substring(envPrefix.length).toLowerCase().split('_');
                if (parts.length >= 2) {
                    this.setNestedValue(parts, process.env[key]);
                }
            }
        }
    }

    /**
     * Set a nested configuration value
     */
    setNestedValue(path, value) {
        let current = this.config;
        for (let i = 0; i < path.length - 1; i++) {
            if (!current[path[i]]) {
                current[path[i]] = {};
            }
            current = current[path[i]];
        }

        // Try to parse as number or boolean
        let parsedValue = value;
        if (value === 'true') parsedValue = true;
        else if (value === 'false') parsedValue = false;
        else if (!isNaN(value) && value !== '') parsedValue = Number(value);

        current[path[path.length - 1]] = parsedValue;
    }

    /**
     * Get configuration value by dot-notation path
     * @param {string} keyPath - e.g., 'server.port' or 'traffic.minPhaseDuration'
     * @param {*} defaultValue - Default if not found
     */
    get(keyPath, defaultValue = null) {
        if (!this.loaded) {
            this.load();
        }

        const parts = keyPath.split('.');
        let current = this.config;

        for (const part of parts) {
            if (current === undefined || current === null) {
                return defaultValue;
            }
            current = current[part];
        }

        return current !== undefined ? current : defaultValue;
    }

    /**
     * Get entire configuration section
     * @param {string} section - e.g., 'traffic' or 'emergency'
     */
    getSection(section) {
        if (!this.loaded) {
            this.load();
        }
        return this.config[section] || {};
    }

    /**
     * Get default configuration
     */
    getDefaults() {
        return {
            server: {
                host: '0.0.0.0',
                port: 3000,
                cors: true
            },
            simulation: {
                tickRate: 1000,
                dayNightCycle: true,
                randomEvents: true
            },
            traffic: {
                defaultPhaseDuration: 24,
                minPhaseDuration: 15,
                maxPhaseDuration: 60,
                yellowDuration: 3,
                allRedDuration: 2
            }
        };
    }

    /**
     * Reload configuration from file
     */
    reload() {
        this.loaded = false;
        return this.load();
    }
}

// Singleton instance
const config = new Config();

module.exports = config;
