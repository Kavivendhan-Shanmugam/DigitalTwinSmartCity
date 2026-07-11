/**
 * Logger Module
 * Structured logging with levels, timestamps, and optional file output
 */

const fs = require('fs');
const path = require('path');
const config = require('./config');

class Logger {
    constructor() {
        this.levels = {
            DEBUG: 0,
            INFO: 1,
            WARN: 2,
            ERROR: 3
        };

        this.currentLevel = this.levels.INFO;
        this.logFile = null;
        this.enableFileOutput = false;
    }

    /**
     * Initialize logger with configuration
     */
    initialize() {
        const logConfig = config.get('logging', {});

        // Set log level
        const levelStr = logConfig.level || 'info';
        this.currentLevel = this.levels[levelStr.toUpperCase()] || this.levels.INFO;

        // Setup file output if configured
        if (logConfig.file) {
            const logDir = path.dirname(logConfig.file);
            if (!fs.existsSync(logDir)) {
                fs.mkdirSync(logDir, { recursive: true });
            }
            this.logFile = logConfig.file;
            this.enableFileOutput = true;
        }

        console.log(`[Logger] Initialized at level: ${levelStr}`);
    }

    /**
     * Format log message with timestamp and metadata
     */
    formatMessage(level, module, message, data = null) {
        const timestamp = new Date().toISOString();
        let formatted = `[${timestamp}] [${level}] [${module}] ${message}`;

        if (data !== null && data !== undefined) {
            if (typeof data === 'object') {
                formatted += ` ${JSON.stringify(data)}`;
            } else {
                formatted += ` ${data}`;
            }
        }

        return formatted;
    }

    /**
     * Write to console and optionally to file
     */
    write(level, module, message, data = null) {
        if (this.levels[level] < this.currentLevel) {
            return; // Skip if below log level
        }

        const formatted = this.formatMessage(level, module, message, data);

        // Console output with color
        const colors = {
            DEBUG: '\x1b[36m',  // Cyan
            INFO: '\x1b[32m',   // Green
            WARN: '\x1b[33m',   // Yellow
            ERROR: '\x1b[31m'  // Red
        };
        const reset = '\x1b[0m';

        console.log(`${colors[level] || ''}${formatted}${reset}`);

        // File output
        if (this.enableFileOutput && this.logFile) {
            fs.appendFileSync(this.logFile, formatted + '\n');
        }
    }

    /**
     * Debug level log
     */
    debug(module, message, data = null) {
        this.write('DEBUG', module, message, data);
    }

    /**
     * Info level log
     */
    info(module, message, data = null) {
        this.write('INFO', module, message, data);
    }

    /**
     * Warning level log
     */
    warn(module, message, data = null) {
        this.write('WARN', module, message, data);
    }

    /**
     * Error level log
     */
    error(module, message, data = null) {
        this.write('ERROR', module, message, data);
    }

    /**
     * Log performance metric
     */
    performance(module, operation, durationMs, metadata = null) {
        const data = { operation, duration: `${durationMs.toFixed(2)}ms`, ...metadata };
        this.debug(module, 'Performance', data);
    }

    /**
     * Create a module-specific logger
     */
    module(moduleName) {
        return {
            debug: (message, data) => this.debug(moduleName, message, data),
            info: (message, data) => this.info(moduleName, message, data),
            warn: (message, data) => this.warn(moduleName, message, data),
            error: (message, data) => this.error(moduleName, message, data),
            performance: (operation, duration, metadata) => this.performance(moduleName, operation, duration, metadata)
        };
    }
}

// Singleton instance
const logger = new Logger();

module.exports = logger;
