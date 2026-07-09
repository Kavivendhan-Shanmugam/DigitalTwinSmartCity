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
        min_green: "MIN-GREEN HOLD",
        clear: "ALL-RED CLEARANCE",
        priority: "PRIORITY GREEN",
        recovery: "RECOVERY ALL-RED"
    };
    return labels[stage] || "EMERGENCY";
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
        $("emergencyTitle").textContent = `${emergencyStage} / ${String(emergency.type).toUpperCase()} / ${String(emergency.route).toUpperCase()} CORRIDOR`;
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

class CityRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.context = canvas.getContext("2d");
        this.width = 1000;
        this.height = 620;
        this.elapsed = 0;
        this.lastFrame = performance.now();
        this.road = { cx: 500, cy: 318, width: 112, half: 56, laneOffset: 26 };
        this.intersection = { x1: 428, y1: 246, x2: 572, y2: 390, cx: 500, cy: 318 };
        this.zones = {
            environment: { x: 42, y: 42, w: 280, h: 155, cx: 182, cy: 120 },
            power: { x: 678, y: 42, w: 280, h: 155, cx: 818, cy: 120 },
            network: { x: 678, y: 423, w: 280, h: 155, cx: 818, cy: 500 },
            security: { x: 42, y: 423, w: 280, h: 155, cx: 182, cy: 500 }
        };
        this.signalPosts = [
            { x: 447, y: 239, arm: "north" },
            { x: 584, y: 270, arm: "east" },
            { x: 553, y: 397, arm: "south" },
            { x: 416, y: 366, arm: "west" }
        ];
        this.buildings = [
            [87, 91, 46, 38, 7], [151, 83, 69, 51, 9], [237, 103, 42, 67, 6],
            [727, 88, 49, 69, 8], [797, 78, 53, 48, 10], [869, 104, 39, 61, 7],
            [89, 454, 52, 57, 8], [164, 445, 73, 43, 9], [253, 467, 35, 55, 6],
            [735, 451, 43, 50, 8], [802, 443, 58, 66, 10], [882, 464, 35, 44, 6]
        ];
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(canvas.parentElement);
        this.canvas.addEventListener("click", (event) => this.handleClick(event));
        this.resize();
        this.draw();
        requestAnimationFrame((time) => this.frame(time));
    }

    resize() {
        const bounds = this.canvas.parentElement.getBoundingClientRect();
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.max(1, Math.round(bounds.width * ratio));
        this.canvas.height = Math.max(1, Math.round(bounds.height * ratio));
        this.canvas.style.width = `${bounds.width}px`;
        this.canvas.style.height = `${bounds.height}px`;
    }

    handleClick(event) {
        const bounds = this.canvas.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * this.width;
        const y = (event.clientY - bounds.top) / bounds.height * this.height;
        const match = Object.entries(this.zones).find(([, zone]) => x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h);
        if (match) selectSector(match[0]);
    }

    frame(time) {
        const delta = Math.min(50, time - this.lastFrame) / 1000;
        this.lastFrame = time;
        this.elapsed += delta;
        this.draw();
        requestAnimationFrame((nextTime) => this.frame(nextTime));
    }

    setupLogicalCanvas() {
        const ratioX = this.canvas.width / this.width;
        const ratioY = this.canvas.height / this.height;
        this.context.setTransform(ratioX, 0, 0, ratioY, 0, 0);
        this.context.clearRect(0, 0, this.width, this.height);
    }

    draw() {
        this.setupLogicalCanvas();
        this.drawGrid();
        this.drawZones();
        this.drawLinks();
        this.drawRoads();
        this.drawTrafficDensity();
        this.drawIntersection();
        this.drawEmergencyCorridor();
        this.drawBuildings();
        this.drawStreetLights();
        this.drawTrafficLights();
        this.drawAmbulance();
        this.drawZoneLabels();
    }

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

            if (health < 74) {
                const pulse = 14 + (Math.sin(this.elapsed * 3) + 1) * 9;
                ctx.beginPath();
                ctx.arc(zone.cx, zone.cy, pulse, 0, Math.PI * 2);
                ctx.strokeStyle = `${color}${health < 48 ? "bb" : "77"}`;
                ctx.stroke();
            }
        });
    }

    drawRoads() {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;

        ctx.fillStyle = "#07121c";
        ctx.fillRect(0, road.cy - road.half, this.width, road.width);
        ctx.fillRect(road.cx - road.half, 0, road.width, this.height);

        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(56,217,255,.15)";
        ctx.strokeRect(0, road.cy - road.half, this.width, road.width);
        ctx.strokeRect(road.cx - road.half, 0, road.width, this.height);

        ctx.save();
        ctx.setLineDash([18, 16]);
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = "rgba(185,213,221,.24)";
        ctx.beginPath();
        ctx.moveTo(0, road.cy);
        ctx.lineTo(box.x1 - 4, road.cy);
        ctx.moveTo(box.x2 + 4, road.cy);
        ctx.lineTo(this.width, road.cy);
        ctx.moveTo(road.cx, 0);
        ctx.lineTo(road.cx, box.y1 - 4);
        ctx.moveTo(road.cx, box.y2 + 4);
        ctx.lineTo(road.cx, this.height);
        ctx.stroke();
        ctx.restore();
    }

    laneDensity(arm) {
        const traffic = state.data.traffic || {};
        const lanes = traffic.lanes || {};
        const maxPerLane = Math.max(1, traffic.maxPerLane || 20);
        return clampNumber((lanes[arm] || 0) / maxPerLane * 100, 0, 100);
    }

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
            ctx.moveTo(road.cx - road.half + 13, box.y1 - 5);
            ctx.lineTo(road.cx + road.half - 13, box.y1 - 5);
        } else if (arm === "south") {
            ctx.moveTo(road.cx - road.half + 13, box.y2 + 5);
            ctx.lineTo(road.cx + road.half - 13, box.y2 + 5);
        } else if (arm === "east") {
            ctx.moveTo(box.x2 + 5, road.cy - road.half + 13);
            ctx.lineTo(box.x2 + 5, road.cy + road.half - 13);
        } else {
            ctx.moveTo(box.x1 - 5, road.cy - road.half + 13);
            ctx.lineTo(box.x1 - 5, road.cy + road.half - 13);
        }
        ctx.stroke();
        ctx.restore();
    }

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

    drawTrafficDensity() {
        const ctx = this.context;
        const road = this.road;
        const box = this.intersection;
        const traffic = state.data.traffic || {};
        const emergency = state.data.emergency || {};
        const segments = {
            north: { x: road.cx - road.half, y: 0, w: road.width, h: box.y1, labelX: road.cx, labelY: box.y1 - 31, badgeX: road.cx, badgeY: box.y1 - 54 },
            east: { x: box.x2, y: road.cy - road.half, w: this.width - box.x2, h: road.width, labelX: box.x2 + 58, labelY: road.cy, badgeX: box.x2 + 58, badgeY: road.cy + 22 },
            south: { x: road.cx - road.half, y: box.y2, w: road.width, h: this.height - box.y2, labelX: road.cx, labelY: box.y2 + 31, badgeX: road.cx, badgeY: box.y2 + 54 },
            west: { x: 0, y: road.cy - road.half, w: box.x1, h: road.width, labelX: box.x1 - 58, labelY: road.cy, badgeX: box.x1 - 58, badgeY: road.cy - 22 }
        };

        TRAFFIC_ARMS.forEach((arm) => {
            const segment = segments[arm];
            const density = this.laneDensity(arm);
            const signal = aggregateArmSignal(traffic, arm);
            const priority = emergency.active && traffic.phase === "EMERGENCY_PRIORITY" && arm === emergency.route;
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

        const overall = clampNumber(state.data.traffic?.density ?? 0, 0, 100);
        ctx.save();
        ctx.fillStyle = densityColor(overall, 0.12 + overall / 100 * 0.25);
        ctx.shadowColor = densityColor(overall);
        ctx.shadowBlur = overall >= 58 ? 18 : 8;
        ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
        ctx.restore();
    }

    drawIntersection() {
        const ctx = this.context;
        const box = this.intersection;
        ctx.fillStyle = "rgba(8,22,34,.68)";
        ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
        ctx.strokeStyle = "rgba(56,217,255,.28)";
        ctx.lineWidth = 1;
        ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);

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

        ctx.fillStyle = "rgba(56,217,255,.55)";
        ctx.font = "7px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("DENSITY-CODED 4-WAY", box.cx, box.cy - 8);
        ctx.fillStyle = "rgba(105,131,151,.85)";
        ctx.fillText(`${formatSignalPhase(state.data.traffic.phase)} / ${Math.round(state.data.traffic.density || 0)}% LOAD`, box.cx, box.cy + 8);
    }

    drawTrafficLights() {
        const ctx = this.context;
        this.signalPosts.forEach((post) => {
            const active = aggregateArmSignal(state.data.traffic, post.arm);
            const colors = ["red", "yellow", "green"];
            const lampRadius = 2.4;
            const spacing = 6.5;
            const housingW = 10;
            const housingH = spacing * 2 + 8;

            ctx.fillStyle = "rgba(3,12,20,.92)";
            ctx.fillRect(post.x - housingW / 2, post.y - housingH / 2, housingW, housingH);
            ctx.strokeStyle = "rgba(56,217,255,.35)";
            ctx.strokeRect(post.x - housingW / 2, post.y - housingH / 2, housingW, housingH);

            colors.forEach((color, index) => {
                const y = post.y - spacing + index * spacing;
                const lit = active === color;
                ctx.beginPath();
                ctx.arc(post.x, y, lampRadius, 0, Math.PI * 2);
                ctx.fillStyle = lit ? SIGNAL_COLORS[color] : "rgba(35,52,62,.85)";
                if (lit) {
                    ctx.shadowColor = SIGNAL_COLORS[color];
                    ctx.shadowBlur = 10;
                }
                ctx.fill();
                ctx.shadowBlur = 0;
            });
        });
    }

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

    drawBuildings() {
        const ctx = this.context;
        const night = state.data.isNight;
        this.buildings.forEach(([x, y, width, height, floors], buildingIndex) => {
            ctx.fillStyle = "rgba(9,29,42,.95)";
            ctx.fillRect(x + 5, y + 5, width, height);
            ctx.fillStyle = "#0a1c29";
            ctx.fillRect(x, y, width, height);
            ctx.strokeStyle = "rgba(71,174,204,.22)";
            ctx.strokeRect(x, y, width, height);
            ctx.fillStyle = "rgba(56,217,255,.05)";
            ctx.fillRect(x + 5, y + 5, width - 10, height - 10);

            const columns = Math.max(2, Math.floor(width / 15));
            const rows = Math.max(2, Math.min(4, Math.floor(height / 14)));
            for (let row = 0; row < rows; row += 1) {
                for (let column = 0; column < columns; column += 1) {
                    const lit = (row + column + buildingIndex + floors) % 3 !== 0;
                    ctx.fillStyle = night && lit ? "rgba(255,191,90,.5)" : "rgba(72,166,195,.14)";
                    ctx.fillRect(x + 7 + column * ((width - 14) / columns), y + 7 + row * ((height - 14) / rows), 3, 3);
                }
            }
        });
    }

    drawStreetLights() {
        const ctx = this.context;
        const lightsOn = state.data.lightingMode === "FORCED ON" || (state.data.lightingMode === "AUTO" && state.data.isNight);
        const road = this.road;
        const positions = [];
        for (let x = 30; x < 980; x += 55) positions.push([x, road.cy - road.half - 22], [x, road.cy + road.half + 22]);
        for (let y = 28; y < 600; y += 55) positions.push([road.cx - road.half - 22, y], [road.cx + road.half + 22, y]);
        positions.forEach(([x, y]) => {
            ctx.beginPath();
            ctx.arc(x, y, lightsOn ? 2.7 : 1.6, 0, Math.PI * 2);
            ctx.fillStyle = lightsOn ? "#ffcf66" : "rgba(118,146,155,.28)";
            if (lightsOn) {
                ctx.shadowColor = "#ffbf5a";
                ctx.shadowBlur = 9;
            }
            ctx.fill();
            ctx.shadowBlur = 0;
        });
    }

    drawEmergencyCorridor() {
        const emergency = state.data.emergency;
        if (!emergency?.active) return;
        const ctx = this.context;
        const road = this.road;
        const priority = state.data.traffic?.phase === "EMERGENCY_PRIORITY" || emergency.stage === "priority";
        const color = priority ? "#41f3a4" : "#ffbf5a";
        const routeGeometry = {
            east: [0, road.cy - road.laneOffset, this.width, road.cy - road.laneOffset],
            west: [this.width, road.cy + road.laneOffset, 0, road.cy + road.laneOffset],
            north: [road.cx - road.laneOffset, this.height, road.cx - road.laneOffset, 0],
            south: [road.cx + road.laneOffset, 0, road.cx + road.laneOffset, this.height]
        };
        const route = routeGeometry[emergency.route] || routeGeometry.east;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(route[0], route[1]);
        ctx.lineTo(route[2], route[3]);
        ctx.lineWidth = 7;
        ctx.strokeStyle = priority ? "rgba(65,243,164,.18)" : "rgba(255,191,90,.14)";
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.setLineDash([16, 16]);
        ctx.lineDashOffset = priority ? -this.elapsed * 38 : 0;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = priority ? "rgba(65,243,164,.9)" : "rgba(255,191,90,.82)";
        ctx.stroke();
        ctx.restore();
    }

    drawAmbulance() {
        const emergency = state.data.emergency;
        if (!emergency?.active) return;
        if (emergency.stage === "recovery") return;
        const ctx = this.context;
        const road = this.road;
        const priority = state.data.traffic?.phase === "EMERGENCY_PRIORITY" || emergency.stage === "priority";
        const liveProgress = priority && emergency.priorityStartedAt && emergency.durationSeconds
            ? (Date.now() - emergency.priorityStartedAt) / (emergency.durationSeconds * 1000)
            : emergency.progress || 0;
        const progress = priority ? Math.max(0, Math.min(1, liveProgress)) : 0;
        let x;
        let y;
        let width = 20;
        let height = 9;
        if (emergency.route === "west") {
            x = 1010 - progress * 1040;
            y = road.cy + road.laneOffset - 5;
        } else if (emergency.route === "north") {
            x = road.cx - road.laneOffset - 5;
            y = 630 - progress * 660;
            width = 9;
            height = 20;
        } else if (emergency.route === "south") {
            x = road.cx + road.laneOffset - 5;
            y = -10 + progress * 660;
            width = 9;
            height = 20;
        } else {
            x = -10 + progress * 1040;
            y = road.cy - road.laneOffset - 5;
        }

        const flash = Math.sin(this.elapsed * 15) > 0;
        ctx.save();
        ctx.shadowColor = flash ? "#ff4161" : "#468cff";
        ctx.shadowBlur = 20;
        ctx.fillStyle = "#eafaff";
        ctx.fillRect(x, y, width, height);
        ctx.fillStyle = "#ff4161";
        if (width > height) {
            ctx.fillRect(x + width / 2 - 2, y + 1, 4, height - 2);
            ctx.fillRect(x + 3, y - 2, 5, 3);
            ctx.fillStyle = "#468cff";
            ctx.fillRect(x + width - 8, y - 2, 5, 3);
        } else {
            ctx.fillRect(x + 1, y + height / 2 - 2, width - 2, 4);
            ctx.fillRect(x - 2, y + 3, 3, 5);
            ctx.fillStyle = "#468cff";
            ctx.fillRect(x - 2, y + height - 8, 3, 5);
        }
        ctx.restore();
    }

    drawZoneLabels() {
        const ctx = this.context;
        Object.entries(this.zones).forEach(([name, zone]) => {
            const meta = zoneMeta[name];
            const health = state.data.sectors[name] ?? 100;
            const color = healthColor(health);
            ctx.fillStyle = "rgba(3,12,20,.86)";
            ctx.fillRect(zone.x + 8, zone.y + zone.h - 26, 111, 18);
            ctx.strokeStyle = `${color}4d`;
            ctx.strokeRect(zone.x + 8, zone.y + zone.h - 26, 111, 18);
            ctx.fillStyle = color;
            ctx.font = "7px Consolas, monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(`${meta.code} / ${meta.title}`, zone.x + 14, zone.y + zone.h - 17);
            ctx.textAlign = "right";
            ctx.fillStyle = "#9ec2cd";
            ctx.fillText(`${Math.round(health)}`, zone.x + 112, zone.y + zone.h - 17);
        });
    }
}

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

setInterval(() => {
    $("systemTime").textContent = new Date().toLocaleTimeString([], { hour12: false });
}, 250);

selectSector("environment");
drawThreatRadar(state.data.risks);
new CityRenderer($("cityCanvas"));

if (new URLSearchParams(window.location.search).get("signals") === "open") {
    document.documentElement.classList.add("signal-console-deep-link");
    setSignalConsole(true);
}

fetch("/api/status")
    .then((response) => response.ok ? response.json() : Promise.reject(new Error("Status unavailable")))
    .then(updateDashboard)
    .catch(() => setConnection(false));
