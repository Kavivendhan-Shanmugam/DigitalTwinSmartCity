const $ = (id) => document.getElementById(id);

const zoneMeta = {
    environment: {
        code: "A",
        title: "ENVIRONMENT",
        detail: "Temperature, humidity, atmospheric quality and daylight telemetry."
    },
    power: {
        code: "B",
        title: "POWER GRID",
        detail: "Voltage, current, demand and distribution health monitoring."
    },
    network: {
        code: "C",
        title: "LORA MESH",
        detail: "Long-range node availability, signal strength and packet integrity."
    },
    security: {
        code: "D",
        title: "CYBER DEFENSE",
        detail: "Anomaly fusion, city health scoring and autonomous response."
    }
};

const SIGNAL_COLORS = { red: "#ff4161", yellow: "#ffbf5a", green: "#41f3a4" };
const TRAFFIC_ARMS = ["north", "east", "south", "west"];
const ARM_CODES = { north: "N", south: "S", east: "E", west: "W" };
const MOVEMENT_TYPES = ["straight", "left", "right"];
const DENSITY_STOPS = [
    { limit: 32, label: "LOW", rgb: [65, 243, 164] },
    { limit: 58, label: "MODERATE", rgb: [255, 191, 90] },
    { limit: 78, label: "HEAVY", rgb: [255, 122, 69] },
    { limit: 101, label: "CRITICAL", rgb: [255, 65, 97] }
];

const state = {
    selectedSector: "environment",
    data: {
        environment: { temperature: 0, humidity: 0, airQuality: 0, light: 0 },
        power: { voltage: 0, current: 0, watts: 0, gridLoad: 0 },
        traffic: {
            density: 0,
            vehicles: 0,
            meanSpeed: 0,
            phase: "PHASE_1",
            phaseTimer: 30,
            mode: "fixed_time",
            signals: {
                N: { straight: "red", left: "red", right: "red" },
                S: { straight: "red", left: "red", right: "red" },
                E: { straight: "red", left: "red", right: "red" },
                W: { straight: "red", left: "red", right: "red" }
            },
            armSignals: { north: "red", south: "red", east: "red", west: "red" },
            activeMovements: [],
            lanes: { north: 0, east: 0, south: 0, west: 0 },
            maxPerLane: 20
        },
        network: { rssi: -120, packetLoss: 100, latency: 0 },
        sectors: { environment: 0, power: 0, network: 0, security: 0 },
        risks: { air: 0, power: 0, traffic: 0, network: 0, sensor: 0 },
        threat: { score: 0, level: "NORMAL" },
        cityHealth: 0,
        nodes: {
            environment: { online: false },
            power: { online: false },
            gateway: { online: false }
        },
        incidents: [],
        packets: 0,
        uptimeSeconds: 0,
        mode: "SIMULATION",
        isNight: false,
        lightingMode: "AUTO",
        emergency: { active: false, type: null, route: null, progress: 0, etaSeconds: 0 }
    },
    lastIncidentId: null
};

function formatUptime(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, "0");
    const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, "0");
    const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
    return `${hours}:${minutes}:${seconds}`;
}

function riskColor(value) {
    if (value >= 70) return "#ff4161";
    if (value >= 42) return "#ffbf5a";
    return "#41f3a4";
}

function healthColor(value) {
    if (value < 48) return "#ff4161";
    if (value < 75) return "#ffbf5a";
    return "#41f3a4";
}

function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, Number(value) || 0));
}

function densityStop(value) {
    const percent = clampNumber(value, 0, 100);
    return DENSITY_STOPS.find((stop) => percent < stop.limit) || DENSITY_STOPS[DENSITY_STOPS.length - 1];
}

function densityColor(value, alpha = 1) {
    const [red, green, blue] = densityStop(value).rgb;
    if (alpha >= 1) return `rgb(${red}, ${green}, ${blue})`;
    return `rgba(${red}, ${green}, ${blue}, ${clampNumber(alpha, 0, 1)})`;
}

function signalStatusCopy(signal, priority = false) {
    if (priority) return "CLEAR";
    if (signal === "green") return "CLEARING";
    if (signal === "yellow") return "WAIT";
    return "HOLD";
}

function movementSignal(traffic, arm, movement) {
    const code = ARM_CODES[arm];
    const movementSignals = traffic?.signals?.[code];
    if (movementSignals) return movementSignals[movement] || "red";
    return traffic?.signals?.[arm] || "red";
}

function aggregateArmSignal(traffic, arm) {
    if (traffic?.armSignals?.[arm]) return traffic.armSignals[arm];
    const movementStates = MOVEMENT_TYPES.map((movement) => movementSignal(traffic, arm, movement));
    if (movementStates.includes("green")) return "green";
    if (movementStates.includes("yellow")) return "yellow";
    return "red";
}

function cityCondition(health, threat) {
    if (threat >= 70 || health < 48) return ["CRITICAL", "critical", "Immediate response protocols are active."];
    if (threat >= 38 || health < 75) return ["DEGRADED", "warning", "Anomalies are affecting city readiness."];
    return ["STABLE", "stable", "All monitored systems are within operating range."];
}

function updateSector(name, value) {
    const bar = $(`${name}Bar`);
    const label = $(`${name}Health`);
    if (!bar || !label) return;
    const color = healthColor(value);
    bar.style.width = `${value}%`;
    bar.style.background = color;
    bar.style.boxShadow = `0 0 8px ${color}`;
    label.textContent = Math.round(value);
    label.style.color = color;
}

function formatSignalPhase(phase) {
    return String(phase || "PHASE_1").replaceAll("_", " ");
}

function formatSignalMode(mode) {
    return String(mode || "fixed_time").replaceAll("_", " ").toUpperCase();
}

function formatMovementName(movement) {
    const [arm, type] = String(movement || "").split("_");
    if (!arm || !type) return "";
    return `${arm} ${type}`;
}

function formatEmergencyStage(stage) {
    const labels = {
        detected: "EMERGENCY DETECTED",
        min_green: "MIN-GREEN HOLD",
        clearance: "ALL-RED CLEARANCE",
        clear: "ALL-RED CLEARANCE",
        priority: "PRIORITY GREEN",
        recovery_wait: "RECOVERY ALL-RED",
        recovery: "RECOVERY ALL-RED"
    };
    return labels[stage] || "EMERGENCY";
}

function emergencyRoute(emergency) {
    return emergency?.route || emergency?.currentEmergency?.route || null;
}

function emergencyType(emergency) {
    return emergency?.type || emergency?.currentEmergency?.type || null;
}

function isEmergencyPriority(emergency) {
    return emergency?.active && emergency.stage === "priority";
}

function isEmergencyRecovery(emergency) {
    return emergency?.stage === "recovery_wait" || emergency?.stage === "recovery";
}

function emergencyProgress(emergency) {
    const raw = emergency?.stageProgress ?? emergency?.progress ?? 0;
    const value = clampNumber(raw, 0, raw > 1 ? 100 : 1);
    return value > 1 ? value / 100 : value;
}

