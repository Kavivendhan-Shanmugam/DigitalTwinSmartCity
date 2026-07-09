const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const PORT = Number(process.env.PORT) || 3000;
const TICK_MS = 1000;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "..", "frontend")));

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value, places = 1) => Number(value.toFixed(places));
const randomBetween = (min, max) => min + Math.random() * (max - min);

const runtime = {
    startedAt: Date.now(),
    tick: 0,
    packets: 18420,
    liveTelemetryUntil: 0,
    lightingOverride: null,
    anomalies: { gas: 0, power: 0, traffic: 0, network: 0 },
    trafficControl: {
        maxPerLane: 20,
        lanes: { north: 7, east: 8, south: 6, west: 6 }
    },
    signalSystem: {
        phaseScheme: "sequential",
        phase: "PHASE_1",
        timer: 24,
        elapsed: 0,
        mode: "fixed_time",
        yellowDuration: 3,
        allRedDuration: 3,
        manualHold: false
    },
    emergencyQueue: [],
    emergency: {
        active: false,
        type: null,
        route: null,
        startedAt: 0,
        stageStartedAt: 0,
        priorityStartedAt: 0,
        recoveryStartedAt: 0,
        stage: "idle",
        preemptedPhase: null,
        preemptedElapsed: 0,
        resumePhase: "PHASE_1",
        previousMode: "fixed_time",
        previousManualHold: false,
        minGreenDelay: 0,
        durationSeconds: 24
    },
    nodes: {
        environment: { online: true, lastSeen: Date.now() },
        power: { online: true, lastSeen: Date.now() },
        gateway: { online: true, lastSeen: Date.now() }
    }
};

const telemetry = {
    environment: { temperature: 30.2, humidity: 61.4, airQuality: 74, light: 680 },
    power: { voltage: 12.08, current: 1.64, watts: 19.8, gridLoad: 42 },
    traffic: {
        density: 34,
        vehicles: 27,
        meanSpeed: 42,
        junctionId: "J1",
        phaseScheme: "sequential",
        phase: "PHASE_1",
        phaseTimer: 24,
        mode: "fixed_time",
        signals: {
            N: { straight: "green", left: "green", right: "green" },
            S: { straight: "red", left: "red", right: "red" },
            E: { straight: "red", left: "red", right: "red" },
            W: { straight: "red", left: "red", right: "red" }
        },
        armSignals: { north: "green", south: "red", east: "red", west: "red" },
        activeMovements: ["N_STRAIGHT", "N_LEFT", "N_RIGHT"],
        pedestrian: { N_S_crossing: "dont_walk", E_W_crossing: "dont_walk" },
        lanes: { north: 7, east: 8, south: 6, west: 6 },
        maxPerLane: 20
    },
    network: { rssi: -73, packetLoss: 0.4, latency: 48 },
    sectors: { environment: 94, power: 96, network: 97, security: 94 },
    risks: { air: 15, power: 10, traffic: 30, network: 8, sensor: 12 },
    threat: { score: 12, level: "NORMAL" },
    cityHealth: 94,
    incidents: []
};

let incidentSequence = 0;

function addIncident(severity, title, message, sector) {
    telemetry.incidents.unshift({
        id: ++incidentSequence,
        timestamp: new Date().toISOString(),
        severity,
        title,
        message,
        sector
    });
    telemetry.incidents = telemetry.incidents.slice(0, 12);
}

addIncident("low", "Digital twin synchronized", "All four city sectors are reporting nominal state.", "security");
addIncident("low", "LoRa mesh authenticated", "Environment and power nodes joined the gateway.", "network");
addIncident("low", "Signal controller online", "Four-way intersection running adaptive light cycle.", "signals");

const ARM_CODES = { north: "N", south: "S", east: "E", west: "W" };
const CODE_TO_ARM = { N: "north", S: "south", E: "east", W: "west" };
const TRAFFIC_ARMS = ["north", "east", "south", "west"];
const MOVEMENT_TYPES = ["straight", "left", "right"];
const BASE_TRAFFIC_ARRIVAL = { north: 1.05, east: 1.25, south: 0.95, west: 1.1 };
const ALLOWED_SIGNAL_MODES = ["fixed_time", "actuated", "emergency_preempt", "manual_override"];

const MOVEMENTS = {
    N_STRAIGHT: { arm: "N", type: "straight", axis: "NS" },
    N_LEFT: { arm: "N", type: "left", axis: "NS" },
    N_RIGHT: { arm: "N", type: "right", axis: "NS" },
    S_STRAIGHT: { arm: "S", type: "straight", axis: "NS" },
    S_LEFT: { arm: "S", type: "left", axis: "NS" },
    S_RIGHT: { arm: "S", type: "right", axis: "NS" },
    E_STRAIGHT: { arm: "E", type: "straight", axis: "EW" },
    E_LEFT: { arm: "E", type: "left", axis: "EW" },
    E_RIGHT: { arm: "E", type: "right", axis: "EW" },
    W_STRAIGHT: { arm: "W", type: "straight", axis: "EW" },
    W_LEFT: { arm: "W", type: "left", axis: "EW" },
    W_RIGHT: { arm: "W", type: "right", axis: "EW" }
};

