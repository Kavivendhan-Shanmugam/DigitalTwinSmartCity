/**
 * Traffic Module - Index
 * Exports all traffic-related functionality
 */

const { TrafficController, SIGNAL_PHASES, MOVEMENTS, TRAFFIC_ARMS, ARM_CODES, CODE_TO_ARM } = require('./controller');

module.exports = {
    TrafficController,
    SIGNAL_PHASES,
    MOVEMENTS,
    TRAFFIC_ARMS,
    ARM_CODES,
    CODE_TO_ARM
};