function updateSignalPanel(traffic) {
    $("signalPhase").textContent = formatSignalPhase(traffic.phase);
    $("signalPhaseLabel").textContent = formatSignalPhase(traffic.phase);
    $("signalPhaseTimer").textContent = `${Math.max(0, traffic.phaseTimer || 0)}s`;
    $("signalVehicleCount").textContent = traffic.vehicles ?? 0;
    $("signalDensity").textContent = `${Math.round(traffic.density ?? 0)}%`;
    $("signalModeLabel").textContent = formatSignalMode(traffic.mode);
    const activeMovements = traffic.activeMovements || [];
    $("signalMovementList").textContent = activeMovements.length
        ? activeMovements.map(formatMovementName).join(" / ")
        : "ALL RED CLEARANCE";

    document.querySelectorAll(".signal-post").forEach((post) => {
        const arm = post.dataset.arm;
        const active = aggregateArmSignal(traffic, arm);
        post.querySelectorAll(".signal-lamp").forEach((lamp) => {
            lamp.classList.toggle("active", lamp.classList.contains(active));
        });
    });

    document.querySelectorAll("[data-signal-mode]").forEach((button) => {
        const isActive = button.dataset.signalMode === traffic.mode;
        button.classList.toggle("active", isActive);
    });
}

function updateIncidents(incidents) {
    const newestId = incidents[0]?.id ?? null;
    if (newestId === state.lastIncidentId) return;
    state.lastIncidentId = newestId;
    const feed = $("incidentFeed");

    if (!incidents.length) {
        feed.innerHTML = '<div class="empty-state">No classified incidents.</div>';
        return;
    }

    feed.innerHTML = incidents.slice(0, 6).map((incident) => {
        const time = new Date(incident.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        return `
            <div class="incident-item ${incident.severity}">
                <span class="incident-time">${time}</span>
                <span class="incident-severity"></span>
                <div class="incident-copy">
                    <strong>${incident.title}</strong>
                    <p>${incident.message}</p>
                </div>
            </div>`;
    }).join("");
}

function updateNode(elementId, node) {
    const element = $(elementId);
    const online = Boolean(node?.online);
    element.classList.toggle("offline", !online);
    element.querySelector(":scope > b").textContent = online ? "ONLINE" : "OFFLINE";
}

function updateDashboard(data) {
    state.data = data;

    $("temperature").textContent = Number(data.environment.temperature).toFixed(1);
    $("temperatureTrend").textContent = data.environment.temperature > 36 ? "ABOVE NOMINAL" : "WITHIN NOMINAL BAND";
    $("airQuality").textContent = Math.round(data.environment.airQuality);
    $("airStatus").textContent = data.environment.airQuality > 180 ? "HAZARDOUS SIGNATURE" : data.environment.airQuality > 100 ? "ELEVATED PARTICULATES" : "AIR QUALITY GOOD";
    $("gridLoad").textContent = Math.round(data.power.gridLoad);
    $("powerValue").textContent = `${Number(data.power.watts).toFixed(1)} W / ${Number(data.power.voltage).toFixed(2)} V`;
    $("signalPhase").textContent = formatSignalPhase(data.traffic.phase);
    $("vehicleCount").textContent = `${Math.round(data.traffic.density)}% DENSITY / ${data.traffic.meanSpeed} KMH`;
    $("packetIntegrity").textContent = Math.max(0, 100 - data.network.packetLoss).toFixed(1);
    $("rssiValue").textContent = `${data.network.rssi} dBm / ${data.network.latency} ms`;

    $("operationMode").textContent = data.mode;
    $("cityHealth").textContent = Math.round(data.cityHealth);
    $("healthRing").style.setProperty("--health", data.cityHealth);
    $("healthRing").style.setProperty("--health-color", healthColor(data.cityHealth));

    const [condition, conditionClass, summary] = cityCondition(data.cityHealth, data.threat.score);
    const conditionPill = $("cityCondition");
    conditionPill.textContent = condition;
    conditionPill.className = `status-pill ${conditionClass}`;
    $("healthSummary").textContent = summary;

    Object.entries(data.sectors).forEach(([name, value]) => updateSector(name, value));

    const threatColor = riskColor(data.threat.score);
    $("threatLevel").textContent = data.threat.level;
    $("threatLevel").style.color = threatColor;
    $("threatScore").textContent = Math.round(data.threat.score);
    $("threatPanel").style.setProperty("--threat-color", threatColor);

    $("weatherReadout").textContent = `HUM ${Number(data.environment.humidity).toFixed(1)}%`;
    $("lightReadout").textContent = `LUX ${Math.round(data.environment.light).toString().padStart(4, "0")}`;
    $("lightingButton").textContent = `LIGHTS: ${data.lightingMode}`;
    updateSignalPanel(data.traffic);

    const emergency = data.emergency || { active: false };
    const emergencyBanner = $("emergencyBanner");
    emergencyBanner.classList.toggle("active", emergency.active);
    if (emergency.active) {
        const emergencyStage = formatEmergencyStage(emergency.stage);
        const type = emergencyType(emergency) || "emergency";
        const route = emergencyRoute(emergency) || "unknown";
        $("emergencyTitle").textContent = `${emergencyStage} / ${String(type).toUpperCase()} / ${String(route).toUpperCase()} CORRIDOR`;
        $("emergencyEta").textContent = `ETA ${emergency.etaSeconds}s`;
    }
    $("packetCount").textContent = Math.round(data.packets).toString().padStart(6, "0");
    $("packetLoss").textContent = `${Number(data.network.packetLoss).toFixed(1)}%`;
    $("uptime").textContent = formatUptime(data.uptimeSeconds);

    updateNode("nodeEnvironment", data.nodes.environment);
    updateNode("nodePower", data.nodes.power);
    updateNode("nodeGateway", data.nodes.gateway);
    updateIncidents(data.incidents || []);
    drawThreatRadar(data.risks);
}

function selectSector(name) {
    if (!zoneMeta[name]) return;
    state.selectedSector = name;
    const meta = zoneMeta[name];
    document.querySelectorAll(".sector-row").forEach((row) => row.classList.toggle("active", row.dataset.sector === name));
    $("selectedSectorCode").textContent = meta.code;
    $("zoneCode").textContent = `SECTOR ${meta.code}`;
    $("zoneTitle").textContent = meta.title;
    $("zoneDetail").textContent = meta.detail;
}

function drawThreatRadar(risks) {
    const canvas = $("threatRadar");
    const context = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2 + 2;
    const radius = Math.min(width, height) * 0.39;
    const entries = [
        ["AIR", risks.air],
        ["GRID", risks.power],
        ["SIG", risks.traffic],
        ["NET", risks.network],
        ["SENSOR", risks.sensor]
    ];
    const angles = entries.map((_, index) => -Math.PI / 2 + index * Math.PI * 2 / entries.length);

    context.clearRect(0, 0, width, height);
    context.lineWidth = 1;

    for (let ring = 1; ring <= 4; ring += 1) {
        context.beginPath();
        angles.forEach((angle, index) => {
            const distance = radius * ring / 4;
            const x = centerX + Math.cos(angle) * distance;
            const y = centerY + Math.sin(angle) * distance;
            if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
        });
        context.closePath();
        context.strokeStyle = `rgba(72, 184, 218, ${0.08 + ring * 0.035})`;
        context.stroke();
    }

    angles.forEach((angle) => {
        context.beginPath();
        context.moveTo(centerX, centerY);
        context.lineTo(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius);
        context.strokeStyle = "rgba(72, 184, 218, .12)";
        context.stroke();
    });

    context.beginPath();
    entries.forEach((entry, index) => {
        const distance = radius * Math.max(0.08, entry[1] / 100);
        const x = centerX + Math.cos(angles[index]) * distance;
        const y = centerY + Math.sin(angles[index]) * distance;
        if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
    });
    context.closePath();
    const maximumRisk = Math.max(...entries.map((entry) => entry[1]));
    const color = riskColor(maximumRisk);
    context.fillStyle = `${color}22`;
    context.strokeStyle = color;
    context.shadowColor = color;
    context.shadowBlur = 7;
    context.fill();
    context.stroke();
    context.shadowBlur = 0;

    context.fillStyle = "#698397";
    context.font = "7px Consolas, monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    entries.forEach((entry, index) => {
        const x = centerX + Math.cos(angles[index]) * (radius + 13);
        const y = centerY + Math.sin(angles[index]) * (radius + 10);
        context.fillText(entry[0], x, y);
    });
}