const SIGNAL_STATES = {
    PHASE_1: {
        label: "North all movements",
        movements: ["N_STRAIGHT", "N_LEFT", "N_RIGHT"],
        duration: 24,
        minDuration: 15,
        maxDuration: 40,
        extendable: true,
        next: "CLEAR_1"
    },
    CLEAR_1: { label: "All-red clearance", movements: [], duration: 3, extendable: false, next: "PHASE_2" },
    PHASE_2: {
        label: "East all movements",
        movements: ["E_STRAIGHT", "E_LEFT", "E_RIGHT"],
        duration: 24,
        minDuration: 15,
        maxDuration: 40,
        extendable: true,
        next: "CLEAR_2"
    },
    CLEAR_2: { label: "All-red clearance", movements: [], duration: 3, extendable: false, next: "PHASE_3" },
    PHASE_3: {
        label: "South all movements",
        movements: ["S_STRAIGHT", "S_LEFT", "S_RIGHT"],
        duration: 24,
        minDuration: 15,
        maxDuration: 40,
        extendable: true,
        next: "CLEAR_3"
    },
    CLEAR_3: { label: "All-red clearance", movements: [], duration: 3, extendable: false, next: "PHASE_4" },
    PHASE_4: {
        label: "West all movements",
        movements: ["W_STRAIGHT", "W_LEFT", "W_RIGHT"],
        duration: 24,
        minDuration: 15,
        maxDuration: 40,
        extendable: true,
        next: "CLEAR_4"
    },
    CLEAR_4: { label: "All-red clearance", movements: [], duration: 3, extendable: false, next: "PHASE_1" }
};

function movementConflicts(a, b) {
    const first = MOVEMENTS[a];
    const second = MOVEMENTS[b];
    if (!first || !second || a === b) return false;
    if (first.arm === second.arm) return false;
    if (first.axis === second.axis) {
        const bothProtectedRights = first.type === "right" && second.type === "right";
        const neitherProtectedRight = first.type !== "right" && second.type !== "right";
        return !(bothProtectedRights || neitherProtectedRight);
    }
    return !(first.type === "left" && second.type === "left");
}

const CONFLICT_MATRIX = Object.fromEntries(Object.keys(MOVEMENTS).map((movement) => [
    movement,
    Object.fromEntries(Object.keys(MOVEMENTS).map((other) => [other, movementConflicts(movement, other)]))
]));

function validateSignalStates() {
    Object.entries(SIGNAL_STATES).forEach(([stateName, state]) => {
        state.movements.forEach((movement, index) => {
            state.movements.slice(index + 1).forEach((other) => {
                if (CONFLICT_MATRIX[movement][other]) {
                    throw new Error(`${stateName} contains conflicting movements: ${movement} and ${other}`);
                }
            });
        });
    });
}

validateSignalStates();

function emptyMovementSignals() {
    return Object.fromEntries(Object.values(ARM_CODES).map((code) => [
        code,
        { straight: "red", left: "red", right: "red" }
    ]));
}

function buildMovementSignals(activeMovements = [], color = "green") {
    const signals = emptyMovementSignals();
    activeMovements.forEach((movement) => {
        const definition = MOVEMENTS[movement];
        if (definition) signals[definition.arm][definition.type] = color;
    });
    return signals;
}

function deriveArmSignals(movementSignals) {
    return Object.entries(ARM_CODES).reduce((signals, [armName, code]) => {
        const head = movementSignals[code] || {};
        signals[armName] = MOVEMENT_TYPES.some((type) => head[type] === "green")
            ? "green"
            : MOVEMENT_TYPES.some((type) => head[type] === "yellow")
                ? "yellow"
                : "red";
        return signals;
    }, {});
}

function stateDuration(stateName) {
    const state = SIGNAL_STATES[stateName];
    if (!state) return 1;
    if (stateName.startsWith("CLEAR")) return runtime.signalSystem.allRedDuration;
    return state.duration;
}

function activeVehicleCount(movements = []) {
    const activeArms = new Set(movements.map((movement) => CODE_TO_ARM[MOVEMENTS[movement]?.arm]).filter(Boolean));
    return Array.from(activeArms).reduce((sum, arm) => sum + (runtime.trafficControl.lanes[arm] || 0), 0);
}

function shouldAdvanceSignalState(stateName, state) {
    if (runtime.signalSystem.mode === "manual_override" && runtime.signalSystem.manualHold) return false;
    if (stateName.startsWith("CLEAR")) return runtime.signalSystem.elapsed >= runtime.signalSystem.allRedDuration;
    if (runtime.signalSystem.mode === "actuated" && state.extendable) {
        const activeCount = activeVehicleCount(state.movements);
        if (activeCount <= 2 && runtime.signalSystem.elapsed >= state.minDuration) return true;
        return runtime.signalSystem.elapsed >= state.maxDuration;
    }
    return runtime.signalSystem.elapsed >= state.duration;
}

