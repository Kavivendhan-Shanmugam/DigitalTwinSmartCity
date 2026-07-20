/**
 * Validation Module
 * Input validation schemas for API requests
 */

/**
 * Validation error class
 */
class ValidationError extends Error {
    constructor(message, field = null) {
        super(message);
        this.name = 'ValidationError';
        this.field = field;
        this.statusCode = 400;
    }
}

/**
 * Validate telemetry submission
 */
function validateTelemetry(data) {
    const errors = [];

    if (!data.nodeId || typeof data.nodeId !== 'string') {
        errors.push({ field: 'nodeId', message: 'nodeId is required and must be a string' });
    }

    if (!data.telemetry || typeof data.telemetry !== 'object') {
        errors.push({ field: 'telemetry', message: 'telemetry object is required' });
        throw new ValidationError('Validation failed', 'telemetry');
    }

    const { telemetry } = data;

    // Validate environment sensors
    if (telemetry.temperature !== undefined) {
        if (typeof telemetry.temperature !== 'number' || telemetry.temperature < -40 || telemetry.temperature > 80) {
            errors.push({ field: 'telemetry.temperature', message: 'Temperature must be between -40 and 80' });
        }
    }

    if (telemetry.humidity !== undefined) {
        if (typeof telemetry.humidity !== 'number' || telemetry.humidity < 0 || telemetry.humidity > 100) {
            errors.push({ field: 'telemetry.humidity', message: 'Humidity must be between 0 and 100' });
        }
    }

    if (telemetry.airQuality !== undefined) {
        if (typeof telemetry.airQuality !== 'number' || telemetry.airQuality < 0 || telemetry.airQuality > 500) {
            errors.push({ field: 'telemetry.airQuality', message: 'Air quality must be between 0 and 500' });
        }
    }

    if (telemetry.light !== undefined) {
        if (typeof telemetry.light !== 'number' || telemetry.light < 0 || telemetry.light > 10000) {
            errors.push({ field: 'telemetry.light', message: 'Light must be between 0 and 10000 lux' });
        }
    }

    // Validate power sensors
    if (telemetry.voltage !== undefined) {
        if (typeof telemetry.voltage !== 'number' || telemetry.voltage < 0 || telemetry.voltage > 250) {
            errors.push({ field: 'telemetry.voltage', message: 'Voltage must be between 0 and 250' });
        }
    }

    if (telemetry.current !== undefined) {
        if (typeof telemetry.current !== 'number' || telemetry.current < 0 || telemetry.current > 100) {
            errors.push({ field: 'telemetry.current', message: 'Current must be between 0 and 100' });
        }
    }

    if (telemetry.watts !== undefined) {
        if (typeof telemetry.watts !== 'number' || telemetry.watts < 0) {
            errors.push({ field: 'telemetry.watts', message: 'Watts must be a positive number' });
        }
    }

    if (telemetry.gridLoad !== undefined) {
        if (typeof telemetry.gridLoad !== 'number' || telemetry.gridLoad < 0 || telemetry.gridLoad > 100) {
            errors.push({ field: 'telemetry.gridLoad', message: 'Grid load must be between 0 and 100' });
        }
    }

    if (errors.length > 0) {
        const error = new ValidationError('Validation failed');
        error.details = errors;
        throw error;
    }

    return true;
}

/**
 * Validate incident type
 */
function validateIncidentType(type) {
    const validTypes = ['gas', 'power', 'traffic', 'network', 'accident', 'fire', 'medical', 'police', 'sensor'];
    if (!validTypes.includes(type)) {
        throw new ValidationError(`Invalid incident type. Must be one of: ${validTypes.join(', ')}`, 'type');
    }
    return true;
}

/**
 * Validate emergency type
 */
function validateEmergencyType(type) {
    const validTypes = ['ambulance', 'fire', 'police'];
    if (!validTypes.includes(type)) {
        throw new ValidationError(`Invalid emergency type. Must be one of: ${validTypes.join(', ')}`, 'type');
    }
    return true;
}

/**
 * Validate signal mode
 */
function validateSignalMode(mode) {
    const validModes = ['fixed_time', 'actuated', 'emergency_preempt', 'manual_override'];
    if (!validModes.includes(mode)) {
        throw new ValidationError(`Invalid signal mode. Must be one of: ${validModes.join(', ')}`, 'mode');
    }
    return true;
}

/**
 * Validate junction ID
 */
function validateJunctionId(id) {
    if (!id || typeof id !== 'string') {
        throw new ValidationError('Junction ID is required', 'id');
    }
    // Basic format check (e.g., J1, J2, MAIN_1)
    if (!/^[A-Za-z0-9_]+$/.test(id)) {
        throw new ValidationError('Invalid junction ID format', 'id');
    }
    return true;
}

/**
 * Validate coordinates
 */
function validateCoordinates(x, y) {
    if (typeof x !== 'number' || typeof y !== 'number') {
        throw new ValidationError('Coordinates must be numbers', 'coordinates');
    }
    if (x < -180 || x > 180 || y < -90 || y > 90) {
        throw new ValidationError('Coordinates out of range', 'coordinates');
    }
    return true;
}

/**
 * Sanitize string input
 */
function sanitizeString(str, maxLength = 255) {
    if (typeof str !== 'string') return '';
    return str.trim().slice(0, maxLength).replace(/[<>]/g, '');
}

/**
 * Validate general API request body
 */
function validateRequestBody(body, schema) {
    const errors = [];

    for (const [field, rules] of Object.entries(schema)) {
        const value = body[field];

        // Required check
        if (rules.required && (value === undefined || value === null)) {
            errors.push({ field, message: `${field} is required` });
            continue;
        }

        // Type check
        if (value !== undefined && rules.type && typeof value !== rules.type) {
            errors.push({ field, message: `${field} must be of type ${rules.type}` });
        }

        // Min/Max for numbers
        if (typeof value === 'number') {
            if (rules.min !== undefined && value < rules.min) {
                errors.push({ field, message: `${field} must be at least ${rules.min}` });
            }
            if (rules.max !== undefined && value > rules.max) {
                errors.push({ field, message: `${field} must be at most ${rules.max}` });
            }
        }

        // Min/Max length for strings
        if (typeof value === 'string') {
            if (rules.minLength && value.length < rules.minLength) {
                errors.push({ field, message: `${field} must be at least ${rules.minLength} characters` });
            }
            if (rules.maxLength && value.length > rules.maxLength) {
                errors.push({ field, message: `${field} must be at most ${rules.maxLength} characters` });
            }
            if (rules.pattern && !rules.pattern.test(value)) {
                errors.push({ field, message: `${field} has invalid format` });
            }
        }

        // Enum check
        if (rules.enum && !rules.enum.includes(value)) {
            errors.push({ field, message: `${field} must be one of: ${rules.enum.join(', ')}` });
        }
    }

    if (errors.length > 0) {
        const error = new ValidationError('Validation failed');
        error.details = errors;
        throw error;
    }

    return true;
}

module.exports = {
    ValidationError,
    validateTelemetry,
    validateIncidentType,
    validateEmergencyType,
    validateSignalMode,
    validateJunctionId,
    validateCoordinates,
    sanitizeString,
    validateRequestBody
};