/**
 * CityRenderer - Main canvas rendering engine for the digital twin
 *
 * Canvas Layout (logical 1000x620):
 * ┌─────────────────────────────────────────────────────────────┐
 * │  Zone A (42,42)        │         Zone B (678,42)           │
 * │  ENVIRONMENT           │          POWER                     │
 * ├────────────────────────┼───────────────────────────────────┤
 * │                        │                                   │
 * │   WEST ROAD ───────────┼─────────────────── EAST ROAD      │
 * │                        │                                   │
 * │                        │       ┌─────────┐                 │
 * │                        │       │   INT   │                 │
 * │                        │       └─────────┘                 │
 * │                        │                                   │
 * │   Zone D (42,423)     │         Zone C (678,423)          │
 * │   SECURITY            │          NETWORK                    │
 * └────────────────────────┴───────────────────────────────────┘
 *
 * Road Configuration:
 * - Horizontal Road: Y-center at 310, Width 120px
 * - Vertical Road: X-center at 500, Width 120px
 * - Intersection Box: 440-560 X, 250-370 Y (120x120)
 * - Lane Width: 30px per lane (2 lanes each direction)
 * - Median/Separator: 30px center divider
 */
class CityRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.context = canvas.getContext("2d");

        // Logical canvas dimensions
        this.width = 1000;
        this.height = 620;
        this.elapsed = 0;
        this.lastFrame = performance.now();

        // ═══════════════════════════════════════════════════════
        // ROAD CONFIGURATION - All road geometry defined here
        // ═══════════════════════════════════════════════════════

        // Road center line and width
        this.road = {
            cx: 500,                    // Horizontal road center X
            cy: 310,                    // Vertical road center Y
            width: 120,                 // Total road width (both directions)
            half: 60,                   // Half width
            laneWidth: 30,              // Width of each lane
            medianWidth: 30,            // Center divider width
            stopLineOffset: 15          // Stop line offset from intersection
        };

        // Intersection box (the junction area)
        this.intersection = {
            x1: 440,                    // Left edge
            y1: 250,                    // Top edge
            x2: 560,                    // Right edge
            y2: 370,                    // Bottom edge
            cx: 500,                    // Center X
            cy: 310                     // Center Y
        };

        // Stop lines - where vehicles stop before intersection
        this.stopLines = {
            north: { x1: 440, y1: 248, x2: 560, y2: 248 },  // Top stop line
            south: { x1: 440, y1: 372, x2: 560, y2: 372 },  // Bottom stop line
            east: { x1: 562, y1: 250, x2: 562, y2: 370 },   // Right stop line
            west: { x1: 438, y1: 250, x2: 438, y2: 370 }   // Left stop line
        };

        // ═══════════════════════════════════════════════════════
        // ZONES - Four sector zones for city monitoring
        // ═══════════════════════════════════════════════════════
        this.zones = {
            environment: { x: 42, y: 42, w: 260, h: 150, cx: 172, cy: 117 },
            power: { x: 678, y: 42, w: 280, h: 150, cx: 818, cy: 117 },
            network: { x: 678, y: 430, w: 280, h: 150, cx: 818, cy: 505 },
            security: { x: 42, y: 430, w: 280, h: 150, cx: 172, cy: 505 }
        };

        // ═══════════════════════════════════════════════════════
        // SIGNAL POSTS - Traffic light positions at stop lines
        // ═══════════════════════════════════════════════════════
        this.signalPosts = [
            { x: 470, y: 395, arm: "north" },  // North signal - far side of intersection (below)
            { x: 425, y: 290, arm: "east" },   // East signal - far side of intersection (left)
            { x: 530, y: 225, arm: "south" },  // South signal - far side of intersection (above)
            { x: 575, y: 330, arm: "west" }    // West signal - far side of intersection (right)
        ];

        // ═══════════════════════════════════════════════════════
        // BUILDINGS - City buildings in quadrants
        // ═══════════════════════════════════════════════════════
        // [x, y, width, height, floors]
        this.buildings = [
            // Top-left quadrant (near environment zone)
            [70, 60, 40, 35, 6], [125, 55, 55, 45, 8], [195, 70, 35, 55, 5],
            // Top-right quadrant (near power zone)
            [700, 55, 45, 55, 7], [760, 65, 50, 40, 9], [830, 75, 35, 50, 6],
            // Bottom-left quadrant (near security zone)
            [70, 455, 45, 50, 7], [130, 445, 60, 40, 8], [205, 465, 30, 45, 5],
            // Bottom-right quadrant (near network zone)
            [700, 455, 40, 55, 8], [760, 445, 55, 65, 9], [835, 460, 35, 40, 6]
        ];

        // Street light positions
        this.streetLights = this.calculateStreetLightPositions();

        // Start rendering
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(canvas.parentElement);
        this.canvas.addEventListener("click", (event) => this.handleClick(event));
        this.resize();
        this.draw();
        requestAnimationFrame((time) => this.frame(time));
    }

    /**
     * Calculate street light positions along roads
     */
    calculateStreetLightPositions() {
        const positions = [];
        const road = this.road;

        // Lights along vertical road (north and south approaches)
        // North approach (above intersection)
        for (let y = 40; y < this.intersection.y1; y += 60) {
            positions.push({ x: road.cx - road.half - 15, y: y }); // Left side
            positions.push({ x: road.cx + road.half + 15, y: y }); // Right side
        }

        // South approach (below intersection)
        for (let y = this.intersection.y2 + 20; y < this.height - 20; y += 60) {
            positions.push({ x: road.cx - road.half - 15, y: y }); // Left side
            positions.push({ x: road.cx + road.half + 15, y: y }); // Right side
        }

        // Lights along horizontal road (east and west approaches)
        // West approach (left of intersection)
        for (let x = 20; x < this.intersection.x1 - 10; x += 55) {
            positions.push({ x: x, y: road.cy - road.half - 15 }); // Top side
            positions.push({ x: x, y: road.cy + road.half + 15 }); // Bottom side
        }

        // East approach (right of intersection)
        for (let x = this.intersection.x2 + 20; x < this.width - 20; x += 55) {
            positions.push({ x: x, y: road.cy - road.half - 15 }); // Top side
            positions.push({ x: x, y: road.cy + road.half + 15 }); // Bottom side
        }

        return positions;
    }

    /**
     * Handle canvas resize maintaining aspect ratio
     */
    resize() {
        const bounds = this.canvas.parentElement.getBoundingClientRect();
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.max(1, Math.round(bounds.width * ratio));
        this.canvas.height = Math.max(1, Math.round(bounds.height * ratio));
        this.canvas.style.width = `${bounds.width}px`;
        this.canvas.style.height = `${bounds.height}px`;
    }

    /**
     * Handle click events for zone selection
     */
    handleClick(event) {
        const bounds = this.canvas.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * this.width;
        const y = (event.clientY - bounds.top) / bounds.height * this.height;
        const match = Object.entries(this.zones).find(([, zone]) =>
            x >= zone.x && x <= zone.x + zone.w &&
            y >= zone.y && y <= zone.y + zone.h
        );
        if (match) selectSector(match[0]);
    }

    /**
     * Animation frame loop
     */
    frame(time) {
        const delta = Math.min(50, time - this.lastFrame) / 1000;
        this.lastFrame = time;
        this.elapsed += delta;
        this.draw();
        requestAnimationFrame((nextTime) => this.frame(nextTime));
    }

    /**
     * Set up logical canvas coordinate system
     */
    setupLogicalCanvas() {
        const ratioX = this.canvas.width / this.width;
        const ratioY = this.canvas.height / this.height;
        this.context.setTransform(ratioX, 0, 0, ratioY, 0, 0);
        this.context.clearRect(0, 0, this.width, this.height);
    }

    /**
     * Main draw function - renders all city elements in order
     */
    draw() {
        this.setupLogicalCanvas();
        this.drawGrid();           // Background grid
        this.drawZones();         // Sector zones
        this.drawLinks();         // Zone connection lines
        this.drawRoads();         // Road surfaces
        this.drawLaneMarkings();  // Lane lines and arrows
        this.drawStopLines();      // Stop lines at signals
        this.drawCrosswalks();     // Pedestrian crossings
        this.drawTrafficDensity(); // Colored density overlay
        this.drawIntersection();   // Junction box
        this.drawEmergencyCorridor(); // Emergency vehicle route
        this.drawBuildings();      // City buildings
        this.drawStreetLights();   // Street lighting
        this.drawTrafficLights();  // Signal posts
        this.drawAmbulance();      // Emergency vehicle
        this.drawRoadLabels();     // Direction labels (N/S/E/W)
        this.drawZoneLabels();     // Zone information
    }

    /**
     * Draw background grid pattern
     */
    drawGrid() {
        const ctx = this.context;
        ctx.fillStyle = "#040c14";
        ctx.fillRect(0, 0, this.width, this.height);

        ctx.lineWidth = 1;
        for (let x = 0; x <= this.width; x += 25) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.height);
            ctx.strokeStyle = x % 100 === 0 ? "rgba(56,217,255,.055)" : "rgba(56,217,255,.018)";
            ctx.stroke();
        }
        for (let y = 0; y <= this.height; y += 25) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(this.width, y);
            ctx.strokeStyle = y % 100 === 0 ? "rgba(56,217,255,.055)" : "rgba(56,217,255,.018)";
            ctx.stroke();
        }
    }

    /**
     * Draw the four sector zones
     */
    drawZones() {
        const ctx = this.context;
        Object.entries(this.zones).forEach(([name, zone]) => {
            const health = state.data.sectors[name] ?? 100;
            const color = healthColor(health);
            const selected = state.selectedSector === name;

            ctx.save();
            ctx.setLineDash(selected ? [7, 5] : [3, 8]);
            ctx.lineDashOffset = -this.elapsed * (selected ? 12 : 5);
            ctx.lineWidth = selected ? 1.4 : 1;
            ctx.strokeStyle = selected ? `${color}aa` : `${color}38`;
            ctx.fillStyle = selected ? `${color}08` : "rgba(12,38,50,.035)";
            ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
            ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
            ctx.restore();

            // Pulse effect for low health zones
            if (health < 74) {
                const pulse = 14 + (Math.sin(this.elapsed * 3) + 1) * 9;
                ctx.beginPath();
                ctx.arc(zone.cx, zone.cy, pulse, 0, Math.PI * 2);
                ctx.strokeStyle = `${color}${health < 48 ? "bb" : "77"}`;
                ctx.stroke();
            }
        });
    }

    /**
     * Draw LoRa network connection lines between zones
     */
    drawLinks() {
        const ctx = this.context;
        const gateway = this.zones.network;
        const targets = [this.zones.environment, this.zones.power, this.zones.security];

        targets.forEach((target, index) => {
            const offline = index === 0 && !state.data.nodes.environment?.online;
            ctx.beginPath();
            ctx.moveTo(gateway.cx, gateway.cy);
            ctx.lineTo(target.cx, target.cy);
            ctx.setLineDash([5, 9]);
            ctx.lineDashOffset = -this.elapsed * 14;
            ctx.strokeStyle = offline ? "rgba(255,65,97,.5)" : "rgba(56,217,255,.22)";
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.setLineDash([]);
        });
    }

    /**
     * Draw road surfaces (horizontal and vertical)
     */
    drawRoads() {
        const ctx = this.context;
        const road = this.road;

        // Road surface fill
        ctx.fillStyle = "#07121c";

        // Horizontal road (full width)
        ctx.fillRect(0, road.cy - road.half, this.width, road.width);

        // Vertical road (full height)
        ctx.fillRect(road.cx - road.half, 0, road.width, this.height);

        // Road borders
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(56,217,255,.15)";
        ctx.strokeRect(0, road.cy - road.half, this.width, road.width);
        ctx.strokeRect(road.cx - road.half, 0, road.width, this.height);
    }

    /**
     * Draw lane markings: center divider, lane lines, arrows
     */
    drawLaneMarkings() {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;

        // Center median divider (solid double line)
        ctx.save();
        ctx.strokeStyle = "rgba(255, 220, 100, 0.5)"; // Yellow center line
        ctx.lineWidth = 2;

        // Vertical center line
        ctx.beginPath();
        ctx.moveTo(road.cx, 0);
        ctx.lineTo(road.cx, box.y1);
        ctx.moveTo(road.cx, box.y2);
        ctx.lineTo(road.cx, this.height);
        // Horizontal center line
        ctx.moveTo(0, road.cy);
        ctx.lineTo(box.x1, road.cy);
        ctx.moveTo(box.x2, road.cy);
        ctx.lineTo(this.width, road.cy);
        ctx.stroke();
        ctx.restore();

        // Dashed lane dividers
        ctx.save();
        ctx.setLineDash([18, 16]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(255,255,255,.35)";

        // North approach lanes
        const northCenterX = road.cx;
        ctx.beginPath();
        // Left lane divider
        ctx.moveTo(northCenterX - road.laneWidth, 0);
        ctx.lineTo(northCenterX - road.laneWidth, box.y1 - 5);
        // Right lane divider
        ctx.moveTo(northCenterX + road.laneWidth, 0);
        ctx.lineTo(northCenterX + road.laneWidth, box.y1 - 5);

        // South approach lanes
        ctx.moveTo(northCenterX - road.laneWidth, box.y2 + 5);
        ctx.lineTo(northCenterX - road.laneWidth, this.height);
        ctx.moveTo(northCenterX + road.laneWidth, box.y2 + 5);
        ctx.lineTo(northCenterX + road.laneWidth, this.height);

        // West approach lanes
        const westCenterY = road.cy;
        ctx.moveTo(0, westCenterY - road.laneWidth);
        ctx.lineTo(box.x1 - 5, westCenterY - road.laneWidth);
        ctx.moveTo(0, westCenterY + road.laneWidth);
        ctx.lineTo(box.x1 - 5, westCenterY + road.laneWidth);

        // East approach lanes
        ctx.moveTo(box.x2 + 5, westCenterY - road.laneWidth);
        ctx.lineTo(this.width, westCenterY - road.laneWidth);
        ctx.moveTo(box.x2 + 5, westCenterY + road.laneWidth);
        ctx.lineTo(this.width, westCenterY + road.laneWidth);

        ctx.stroke();
        ctx.restore();

        // Direction arrows
        this.drawDirectionArrows();
    }

    /**
     * Draw directional arrows on roads
     */
    drawDirectionArrows() {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;

        ctx.fillStyle = "rgba(150, 180, 200, 0.4)";
        ctx.font = "10px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        // North approach - arrows pointing up (southbound traffic)
        ctx.save();
        ctx.translate(road.cx - road.laneWidth * 0.7, 100);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText("→", 0, 0);
        ctx.restore();

        ctx.save();
        ctx.translate(road.cx + road.laneWidth * 0.7, 100);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText("→", 0, 0);
        ctx.restore();

        // South approach - arrows pointing down (northbound traffic)
        ctx.save();
        ctx.translate(road.cx - road.laneWidth * 0.7, this.height - 80);
        ctx.rotate(Math.PI / 2);
        ctx.fillText("→", 0, 0);
        ctx.restore();

        ctx.save();
        ctx.translate(road.cx + road.laneWidth * 0.7, this.height - 80);
        ctx.rotate(Math.PI / 2);
        ctx.fillText("→", 0, 0);
        ctx.restore();

        // West approach - arrows pointing right (eastbound traffic)
        ctx.save();
        ctx.translate(80, road.cy - road.laneWidth * 0.7);
        ctx.fillText("→", 0, 0);
        ctx.restore();

        ctx.save();
        ctx.translate(80, road.cy + road.laneWidth * 0.7);
        ctx.fillText("→", 0, 0);
        ctx.restore();

        // East approach - arrows pointing left (westbound traffic)
        ctx.save();
        ctx.translate(this.width - 80, road.cy - road.laneWidth * 0.7);
        ctx.rotate(Math.PI);
        ctx.fillText("→", 0, 0);
        ctx.restore();

        ctx.save();
        ctx.translate(this.width - 80, road.cy + road.laneWidth * 0.7);
        ctx.rotate(Math.PI);
        ctx.fillText("→", 0, 0);
        ctx.restore();
    }

    /**
     * Draw stop lines at traffic signals
     */
    drawStopLines() {
        const ctx = this.context;
        const road = this.road;

        // Stop line styling
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
        ctx.lineWidth = 3;

        // North stop line (before entering intersection)
        ctx.beginPath();
        ctx.moveTo(road.cx - road.half + 10, road.cy - road.half - 2);
        ctx.lineTo(road.cx + road.half - 10, road.cy - road.half - 2);
        ctx.stroke();

        // South stop line
        ctx.beginPath();
        ctx.moveTo(road.cx - road.half + 10, road.cy + road.half + 2);
        ctx.lineTo(road.cx + road.half - 10, road.cy + road.half + 2);
        ctx.stroke();

        // East stop line
        ctx.beginPath();
        ctx.moveTo(road.cx + road.half + 2, road.cy - road.half + 10);
        ctx.lineTo(road.cx + road.half + 2, road.cy + road.half - 10);
        ctx.stroke();

        // West stop line
        ctx.beginPath();
        ctx.moveTo(road.cx - road.half - 2, road.cy - road.half + 10);
        ctx.lineTo(road.cx - road.half - 2, road.cy + road.half - 10);
        ctx.stroke();

        ctx.restore();
    }

    /**
     * Draw pedestrian crosswalks
     */
    drawCrosswalks() {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;

        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);

        // North crosswalk (before intersection)
        const crosswalkWidth = 8;
        const crosswalkSpacing = 12;
        for (let x = box.x1 + 15; x < box.x2 - 15; x += crosswalkSpacing) {
            ctx.beginPath();
            ctx.moveTo(x, road.cy - road.half - 8);
            ctx.lineTo(x, road.cy - road.half - 8 - crosswalkWidth);
            ctx.stroke();
        }

        // South crosswalk
        for (let x = box.x1 + 15; x < box.x2 - 15; x += crosswalkSpacing) {
            ctx.beginPath();
            ctx.moveTo(x, road.cy + road.half + 8);
            ctx.lineTo(x, road.cy + road.half + 8 + crosswalkWidth);
            ctx.stroke();
        }

        // West crosswalk
        for (let y = box.y1 + 15; y < box.y2 - 15; y += crosswalkSpacing) {
            ctx.beginPath();
            ctx.moveTo(road.cx - road.half - 8 - crosswalkWidth, y);
            ctx.lineTo(road.cx - road.half - 8, y);
            ctx.stroke();
        }

        // East crosswalk
        for (let y = box.y1 + 15; y < box.y2 - 15; y += crosswalkSpacing) {
            ctx.beginPath();
            ctx.moveTo(road.cx + road.half + 8, y);
            ctx.lineTo(road.cx + road.half + 8 + crosswalkWidth, y);
            ctx.stroke();
        }

        ctx.restore();
    }

    /**
     * Calculate lane density percentage
     */
    laneDensity(arm) {
        const traffic = state.data.traffic || {};
        const lanes = traffic.lanes || {};
        const maxPerLane = Math.max(1, traffic.maxPerLane || 20);
        return clampNumber((lanes[arm] || 0) / maxPerLane * 100, 0, 100);
    }

    /**
     * Draw density label with signal status
     */
    drawDensityLabel(label, x, y, density, signal, priority = false) {
        const ctx = this.context;
        const copy = `${label} ${Math.round(density)}% ${signalStatusCopy(signal, priority)}`;
        ctx.save();
        ctx.font = "8px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const width = ctx.measureText(copy).width + 16;
        ctx.fillStyle = "rgba(3,12,20,.82)";
        ctx.fillRect(x - width / 2, y - 9, width, 18);
        ctx.strokeStyle = priority ? SIGNAL_COLORS.green : (SIGNAL_COLORS[signal] || densityColor(density, .62));
        ctx.strokeRect(x - width / 2, y - 9, width, 18);
        ctx.fillStyle = priority ? SIGNAL_COLORS.green : densityColor(density);
        ctx.fillText(copy, x, y);
        ctx.restore();
    }

    /**
     * Draw signal stop bar (glowing line at stop position)
     */
    drawSignalStopBar(arm, signal, priority = false) {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;
        const color = priority ? SIGNAL_COLORS.green : (SIGNAL_COLORS[signal] || SIGNAL_COLORS.red);

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineWidth = priority ? 5 : 3.4;
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = priority ? 16 : 9;
        ctx.beginPath();

        if (arm === "north") {
            // Stop bar above intersection on north approach
            ctx.moveTo(road.cx - road.half + 15, road.cy - road.half - 12);
            ctx.lineTo(road.cx + road.half - 15, road.cy - road.half - 12);
        } else if (arm === "south") {
            // Stop bar below intersection on south approach
            ctx.moveTo(road.cx - road.half + 15, road.cy + road.half + 12);
            ctx.lineTo(road.cx + road.half - 15, road.cy + road.half + 12);
        } else if (arm === "east") {
            // Stop bar right of intersection on east approach
            ctx.moveTo(road.cx + road.half + 12, road.cy - road.half + 15);
            ctx.lineTo(road.cx + road.half + 12, road.cy + road.half - 15);
        } else {
            // Stop bar left of intersection on west approach
            ctx.moveTo(road.cx - road.half - 12, road.cy - road.half + 15);
            ctx.lineTo(road.cx - road.half - 12, road.cy + road.half - 15);
        }

        ctx.stroke();
        ctx.restore();
    }

    /**
     * Draw movement badges (S/L/R indicators)
     */
    drawMovementBadges(arm, x, y) {
        const ctx = this.context;
        const traffic = state.data.traffic || {};
        const labels = [
            ["S", "straight"],
            ["L", "left"],
            ["R", "right"]
        ];

        ctx.save();
        ctx.font = "7px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        labels.forEach(([label, movement], index) => {
            const signal = movementSignal(traffic, arm, movement);
            const chipX = x + (index - 1) * 16;
            const color = SIGNAL_COLORS[signal] || SIGNAL_COLORS.red;

            ctx.fillStyle = "rgba(3,12,20,.86)";
            ctx.fillRect(chipX - 6, y - 6, 12, 12);
            ctx.strokeStyle = color;
            ctx.strokeRect(chipX - 6, y - 6, 12, 12);
            ctx.fillStyle = signal === "red" ? "rgba(130,150,158,.8)" : color;

            if (signal !== "red") {
                ctx.shadowColor = color;
                ctx.shadowBlur = 7;
            }
            ctx.fillText(label, chipX, y + 0.5);
            ctx.shadowBlur = 0;
        });

        ctx.restore();
    }

    /**
     * Draw traffic density overlay on road segments
     */
    drawTrafficDensity() {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;
        const traffic = state.data.traffic || {};
        const emergency = state.data.emergency || {};

        // Define road segments for each approach
        const segments = {
            north: {
                x: road.cx - road.half,
                y: 0,
                w: road.width,
                h: box.y1,
                labelX: road.cx,
                labelY: box.y1 - 35,
                badgeX: road.cx,
                badgeY: box.y1 - 55
            },
            east: {
                x: box.x2,
                y: road.cy - road.half,
                w: this.width - box.x2,
                h: road.width,
                labelX: box.x2 + 55,
                labelY: road.cy,
                badgeX: box.x2 + 55,
                badgeY: road.cy + 22
            },
            south: {
                x: road.cx - road.half,
                y: box.y2,
                w: road.width,
                h: this.height - box.y2,
                labelX: road.cx,
                labelY: box.y2 + 35,
                badgeX: road.cx,
                badgeY: box.y2 + 55
            },
            west: {
                x: 0,
                y: road.cy - road.half,
                w: box.x1,
                h: road.width,
                labelX: box.x1 - 55,
                labelY: road.cy,
                badgeX: box.x1 - 55,
                badgeY: road.cy - 22
            }
        };

        TRAFFIC_ARMS.forEach((arm) => {
            const segment = segments[arm];
            const density = this.laneDensity(arm);
            const signal = aggregateArmSignal(traffic, arm);
            const priority = isEmergencyPriority(emergency) && arm === emergencyRoute(emergency);
            const isClearing = signal === "green" || priority;
            const alpha = (isClearing ? 0.10 : 0.18) + density / 100 * (isClearing ? 0.28 : 0.44);

            ctx.save();
            ctx.fillStyle = densityColor(density, alpha);
            ctx.shadowColor = densityColor(density);
            ctx.shadowBlur = priority ? 18 : density >= 58 ? 14 : 7;
            ctx.fillRect(segment.x, segment.y, segment.w, segment.h);

            if (priority) {
                ctx.fillStyle = "rgba(65,243,164,.12)";
                ctx.fillRect(segment.x, segment.y, segment.w, segment.h);
            }
            ctx.restore();

            this.drawSignalStopBar(arm, signal, priority);
            this.drawDensityLabel(arm.slice(0, 1).toUpperCase(), segment.labelX, segment.labelY, density, signal, priority);
            this.drawMovementBadges(arm, segment.badgeX, segment.badgeY);
        });

        // Intersection box density overlay
        const overall = clampNumber(state.data.traffic?.density ?? 0, 0, 100);
        ctx.save();
        ctx.fillStyle = densityColor(overall, 0.12 + overall / 100 * 0.25);
        ctx.shadowColor = densityColor(overall);
        ctx.shadowBlur = overall >= 58 ? 18 : 8;
        ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
        ctx.restore();
    }

    /**
     * Draw the intersection/junction box
     */
    drawIntersection() {
        const ctx = this.context;
        const box = this.intersection;

        // Junction box fill
        ctx.fillStyle = "rgba(8,22,34,.68)";
        ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);

        // Junction box border
        ctx.strokeStyle = "rgba(56,217,255,.28)";
        ctx.lineWidth = 1;
        ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);

        // Center cross markings
        ctx.setLineDash([8, 10]);
        ctx.lineDashOffset = 0;
        ctx.strokeStyle = "rgba(255,255,255,.12)";
        ctx.beginPath();
        ctx.moveTo(box.cx, box.y1 + 8);
        ctx.lineTo(box.cx, box.y2 - 8);
        ctx.moveTo(box.x1 + 8, box.cy);
        ctx.lineTo(box.x2 - 8, box.cy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Corner brackets
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = "rgba(255,255,255,.26)";
        ctx.beginPath();
        ctx.moveTo(box.x1 + 10, box.y1);
        ctx.lineTo(box.x2 - 10, box.y1);
        ctx.moveTo(box.x1 + 10, box.y2);
        ctx.lineTo(box.x2 - 10, box.y2);
        ctx.moveTo(box.x1, box.y1 + 10);
        ctx.lineTo(box.x1, box.y2 - 10);
        ctx.moveTo(box.x2, box.y1 + 10);
        ctx.lineTo(box.x2, box.y2 - 10);
        ctx.stroke();

        // Junction label
        ctx.fillStyle = "rgba(56,217,255,.55)";
        ctx.font = "7px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("JUNCTION J1", box.cx, box.cy - 10);
        ctx.fillStyle = "rgba(105,131,151,.85)";
        ctx.fillText(`${formatSignalPhase(state.data.traffic.phase)} / ${Math.round(state.data.traffic.density || 0)}%`, box.cx, box.cy + 6);
    }

    /**
     * Draw emergency vehicle corridor
     */
    drawEmergencyCorridor() {
        const emergency = state.data.emergency;
        if (!emergency?.active) return;

        const ctx = this.context;
        const road = this.road;
        const priority = isEmergencyPriority(emergency);
        const color = priority ? "#41f3a4" : "#ffbf5a";

        // Route geometry follows the incoming approach arm toward the junction.
        const routeGeometry = {
            north: [road.cx, 0, road.cx, this.height],
            east: [this.width, road.cy, 0, road.cy],
            south: [road.cx, this.height, road.cx, 0],
            west: [0, road.cy, this.width, road.cy]
        };

        const route = routeGeometry[emergencyRoute(emergency)] || routeGeometry.north;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(route[0], route[1]);
        ctx.lineTo(route[2], route[3]);

        // Wide glow effect
        ctx.lineWidth = priority ? 10 : 8;
        ctx.strokeStyle = priority ? "rgba(65,243,164,.18)" : "rgba(255,191,90,.14)";
        ctx.shadowColor = color;
        ctx.shadowBlur = 20;
        ctx.stroke();

        // Animated dash
        ctx.setLineDash([16, 16]);
        ctx.lineDashOffset = priority ? -this.elapsed * 38 : 0;
        ctx.lineWidth = priority ? 2.5 : 2;
        ctx.strokeStyle = priority ? "rgba(65,243,164,.9)" : "rgba(255,191,90,.82)";
        ctx.stroke();
        ctx.restore();
    }

    /**
     * Draw city buildings in quadrants
     */
    drawBuildings() {
        const ctx = this.context;
        const night = state.data.isNight;

        this.buildings.forEach(([x, y, width, height, floors], buildingIndex) => {
            // Building shadow
            ctx.fillStyle = "rgba(9,29,42,.95)";
            ctx.fillRect(x + 5, y + 5, width, height);

            // Building body
            ctx.fillStyle = "#0a1c29";
            ctx.fillRect(x, y, width, height);

            // Building border
            ctx.strokeStyle = "rgba(71,174,204,.22)";
            ctx.strokeRect(x, y, width, height);

            // Inner fill
            ctx.fillStyle = "rgba(56,217,255,.05)";
            ctx.fillRect(x + 5, y + 5, width - 10, height - 10);

            // Window grid
            const columns = Math.max(2, Math.floor(width / 15));
            const rows = Math.max(2, Math.min(4, Math.floor(height / 14)));

            for (let row = 0; row < rows; row += 1) {
                for (let column = 0; column < columns; column += 1) {
                    const lit = (row + column + buildingIndex + floors) % 3 !== 0;
                    ctx.fillStyle = night && lit ? "rgba(255,191,90,.5)" : "rgba(72,166,195,.14)";
                    ctx.fillRect(
                        x + 7 + column * ((width - 14) / columns),
                        y + 7 + row * ((height - 14) / rows),
                        3, 3
                    );
                }
            }
        });
    }

    /**
     * Draw street lights
     */
    drawStreetLights() {
        const ctx = this.context;
        const lightsOn = state.data.lightingMode === "FORCED ON" ||
                        (state.data.lightingMode === "AUTO" && state.data.isNight);

        this.streetLights.forEach(({ x, y }) => {
            // Light pole
            ctx.beginPath();
            ctx.arc(x, y, lightsOn ? 3 : 1.8, 0, Math.PI * 2);
            ctx.fillStyle = lightsOn ? "#ffcf66" : "rgba(118,146,155,.28)";

            if (lightsOn) {
                ctx.shadowColor = "#ffbf5a";
                ctx.shadowBlur = 12;
            }
            ctx.fill();
            ctx.shadowBlur = 0;

            // Light glow effect when on
            if (lightsOn) {
                ctx.beginPath();
                const gradient = ctx.createRadialGradient(x, y, 0, x, y, 20);
                gradient.addColorStop(0, "rgba(255, 207, 102, 0.2)");
                gradient.addColorStop(1, "rgba(255, 207, 102, 0)");
                ctx.fillStyle = gradient;
                ctx.arc(x, y, 20, 0, Math.PI * 2);
                ctx.fill();
            }
        });
    }

    /**
     * Draw traffic signal posts with lamps
     */
    drawTrafficLights() {
        const ctx = this.context;

        this.signalPosts.forEach((post) => {
            const active = aggregateArmSignal(state.data.traffic, post.arm);
            const colors = ["red", "yellow", "green"];
            const lampRadius = 3;
            const spacing = 8;
            const housingW = 12;
            const housingH = spacing * 2 + 12;

            // Signal housing
            ctx.fillStyle = "rgba(3,12,20,.92)";
            ctx.fillRect(post.x - housingW / 2, post.y - housingH / 2, housingW, housingH);
            ctx.strokeStyle = "rgba(56,217,255,.35)";
            ctx.strokeRect(post.x - housingW / 2, post.y - housingH / 2, housingW, housingH);

            // Draw lamp circles
            colors.forEach((color, index) => {
                const yOffset = post.y - spacing + index * spacing;
                const lit = active === color;

                ctx.beginPath();
                ctx.arc(post.x, yOffset, lampRadius, 0, Math.PI * 2);
                ctx.fillStyle = lit ? SIGNAL_COLORS[color] : "rgba(35,52,62,.85)";

                if (lit) {
                    ctx.shadowColor = SIGNAL_COLORS[color];
                    ctx.shadowBlur = 12;
                }
                ctx.fill();
                ctx.shadowBlur = 0;
            });

            // Sensor fault warning indicator
            const isSensorFaultActive = state.data.incidents?.some(i => i.type === 'sensor' && !i.resolved);
            if (post.arm === "west" && isSensorFaultActive) {
                ctx.fillStyle = "#ff4161";
                ctx.font = "bold 8px Consolas, monospace";
                ctx.textAlign = "center";
                ctx.fillText("⚠️", post.x - 12, post.y + 3);
            }
        });
    }

    /**
     * Draw emergency ambulance vehicle
     */
    drawAmbulance() {
        const emergency = state.data.emergency;
        if (!emergency?.active) return;
        if (isEmergencyRecovery(emergency)) return;

        const ctx = this.context;
        const road = this.road;
        const priority = isEmergencyPriority(emergency);
        const route = emergencyRoute(emergency) || "north";

        // Hold at the approach until priority green, then move through the corridor.
        const progress = priority ? emergencyProgress(emergency) : 0;

        let x, y, width, height;
        width = 22;
        height = 10;

        // Position based on route direction
        if (route === "east") {
            x = 1010 - progress * 1040;
            y = road.cy - 5;
        } else if (route === "north") {
            x = road.cx - 5;
            y = -10 + progress * 660;
            width = 10;
            height = 22;
        } else if (route === "south") {
            x = road.cx - 5;
            y = 630 - progress * 660;
            width = 10;
            height = 22;
        } else {
            x = -10 + progress * 1040;
            y = road.cy - 5;
        }

        // Flashing effect
        const flash = Math.sin(this.elapsed * 15) > 0;

        ctx.save();
        ctx.shadowColor = flash ? "#ff4161" : "#468cff";
        ctx.shadowBlur = 25;

        // Vehicle body
        ctx.fillStyle = "#eafaff";
        ctx.fillRect(x, y, width, height);

        // Emergency lights
        ctx.fillStyle = "#ff4161";
        if (width > height) {
            // Horizontal vehicle (east/west)
            ctx.fillRect(x + width / 2 - 2, y + 1, 4, height - 2);
            ctx.fillRect(x + 3, y - 2, 5, 3);
            ctx.fillStyle = "#468cff";
            ctx.fillRect(x + width - 8, y - 2, 5, 3);
        } else {
            // Vertical vehicle (north/south)
            ctx.fillRect(x + 1, y + height / 2 - 2, width - 2, 4);
            ctx.fillRect(x - 2, y + 3, 3, 5);
            ctx.fillStyle = "#468cff";
            ctx.fillRect(x - 2, y + height - 8, 3, 5);
        }

        ctx.restore();
    }

    /**
     * Draw road direction labels (N, S, E, W)
     */
    drawRoadLabels() {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;

        ctx.save();
        ctx.font = "bold 11px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(100, 150, 170, 0.6)";

        // Direction labels at road entrances
        // North
        ctx.fillText("N", road.cx, 25);
        // South
        ctx.fillText("S", road.cx, this.height - 15);
        // East
        ctx.fillText("E", this.width - 20, road.cy);
        // West
        ctx.fillText("W", 25, road.cy);

        ctx.restore();
    }

    /**
     * Draw zone labels and health indicators
     */
    drawZoneLabels() {
        const ctx = this.context;

        Object.entries(this.zones).forEach(([name, zone]) => {
            const meta = zoneMeta[name];
            const health = state.data.sectors[name] ?? 100;
            const color = healthColor(health);

            // Label background
            ctx.fillStyle = "rgba(3,12,20,.86)";
            ctx.fillRect(zone.x + 8, zone.y + zone.h - 26, 111, 18);
            ctx.strokeStyle = `${color}4d`;
            ctx.strokeRect(zone.x + 8, zone.y + zone.h - 26, 111, 18);

            // Zone code and name
            ctx.fillStyle = color;
            ctx.font = "7px Consolas, monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(`${meta.code} / ${meta.title}`, zone.x + 14, zone.y + zone.h - 17);

            // Health value
            ctx.textAlign = "right";
            ctx.fillStyle = "#9ec2cd";
            ctx.fillText(`${Math.round(health)}`, zone.x + 112, zone.y + zone.h - 17);
        });
    }
}