function nextGreenPhaseAfter(stateName) {
    let cursor = SIGNAL_STATES[stateName]?.next || "PHASE_1";
    for (let guard = 0; guard < Object.keys(SIGNAL_STATES).length; guard += 1) {
        if (String(cursor).startsWith("PHASE")) return cursor;
        cursor = SIGNAL_STATES[cursor]?.next || "PHASE_1";
    }
    return "PHASE_1";
}

function minGreenDelayFor(stateName, elapsedSeconds) {
    const state = SIGNAL_STATES[stateName];
    if (!state || !String(stateName).startsWith("PHASE")) return 0;
    return Math.max(0, Math.min(state.minDuration || 0, state.duration || 0) - Math.max(0, elapsedSeconds || 0));
}

function phaseMovementsForArm(armCode) {
    const movement = `${armCode}_STRAIGHT`;
    const match = Object.values(SIGNAL_STATES).find((state) => state.movements.includes(movement));
    if (!match) throw new Error(`No phase found containing arm ${armCode}`);
    return match.movements;
}

function applySignalState(activeMovements, displayColor, phaseName, remainingSeconds) {
    const greenMovements = displayColor === "green" ? activeMovements : [];
    greenMovements.forEach((movement, index) => {
        greenMovements.slice(index + 1).forEach((other) => {
            if (CONFLICT_MATRIX[movement]?.[other]) {
                activeMovements = [];
                displayColor = "red";
                phaseName = "CONFLICT_FAILSAFE";
                remainingSeconds = runtime.signalSystem.allRedDuration;
            }
        });
    });

        const signals = buildMovementSignals(activeMovements, displayColor);
    telemetry.traffic.signals = signals;
    telemetry.traffic.armSignals = deriveArmSignals(signals);
    telemetry.traffic.activeMovements = activeMovements;
    telemetry.traffic.phase = phaseName;
    telemetry.traffic.phaseTimer = Math.max(0, Math.ceil(remainingSeconds));
    telemetry.traffic.mode = runtime.signalSystem.mode;
    telemetry.traffic.junctionId = "J1";
    telemetry.traffic.phaseScheme = runtime.signalSystem.phaseScheme;
    telemetry.traffic.pedestrian = { N_S_crossing: "dont_walk", E_W_crossing: "dont_walk" };
}

function enterEmergencyStage(stage) {
    runtime.emergency.stage = stage;
    runtime.emergency.stageStartedAt = Date.now();
    runtime.signalSystem.elapsed = 0;
    if (stage === "clear") {
        runtime.signalSystem.phase = "EMERGENCY_CLEAR";
        runtime.signalSystem.timer = runtime.signalSystem.allRedDuration;
    } else if (stage === "priority") {
        runtime.signalSystem.phase = "EMERGENCY_PRIORITY";
        runtime.emergency.priorityStartedAt = Date.now();
        runtime.signalSystem.timer = runtime.emergency.durationSeconds;
    } else if (stage === "recovery") {
        runtime.signalSystem.phase = "EMERGENCY_RECOVERY";
        runtime.emergency.recoveryStartedAt = Date.now();
        runtime.signalSystem.timer = runtime.signalSystem.allRedDuration;
    }
}

function finishEmergencyRecovery() {
    const resumePhase = SIGNAL_STATES[runtime.emergency.resumePhase] ? runtime.emergency.resumePhase : "PHASE_1";
    const previousMode = runtime.emergency.previousMode === "emergency_preempt"
        ? "fixed_time"
        : runtime.emergency.previousMode || "fixed_time";
    const previousManualHold = Boolean(runtime.emergency.previousManualHold);
    runtime.emergency.active = false;
    runtime.emergency.stage = "idle";
    runtime.signalSystem.mode = previousMode;
    runtime.signalSystem.manualHold = previousMode === "manual_override" && previousManualHold;
    runtime.signalSystem.phase = resumePhase;
    runtime.signalSystem.elapsed = 0;
    runtime.signalSystem.timer = stateDuration(resumePhase);
    applySignalState(SIGNAL_STATES[resumePhase].movements, "green", resumePhase, runtime.signalSystem.timer);
    addIncident("low", "Emergency sequence complete", `Recovery all-red completed; normal cycle resumed at ${resumePhase}.`, "signals");

    const pending = runtime.emergencyQueue.shift();
    if (pending) {
        addIncident("medium", "Queued emergency activated", `Next ${pending.type} preemption is starting on the ${pending.route.toUpperCase()} approach.`, "signals");
        dispatchEmergency(pending.type, pending.route);
    }
}

