/**
 * Emergency Module - Index
 * Exports all emergency-related functionality
 */

const { EmergencyDispatcher, EMERGENCY_STAGES, PRIORITY_LEVELS } = require('./dispatcher');

module.exports = {
    EmergencyDispatcher,
    EMERGENCY_STAGES,
    PRIORITY_LEVELS
};