// Socket.IO connection
const socket = typeof io === "function" ? io() : null;

function setConnection(online) {
    const dot = $("connectionDot");
    dot.className = `connection-dot ${online ? "online" : "offline"}`;
    $("connectionText").textContent = online ? "ENCRYPTED / LIVE" : "LINK OFFLINE";
}

if (socket) {
    socket.on("connect", () => setConnection(true));
    socket.on("disconnect", () => setConnection(false));
    socket.on("cityData", updateDashboard);
} else {
    setConnection(false);
}

// Event listeners
document.querySelectorAll(".sector-row").forEach((row) => {
    row.addEventListener("click", () => selectSector(row.dataset.sector));
});

document.querySelectorAll("[data-incident]").forEach((button) => {
    button.addEventListener("click", () => {
        if (!socket?.connected) return;
        button.disabled = true;
        socket.emit("triggerIncident", button.dataset.incident);
        setTimeout(() => { button.disabled = false; }, 700);
    });
});

$("restoreButton").addEventListener("click", () => socket?.emit("recoverSystems"));
$("lightingButton").addEventListener("click", () => socket?.emit("toggleLighting"));

function setSignalConsole(open) {
    $("signalConsole").classList.toggle("open", open);
    $("signalConsoleButton").classList.toggle("active", open);
    $("signalConsoleButton").setAttribute("aria-expanded", String(open));
}