function updateEmergencySignals() {
    const now = Date.now();
    const stageElapsed = (now - (runtime.emergency.stageStartedAt || runtime.emergency.startedAt)) / 1000;

    if (runtime.emergency.stage === "min_green") {
        const remaining = Math.max(0, runtime.emergency.minGreenDelay - stageElapsed);
        if (remaining <= 0) {
            addIncident("medium", "Emergency phase truncated", "Minimum green satisfied; junction is forcing all-red clearance.", "signals");
            enterEmergencyStage("clear");
            applySignalState([], "red", "EMERGENCY_CLEAR", runtime.signalSystem.allRedDuration);
            return;
        }
        const state = SIGNAL_STATES[runtime.emergency.preemptedPhase] || SIGNAL_STATES.PHASE_1;
        runtime.signalSystem.phase = "EMERGENCY_MIN_GREEN";
        runtime.signalSystem.timer = remaining;
        applySignalState(state.movements, "green", "EMERGENCY_MIN_GREEN", remaining);
        return;
    }

    if (runtime.emergency.stage === "clear") {
        const remaining = Math.max(0, runtime.signalSystem.allRedDuration - stageElapsed);
        if (remaining <= 0) {
            enterEmergencyStage("priority");
            const routeCode = ARM_CODES[runtime.emergency.route] || "N";
            applySignalState(phaseMovementsForArm(routeCode), "green", "EMERGENCY_PRIORITY", runtime.emergency.durationSeconds);
            return;
        }
        runtime.signalSystem.timer = remaining;
        applySignalState([], "red", "EMERGENCY_CLEAR", remaining);
        return;
    }

    if (runtime.emergency.stage === "priority") {
        const priorityElapsed = (now - runtime.emergency.priorityStartedAt) / 1000;
        const remaining = Math.max(0, runtime.emergency.durationSeconds - priorityElapsed);
        const emergencyVehicleCleared = priorityElapsed >= runtime.emergency.durationSeconds;
        if (emergencyVehicleCleared) {
            addIncident("low", "Emergency vehicle cleared", "Sensor confirmation received; recovery all-red is active.", "signals");
            enterEmergencyStage("recovery");
            applySignalState([], "red", "EMERGENCY_RECOVERY", runtime.signalSystem.allRedDuration);
            return;
        }

        const routeCode = ARM_CODES[runtime.emergency.route] || "N";
        runtime.signalSystem.timer = remaining;
        applySignalState(phaseMovementsForArm(routeCode), "green", "EMERGENCY_PRIORITY", remaining);
        return;
    }

    if (runtime.emergency.stage === "recovery") {
        const remaining = Math.max(0, runtime.signalSystem.allRedDuration - stageElapsed);
        if (remaining <= 0) {
            finishEmergencyRecovery();
            return;
        }
        runtime.signalSystem.timer = remaining;
        applySignalState([], "red", "EMERGENCY_RECOVERY", remaining);
        return;
    }

    runtime.emergency.active = false;
}

function updateTrafficSignals() {
    if (runtime.emergency.active) {
        updateEmergencySignals();
        return;
    }

    const currentStateName = SIGNAL_STATES[runtime.signalSystem.phase] ? runtime.signalSystem.phase : "PHASE_1";
    let state = SIGNAL_STATES[currentStateName];
    runtime.signalSystem.phase = currentStateName;
    runtime.signalSystem.elapsed += TICK_MS / 1000;

    if (shouldAdvanceSignalState(currentStateName, state)) {
        runtime.signalSystem.phase = state.next;
        runtime.signalSystem.elapsed = 0;
        state = SIGNAL_STATES[runtime.signalSystem.phase];
    }

    const duration = stateDuration(runtime.signalSystem.phase);
    const remaining = Math.max(0, duration - runtime.signalSystem.elapsed);
    runtime.signalSystem.timer = remaining;
    const isClearance = runtime.signalSystem.phase.startsWith("CLEAR");
    const displayColor = isClearance
        ? "red"
        : remaining <= runtime.signalSystem.yellowDuration
            ? "yellow"
            : "green";

    applySignalState(isClearance ? [] : state.movements, displayColor, runtime.signalSystem.phase, remaining);
}

