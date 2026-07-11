/**
 * Weather Module
 * Simulates weather conditions and their effects on traffic
 */

const config = require('../../lib/config');
const logger = require('../../lib/logger');

const WEATHER_TYPES = ['sunny', 'cloudy', 'rain', 'fog', 'storm'];

const WEATHER_EFFECTS = {
    sunny: {
        speedMultiplier: 1.0,
        accidentChance: 0.01,
        visibility: 1.0,
        description: 'Clear skies, optimal driving conditions'
    },
    cloudy: {
        speedMultiplier: 0.95,
        accidentChance: 0.015,
        visibility: 0.9,
        description: 'Overcast, slightly reduced visibility'
    },
    rain: {
        speedMultiplier: 0.8,
        accidentChance: 0.03,
        visibility: 0.7,
        description: 'Rainfall, reduced road grip and visibility'
    },
    fog: {
        speedMultiplier: 0.6,
        accidentChance: 0.02,
        visibility: 0.4,
        description: 'Dense fog, significantly reduced visibility'
    },
    storm: {
        speedMultiplier: 0.5,
        accidentChance: 0.05,
        visibility: 0.3,
        description: 'Severe storm, dangerous driving conditions'
    }
};

class WeatherSystem {
    constructor() {
        this.log = logger.module('Weather');

        // Load configuration
        const weatherConfig = config.getSection('weather');
        this.config = {
            enabled: weatherConfig.enabled !== false,
            changeInterval: weatherConfig.changeInterval || 300,
            effects: weatherConfig.effects || WEATHER_EFFECTS
        };

        // State
        this.currentWeather = 'sunny';
        this.nextChangeTime = Date.now() + this.config.changeInterval * 1000;
        this.weatherStartTime = Date.now();
        this.transitionProgress = 1; // 0-1 for smooth transitions

        // Historical data
        this.history = [];

        this.log.info('Weather system initialized', { weather: this.currentWeather });
    }

    /**
     * Get current weather state
     */
    getState() {
        const effects = this.config.effects[this.currentWeather];
        return {
            type: this.currentWeather,
            description: effects.description,
            speedMultiplier: effects.speedMultiplier,
            visibility: effects.visibility,
            accidentChance: effects.accidentChance,
            duration: Math.round((Date.now() - this.weatherStartTime) / 1000),
            nextChange: Math.round((this.nextChangeTime - Date.now()) / 1000)
        };
    }

    /**
     * Get effects for current weather
     */
    getEffects() {
        return this.config.effects[this.currentWeather] || WEATHER_EFFECTS.sunny;
    }

    /**
     * Update weather (check for changes)
     */
    update(deltaSeconds) {
        if (!this.config.enabled) return;

        const now = Date.now();

        if (now >= this.nextChangeTime) {
            this.transitionWeather();
        }
    }

    /**
     * Transition to new weather
     */
    transitionWeather() {
        // Select new weather (weighted random based on time of day)
        const weights = this.getWeatherWeights();
        const newWeather = this.selectWeightedWeather(weights);

        if (newWeather !== this.currentWeather) {
            this.log.info('Weather changing', {
                from: this.currentWeather,
                to: newWeather
            });

            this.currentWeather = newWeather;
            this.weatherStartTime = Date.now();
            this.transitionProgress = 0;

            // Record in history
            this.history.push({
                type: newWeather,
                timestamp: new Date().toISOString()
            });

            // Keep only last 24 entries
            if (this.history.length > 24) {
                this.history.shift();
            }
        }

        // Set next change time
        this.nextChangeTime = Date.now() + this.config.changeInterval * 1000;
    }

    /**
     * Get weather weights based on time of day
     */
    getWeatherWeights() {
        const hour = new Date().getHours();
        const weights = {};

        // Base weights
        for (const type of WEATHER_TYPES) {
            weights[type] = 1;
        }

        // Adjust based on time of day
        // Fog more likely in early morning
        if (hour >= 5 && hour <= 8) {
            weights.fog = 3;
            weights.cloudy = 2;
        }

        // Storms more likely in afternoon
        if (hour >= 14 && hour <= 18) {
            weights.storm = 2;
            weights.rain = 3;
        }

        // Night is usually clearer
        if (hour >= 22 || hour <= 5) {
            weights.sunny = 2;
            weights.storm = 0;
        }

        // Sunny more likely mid-day
        if (hour >= 10 && hour <= 14) {
            weights.sunny = 3;
        }

        return weights;
    }

    /**
     * Select weather based on weights
     */
    selectWeightedWeather(weights) {
        const total = Object.values(weights).reduce((a, b) => a + b, 0);
        let random = Math.random() * total;

        for (const [type, weight] of Object.entries(weights)) {
            random -= weight;
            if (random <= 0) {
                return type;
            }
        }

        return 'sunny';
    }

    /**
     * Force weather (for testing or scenarios)
     */
    forceWeather(type) {
        if (!WEATHER_TYPES.includes(type)) {
            throw new Error(`Invalid weather type: ${type}`);
        }

        this.log.info('Weather forced', { type });
        this.currentWeather = type;
        this.weatherStartTime = Date.now();
        this.transitionProgress = 1;
        this.nextChangeTime = Date.now() + this.config.changeInterval * 1000;

        return this.getState();
    }

    /**
     * Get weather history
     */
    getHistory() {
        return [...this.history];
    }

    /**
     * Check if accident should occur based on conditions
     */
    shouldAccidentOccur() {
        const effects = this.getEffects();
        const random = Math.random();
        return random < effects.accidentChance;
    }

    /**
     * Get night status
     */
    isNight() {
        const hour = new Date().getHours();
        return hour < 6 || hour >= 18;
    }

    /**
     * Get all effects as numbers for calculations
     */
    getEffectValues() {
        const effects = this.getEffects();
        return {
            speedMultiplier: effects.speedMultiplier,
            visibilityMultiplier: effects.visibility,
            gripMultiplier: effects.speedMultiplier * 0.9, // Grip slightly worse than speed
            accidentRisk: effects.accidentChance
        };
    }
}

module.exports = {
    WeatherSystem,
    WEATHER_TYPES,
    WEATHER_EFFECTS
};