$("signalConsoleButton").setAttribute("aria-expanded", "false");
$("signalConsoleButton").addEventListener("click", () => setSignalConsole(!$("signalConsole").classList.contains("open")));
$("signalConsoleClose").addEventListener("click", () => setSignalConsole(false));

document.querySelectorAll("[data-signal-mode]").forEach((button) => {
    button.addEventListener("click", () => {
        if (!socket?.connected) return;
        socket.emit("setSignalMode", {
            mode: button.dataset.signalMode,
            manualHold: button.dataset.manualHold === "true"
        });
    });
});

$("ambulanceButton").addEventListener("click", () => {
    if (!socket?.connected) return;
    socket.emit("dispatchEmergency", "ambulance");
    setSignalConsole(false);
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setSignalConsole(false);
});

// Update system time
setInterval(() => {
    $("systemTime").textContent = new Date().toLocaleTimeString([], { hour12: false });
}, 250);

// Initialize
selectSector("environment");
drawThreatRadar(state.data.risks);
new CityRenderer($("cityCanvas"));

// Check for deep link to open signal console
if (new URLSearchParams(window.location.search).get("signals") === "open") {
    document.documentElement.classList.add("signal-console-deep-link");
    setSignalConsole(true);
}

// Initial fetch
fetch("/api/status")
    .then((response) => response.ok ? response.json() : Promise.reject(new Error("Status unavailable")))
    .then(updateDashboard)
    .catch(() => setConnection(false));