function updateTrafficFlow() {
    const lanes = runtime.trafficControl.lanes;
    const signals = telemetry.traffic.armSignals || {};
    const maxPerLane = runtime.trafficControl.maxPerLane;
    const emergencyRoute = runtime.emergency.active ? runtime.emergency.route : null;
    const emergencyPriority = runtime.emergency.active && runtime.emergency.stage === "priority";
    const congestionBoost = runtime.anomalies.traffic * 0.018;

    TRAFFIC_ARMS.forEach((arm, index) => {
        const signal = signals[arm] || "red";
        const currentLoad = lanes[arm] || 0;
        const demandWave = Math.sin((runtime.tick + index * 5) / 8) * 0.22;
        let incoming = clamp(BASE_TRAFFIC_ARRIVAL[arm] + demandWave + randomBetween(-0.12, 0.18) + congestionBoost, 0.12, 3.25);
        let clearing = signal === "green"
            ? 1.65 + currentLoad / maxPerLane * 2.15
            : signal === "yellow"
                ? 0.72
                : 0.08;

        if (signal === "red") incoming += 0.25;

        if (runtime.emergency.active) {
            if (emergencyPriority && arm === emergencyRoute) {
                incoming = 0.03;
                clearing = 5.4;
            } else if (["clear", "recovery"].includes(runtime.emergency.stage)) {
                incoming += 0.65;
                clearing = 0.02;
            }
        }

        lanes[arm] = round(clamp(currentLoad + incoming - clearing, 0, maxPerLane), 1);
    });

    const totalQueued = TRAFFIC_ARMS.reduce((sum, arm) => sum + lanes[arm], 0);
    const activeGreenQueued = TRAFFIC_ARMS
        .filter((arm) => signals[arm] === "green")
        .reduce((sum, arm) => sum + lanes[arm], 0);
    const totalCapacity = Math.max(1, maxPerLane * TRAFFIC_ARMS.length);
    const rawDensity = totalQueued / totalCapacity * 100;
    telemetry.traffic.density = clamp(rawDensity, 3, 100);
    telemetry.traffic.vehicles = Math.round(totalQueued + 8);
    telemetry.traffic.meanSpeed = clamp(58 - telemetry.traffic.density * 0.42 + (activeGreenQueued < 10 ? 4 : 0), 6, 62);
}

function threatLevel(score) {
    if (score >= 80) return "CRITICAL";
    if (score >= 60) return "HIGH";
    if (score >= 38) return "MEDIUM";
    if (score >= 26) return "LOW";
    return "NORMAL";
}

function updateSimulation() {
    runtime.tick += 1;
    runtime.packets += Math.floor(randomBetween(7, 15));

    const hour = new Date().getHours();
    const naturalNight = hour < 6 || hour >= 18;
    const isNight = runtime.lightingOverride === null ? naturalNight : runtime.lightingOverride;
    const wave = Math.sin(runtime.tick / 18);

    if (Date.now() > runtime.liveTelemetryUntil) {
        telemetry.environment.temperature = clamp(30.2 + wave * 1.3 + randomBetween(-0.18, 0.18) + runtime.anomalies.gas * 0.018, 18, 55);
        telemetry.environment.humidity = clamp(61 - wave * 2.6 + randomBetween(-0.4, 0.4), 15, 98);
        telemetry.environment.airQuality = clamp(72 + randomBetween(-3, 3) + runtime.anomalies.gas * 2.35, 0, 500);
        telemetry.environment.light = isNight ? randomBetween(8, 34) : randomBetween(610, 760);

        telemetry.power.gridLoad = clamp(42 + Math.sin(runtime.tick / 13) * 5 + runtime.anomalies.power * 0.62, 5, 100);
        telemetry.power.voltage = clamp(12.08 + randomBetween(-0.05, 0.05) - runtime.anomalies.power * 0.011, 8.5, 13);
        telemetry.power.current = clamp(1.55 + telemetry.power.gridLoad * 0.018 + randomBetween(-0.06, 0.06), 0, 6);
        telemetry.power.watts = telemetry.power.voltage * telemetry.power.current;

        telemetry.network.rssi = clamp(-72 + randomBetween(-4, 3) - runtime.anomalies.network * 0.22, -122, -45);
        telemetry.network.packetLoss = clamp(0.35 + randomBetween(0, 0.35) + runtime.anomalies.network * 0.15, 0, 35);
        telemetry.network.latency = Math.round(clamp(42 + randomBetween(-5, 8) + runtime.anomalies.network * 0.8, 20, 360));
    }

    updateTrafficSignals();
    updateTrafficFlow();

    runtime.nodes.environment.online = runtime.anomalies.network < 42;
    runtime.nodes.power.online = true;
    runtime.nodes.gateway.online = true;
    runtime.nodes.gateway.lastSeen = Date.now();

    const airRisk = clamp((telemetry.environment.airQuality - 45) / 2.4, 4, 100);
    const powerRisk = clamp((telemetry.power.gridLoad - 38) * 1.45 + Math.abs(12 - telemetry.power.voltage) * 15, 4, 100);
    let trafficRisk = clamp((telemetry.traffic.density - 22) * 1.25, 4, 100);
    if (runtime.emergency.active) trafficRisk = Math.max(trafficRisk, 55);
    const networkRisk = clamp(telemetry.network.packetLoss * 3.3 + Math.max(0, -telemetry.network.rssi - 78) * 1.5, 4, 100);
    const sensorRisk = clamp(Math.abs(telemetry.environment.temperature - 30) * 6 + Math.abs(telemetry.environment.humidity - 60) * 0.45, 4, 100);

    telemetry.risks = {
        air: round(airRisk),
        power: round(powerRisk),
        traffic: round(trafficRisk),
        network: round(networkRisk),
        sensor: round(sensorRisk)
    };

    telemetry.sectors.environment = round(clamp(100 - airRisk * 0.7 - sensorRisk * 0.18, 0, 100));
    telemetry.sectors.power = round(clamp(100 - powerRisk * 0.82, 0, 100));
    telemetry.sectors.network = round(clamp(100 - networkRisk * 0.84, 0, 100));

    const weightedThreat = airRisk * 0.30 + powerRisk * 0.24 + trafficRisk * 0.16 + networkRisk * 0.20 + sensorRisk * 0.10;
    const peakRisk = Math.max(airRisk, powerRisk, trafficRisk, networkRisk, sensorRisk);
    telemetry.threat.score = Math.round(clamp(weightedThreat * 0.55 + peakRisk * 0.65, 0, 100));
    telemetry.threat.level = threatLevel(telemetry.threat.score);
    telemetry.sectors.security = round(clamp(100 - telemetry.threat.score * 0.8, 0, 100));
    telemetry.cityHealth = Math.round(Object.values(telemetry.sectors).reduce((sum, value) => sum + value, 0) / 4);

    telemetry.environment.temperature = round(telemetry.environment.temperature);
    telemetry.environment.humidity = round(telemetry.environment.humidity);
    telemetry.environment.airQuality = Math.round(telemetry.environment.airQuality);
    telemetry.environment.light = Math.round(telemetry.environment.light);
    telemetry.power.voltage = round(telemetry.power.voltage, 2);
    telemetry.power.current = round(telemetry.power.current, 2);
    telemetry.power.watts = round(telemetry.power.watts);
    telemetry.power.gridLoad = Math.round(telemetry.power.gridLoad);
    telemetry.traffic.density = Math.round(telemetry.traffic.density);
    telemetry.traffic.meanSpeed = Math.round(telemetry.traffic.meanSpeed);
    telemetry.traffic.lanes = { ...runtime.trafficControl.lanes };
    telemetry.traffic.maxPerLane = runtime.trafficControl.maxPerLane;
    telemetry.network.rssi = Math.round(telemetry.network.rssi);
    telemetry.network.packetLoss = round(telemetry.network.packetLoss);

    for (const key of Object.keys(runtime.anomalies)) {
        runtime.anomalies[key] = runtime.anomalies[key] < 0.4 ? 0 : runtime.anomalies[key] * 0.965;
    }

    return buildSnapshot(isNight);
}

function buildSnapshot(isNight = false) {
    const now = Date.now();
    const stageElapsedSeconds = runtime.emergency.active
        ? (now - (runtime.emergency.stageStartedAt || runtime.emergency.startedAt)) / 1000
        : 0;
    const priorityElapsedSeconds = runtime.emergency.active && runtime.emergency.priorityStartedAt
        ? (now - runtime.emergency.priorityStartedAt) / 1000
        : 0;
    const emergencyProgress = runtime.emergency.active && ["priority", "recovery"].includes(runtime.emergency.stage)
        ? runtime.emergency.stage === "recovery"
            ? 1
            : clamp(priorityElapsedSeconds / runtime.emergency.durationSeconds, 0, 1)
        : 0;
    const minGreenRemaining = runtime.emergency.stage === "min_green"
        ? Math.max(0, runtime.emergency.minGreenDelay - stageElapsedSeconds)
        : 0;
    const clearanceRemaining = runtime.emergency.stage === "clear"
        ? Math.max(0, runtime.signalSystem.allRedDuration - stageElapsedSeconds)
        : 0;
    const priorityRemaining = runtime.emergency.stage === "priority"
        ? Math.max(0, runtime.emergency.durationSeconds - priorityElapsedSeconds)
        : runtime.emergency.stage === "min_green" || runtime.emergency.stage === "clear"
            ? runtime.emergency.durationSeconds
            : 0;
    const recoveryRemaining = runtime.emergency.stage === "recovery"
        ? Math.max(0, runtime.signalSystem.allRedDuration - stageElapsedSeconds)
        : runtime.emergency.active && runtime.emergency.stage !== "idle"
            ? runtime.signalSystem.allRedDuration
            : 0;
    const emergencyEtaSeconds = runtime.emergency.active
        ? Math.ceil(minGreenRemaining + clearanceRemaining + priorityRemaining + recoveryRemaining)
        : 0;
    const emergency = {
        ...runtime.emergency,
        progress: emergencyProgress,
        etaSeconds: emergencyEtaSeconds,
        sensorConfirmed: runtime.emergency.active && runtime.emergency.stage === "recovery"
    };
    const junctionState = {
        junction_id: telemetry.traffic.junctionId,
        timestamp: Math.floor(Date.now() / 1000),
        current_phase: telemetry.traffic.phase,
        phase_time_remaining: telemetry.traffic.phaseTimer,
        signals: telemetry.traffic.signals,
        pedestrian: telemetry.traffic.pedestrian,
        vehicle_counts: {
            N: Math.round(runtime.trafficControl.lanes.north || 0),
            S: Math.round(runtime.trafficControl.lanes.south || 0),
            E: Math.round(runtime.trafficControl.lanes.east || 0),
            W: Math.round(runtime.trafficControl.lanes.west || 0)
        },
        active_movements: telemetry.traffic.activeMovements,
        mode: telemetry.traffic.mode
    };
    return {
        ...telemetry,
        junctionState,
        nodes: runtime.nodes,
        packets: runtime.packets,
        uptimeSeconds: Math.floor((Date.now() - runtime.startedAt) / 1000),
        mode: Date.now() < runtime.liveTelemetryUntil ? "HARDWARE" : "SIMULATION",
        isNight,
        lightingMode: runtime.lightingOverride === null ? "AUTO" : runtime.lightingOverride ? "FORCED ON" : "FORCED OFF",
        emergency,
        serverTime: new Date().toISOString()
    };
}

function injectIncident(type) {
    const definitions = {
        gas: ["critical", "Gas concentration surge", "MQ sensor signature exceeded the safe air-quality envelope.", "environment", 74],
        power: ["high", "Power demand spike", "Grid load rose beyond the predicted operating band.", "power", 82],
        traffic: ["medium", "Intersection congestion", "Queue buildup detected on the four-way signal grid.", "signals", 78],
        network: ["high", "Environment node unreachable", "LoRa heartbeat expired; failover monitoring enabled.", "network", 68]
    };
    const definition = definitions[type];
    if (!definition) return false;
    runtime.anomalies[type] = Math.max(runtime.anomalies[type], definition[4]);
    addIncident(definition[0], definition[1], definition[2], definition[3]);
    return true;
}

function recoverSystems() {
    runtime.anomalies = { gas: 0, power: 0, traffic: 0, network: 0 };
    runtime.nodes.environment.online = true;
    telemetry.environment.airQuality = 76;
    telemetry.power.voltage = 12.06;
    telemetry.power.gridLoad = 43;
    telemetry.traffic.density = 35;
    telemetry.network.packetLoss = 0.4;
    telemetry.network.rssi = -72;
    runtime.signalSystem.phase = "PHASE_1";
    runtime.signalSystem.timer = SIGNAL_STATES.PHASE_1.duration;
    runtime.signalSystem.elapsed = 0;
    runtime.signalSystem.mode = "fixed_time";
    runtime.signalSystem.manualHold = false;
    runtime.emergency = {
        active: false,
        type: null,
        route: null,
        startedAt: 0,
        stageStartedAt: 0,
        priorityStartedAt: 0,
        recoveryStartedAt: 0,
        stage: "idle",
        preemptedPhase: null,
        preemptedElapsed: 0,
        resumePhase: "PHASE_1",
        previousMode: "fixed_time",
        previousManualHold: false,
        minGreenDelay: 0,
        durationSeconds: 24
    };
    applySignalState(SIGNAL_STATES.PHASE_1.movements, "green", "PHASE_1", SIGNAL_STATES.PHASE_1.duration);
    addIncident("low", "Autonomous recovery complete", "Affected sectors returned to their nominal operating envelopes.", "security");
}

function dispatchEmergency(type = "ambulance") {
    const allowedTypes = ["ambulance", "fire", "police"];
    if (!allowedTypes.includes(type)) return false;
    if (runtime.emergency.active) return false;
    const route = Object.entries(runtime.trafficControl.lanes).sort((a, b) => b[1] - a[1])[0][0];
    const currentPhase = SIGNAL_STATES[runtime.signalSystem.phase] ? runtime.signalSystem.phase : "PHASE_1";
    const currentElapsed = Math.max(0, runtime.signalSystem.elapsed || 0);
    const minGreenDelay = minGreenDelayFor(currentPhase, currentElapsed);
    const stage = minGreenDelay > 0 ? "min_green" : "clear";
    runtime.emergency = {
        active: true,
        type,
        route,
        startedAt: Date.now(),
        stageStartedAt: Date.now(),
        priorityStartedAt: 0,
        recoveryStartedAt: 0,
        stage,
        preemptedPhase: currentPhase,
        preemptedElapsed: currentElapsed,
        resumePhase: nextGreenPhaseAfter(currentPhase),
        previousMode: runtime.signalSystem.mode === "emergency_preempt" ? "fixed_time" : runtime.signalSystem.mode,
        previousManualHold: Boolean(runtime.signalSystem.manualHold),
        minGreenDelay,
        durationSeconds: 24
    };
    runtime.signalSystem.phase = stage === "min_green" ? "EMERGENCY_MIN_GREEN" : "EMERGENCY_CLEAR";
    runtime.signalSystem.elapsed = 0;
    runtime.signalSystem.timer = stage === "min_green" ? minGreenDelay : runtime.signalSystem.allRedDuration;
    runtime.signalSystem.mode = "emergency_preempt";
    runtime.signalSystem.manualHold = false;
    const label = type.charAt(0).toUpperCase() + type.slice(1);
    const message = stage === "min_green"
        ? `Emergency detected on ${route.toUpperCase()}; honoring ${Math.ceil(minGreenDelay)}s minimum green before all-red.`
        : `Emergency detected on ${route.toUpperCase()}; current phase truncated and all-red clearance started.`;
    addIncident("high", `${label} preemption requested`, message, "signals");
    updateTrafficSignals();
    return true;
}

app.get("/api/status", (_request, response) => response.json(buildSnapshot()));
app.get("/api/junction/J1/state", (_request, response) => response.json(buildSnapshot().junctionState));

app.post("/api/signals/mode", (request, response) => {
    const { mode, manualHold = false } = request.body || {};
    if (!ALLOWED_SIGNAL_MODES.includes(mode)) {
        return response.status(400).json({ error: `mode must be one of: ${ALLOWED_SIGNAL_MODES.join(", ")}` });
    }
    if (mode === "emergency_preempt") {
        if (!dispatchEmergency(request.body?.type || "ambulance")) {
            return response.status(400).json({ error: "Emergency type must be ambulance, fire, or police." });
        }
        const snapshot = updateSimulation();
        io.emit("cityData", snapshot);
        return response.json({ accepted: true, junctionState: snapshot.junctionState });
    }
    runtime.signalSystem.mode = mode;
    runtime.signalSystem.manualHold = mode === "manual_override" && Boolean(manualHold);
    const snapshot = updateSimulation();
    io.emit("cityData", snapshot);
    response.json({ accepted: true, junctionState: snapshot.junctionState });
});

app.post("/api/telemetry", (request, response) => {
    const { nodeId, telemetry: incoming } = request.body || {};
    if (!incoming || typeof incoming !== "object" || !["environment", "power"].includes(nodeId)) {
        return response.status(400).json({ error: "Expected nodeId (environment or power) and telemetry object." });
    }

    const allowed = nodeId === "environment"
        ? ["temperature", "humidity", "airQuality", "light"]
        : ["voltage", "current", "watts", "gridLoad"];

    for (const key of allowed) {
        if (Number.isFinite(Number(incoming[key]))) telemetry[nodeId][key] = Number(incoming[key]);
    }

    runtime.nodes[nodeId].online = true;
    runtime.nodes[nodeId].lastSeen = Date.now();
    runtime.liveTelemetryUntil = Date.now() + 10000;
    response.status(202).json({ accepted: true, nodeId });
});

app.post("/api/incidents/:type", (request, response) => {
    if (!injectIncident(request.params.type)) return response.status(404).json({ error: "Unknown incident type." });
    const snapshot = updateSimulation();
    io.emit("cityData", snapshot);
    response.json({ accepted: true, snapshot });
});

app.post("/api/recover", (_request, response) => {
    recoverSystems();
    const snapshot = updateSimulation();
    io.emit("cityData", snapshot);
    response.json({ accepted: true, snapshot });
});

app.post("/api/emergency/:type", (request, response) => {
    if (!dispatchEmergency(request.params.type)) return response.status(400).json({ error: "Emergency type must be ambulance, fire, or police." });
    const snapshot = updateSimulation();
    io.emit("cityData", snapshot);
    response.json({ accepted: true, snapshot });
});

io.on("connection", (socket) => {
    socket.emit("cityData", updateSimulation());
    socket.on("triggerIncident", (type) => {
        if (injectIncident(type)) io.emit("cityData", updateSimulation());
    });
    socket.on("recoverSystems", () => {
        recoverSystems();
        io.emit("cityData", updateSimulation());
    });
    socket.on("dispatchEmergency", (type) => {
        if (dispatchEmergency(type)) io.emit("cityData", updateSimulation());
    });
    socket.on("setSignalMode", ({ mode, manualHold = false, type = "ambulance" } = {}) => {
        if (!ALLOWED_SIGNAL_MODES.includes(mode)) return;
        if (mode === "emergency_preempt") {
            if (dispatchEmergency(type)) io.emit("cityData", updateSimulation());
            return;
        }
        runtime.signalSystem.mode = mode;
        runtime.signalSystem.manualHold = mode === "manual_override" && Boolean(manualHold);
        io.emit("cityData", updateSimulation());
    });
    socket.on("toggleLighting", () => {
        if (runtime.lightingOverride === null) runtime.lightingOverride = true;
        else if (runtime.lightingOverride === true) runtime.lightingOverride = false;
        else runtime.lightingOverride = null;
        io.emit("cityData", updateSimulation());
    });
});

setInterval(() => io.emit("cityData", updateSimulation()), TICK_MS);

server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
        console.error(`Port ${PORT} is already in use. Stop the other Sentinel-X instance or run: $env:PORT=3001; npm start`);
        process.exit(1);
    }
    console.error("Failed to start Sentinel-X server:", error.message);
    process.exit(1);
});

server.listen(PORT, () => {
    console.log(`Sentinel-X command center ready at http://localhost:${PORT}`);
});
