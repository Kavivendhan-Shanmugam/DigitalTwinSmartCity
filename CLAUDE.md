# Sentinel-X: AI-Powered Digital Twin Smart City

## Project Vision

This is **not** a traffic simulation or a college demo. It is an **AI operating system for an entire city** — a research-grade smart city digital twin platform.

### The Three-Layer Architecture

| Layer | Current State | Future State |
|-------|--------------|--------------|
| **Virtual City** | Canvas 2D (Sentinel-X) | Unreal Engine 5 |
| **AI Brain** | Rule-based engine | ML/RL + LLM-assisted |
| **IoT Layer** | Simulated telemetry | ESP32, cameras, sensors |

### Long-Term Goals

1. **Unreal Engine 5 Digital Twin** — High-fidelity 3D city simulation
2. **AI Decision Engine** — Predict congestion, optimize signals, manage emergencies
3. **IoT Integration** — ESP32, cameras, sensors via MQTT
4. **Digital Twin Sync** — Virtual ↔ Physical bidirectional sync
5. **Scalable Platform** — Add buildings, junctions, sensors without redesign

---

## Current Implementation Status

### What's Working (v1.0)

```
C:\SmartCityTwin\
├── backend/server.js      # Express + Socket.IO server (843 lines)
├── frontend/
│   ├── index.html         # Cyberpunk HUD interface
│   ├── app.js             # Canvas renderer + dashboard logic
│   └── style.css          # Dark theme styling
├── package.json           # Root npm scripts
└── start.ps1             # Windows startup script
```

### Key Features (Current)

- [x] Real-time telemetry dashboard (temperature, humidity, air quality, power, network)
- [x] 2D digital twin visualization with Canvas
- [x] Traffic signal system (4-phase sequential)
- [x] Traffic density visualization
- [x] Emergency vehicle dispatch with priority routing
- [x] Rule-based anomaly detection
- [x] Incident injection system
- [x] Autonomous recovery
- [x] Day/night lighting simulation
- [x] Socket.IO real-time updates
- [x] ESP32 telemetry endpoint (`POST /api/telemetry`)
- [x] Responsive desktop/mobile UI

### What's Missing (Priority Order)

1. **Database** — No persistence layer (add SQLite/PostgreSQL)
2. **Modular Architecture** — Server is one monolithic file
3. **Multi-Junction Support** — Currently only one junction (J1)
4. **AI/ML Layer** — Pure rule-based, no prediction
5. **MQTT Integration** — No pub/sub for IoT
6. **Vehicle Simulation** — No actual vehicle objects, just density
7. **City Layout** — Only one intersection, no zones
8. **Unreal Engine** — Future replacement for Canvas

---

## Project Roadmap

### Phase 1: Foundation (Current → 2 weeks)
- [ ] **Modular Server Architecture** — Split into modules
- [ ] **SQLite Database** — Store telemetry, incidents, junctions
- [ ] **Configuration System** — `config.yaml` for all settings
- [ ] **Logging Framework** — Structured logging with rotation
- [ ] **Unit Tests** — Basic test coverage

### Phase 2: Multi-Junction City (2-4 weeks)
- [ ] **Multi-Junction Support** — Scale from 1 to N junctions
- [ ] **Green Wave Coordination** — Sync adjacent signals
- [ ] **Route Network** — Define roads between junctions
- [ ] **Vehicle Simulation** — Actual vehicle objects with paths
- [ ] **City Zones** — Residential, commercial, industrial areas
- [ ] **Canvas Upgrade** — Larger map with multiple intersections

### Phase 3: AI Brain (4-8 weeks)
- [ ] **AI Prediction Engine** — Predict congestion 10 min ahead
- [ ] **Adaptive Signal Control** — Learn from traffic patterns
- [ ] **Accident Detection** — Rule-based + ML hooks
- [ ] **Route Optimization** — Dijkstra/A* for emergency routing
- [ ] **Anomaly Scoring** — ML model for threat detection
- [ ] **Learning System** — Track decisions and outcomes

### Phase 4: IoT Integration (8-12 weeks)
- [ ] **MQTT Broker** — mosquitto integration
- [ ] **ESP32 Firmware** — Sensor nodes, gateway
- [ ] **Device Registry** — Track all IoT devices
- [ ] **Digital Twin Sync** — Physical ↔ Virtual synchronization
- [ ] **Command Dispatch** — Send commands to hardware
- [ ] **Watchdog System** — Monitor device health

### Phase 5: Advanced Features (12+ weeks)
- [ ] **Smart Cameras** — YOLO integration, number plate OCR
- [ ] **Parking System** — Occupancy tracking, predictions
- [ ] **Weather Integration** — Real weather data + simulation
- [ ] **Energy Management** — Power consumption monitoring
- [ ] **Voice Assistant** — City management commands
- [ ] **Unreal Engine 5** — Replace Canvas with UE5

### Phase 6: Scale & Production
- [ ] **PostgreSQL** — Production database
- [ ] **Redis** — Caching and pub/sub
- [ ] **Docker** — Containerization
- [ ] **CI/CD** — Automated testing/deployment
- [ ] **API Documentation** — OpenAPI/Swagger
- [ ] **Mobile App** — React Native dashboard

---

## Architecture Principles

### Modularity

Every system should be independent and replaceable:

```
backend/
├── server.js              # Entry point, HTTP/Socket setup
├── config/
│   └── default.yaml       # Configuration
├── lib/
│   ├── database.js        # SQLite/PostgreSQL interface
│   ├── logger.js          # Structured logging
│   └── validation.js      # Input validation schemas
├── modules/
│   ├── telemetry/          # Sensor data processing
│   │   ├── index.js
│   │   ├── simulator.js    # Traffic/env simulation
│   │   └── hardware.js     # ESP32 integration
│   ├── traffic/            # Traffic signal management
│   │   ├── index.js
│   │   ├── signal.js       # Signal state machine
│   │   ├── junction.js     # Junction logic
│   │   └── network.js      # Multi-junction coordination
│   ├── ai/                 # AI decision engine
│   │   ├── index.js
│   │   ├── predictor.js    # ML predictions (future)
│   │   ├── optimizer.js    # Signal optimization
│   │   └── anomaly.js      # Anomaly detection
│   ├── emergency/          # Emergency response
│   │   ├── index.js
│   │   ├── dispatcher.js   # Emergency dispatch
│   │   └── router.js       # Route calculation
│   ├── iot/                # IoT device management
│   │   ├── index.js
│   │   ├── mqtt.js         # MQTT client
│   │   ├── devices.js      # Device registry
│   │   └── sync.js         # Digital twin sync
│   └── incidents/          # Incident management
│       ├── index.js
│       └── log.js          # Incident logging
├── routes/
│   ├── api.js              # REST API routes
│   └── socket.js           # Socket.IO events
└── tests/
    ├── traffic.test.js
    ├── emergency.test.js
    └── ai.test.js
```

### Separation of Concerns

| Module | Responsibility | Public API |
|--------|---------------|------------|
| `telemetry` | Collect, validate, store sensor data | `getTelemetry()`, `submitReading()` |
| `traffic` | Manage signals, phases, timing | `getJunctionState()`, `setMode()` |
| `ai` | Predict, optimize, detect anomalies | `predict()`, `optimize()`, `detect()` |
| `emergency` | Dispatch, route, coordinate | `dispatch()`, `getRoute()`, `clear()` |
| `iot` | Device registry, commands, sync | `registerDevice()`, `sendCommand()` |
| `incidents` | Log, classify, notify | `logIncident()`, `getIncidents()` |

### Configuration-Driven

All settings in `config.yaml`:

```yaml
server:
  host: "0.0.0.0"
  port: 3000
  cors: true

simulation:
  tickRate: 1000          # ms
  dayNightCycle: true
  randomEvents: true

traffic:
  defaultPhaseDuration: 24
  yellowDuration: 3
  allRedDuration: 3
  maxVehiclesPerLane: 20

emergency:
  minGreenDelay: 8
  priorityDuration: 24
  clearanceDuration: 3

database:
  type: "sqlite"          # or "postgresql"
  path: "./data/sentinel.db"

mqtt:
  enabled: false
  broker: "mqtt://localhost:1883"
  username: ""
  password: ""

iot:
  hardwareModeTimeout: 10000  # ms before reverting to simulation
```

### IoT Integration Pattern

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   ESP32     │────▶│    MQTT     │────▶│   Backend   │
│   Sensors   │     │   Broker    │     │   Server    │
└─────────────┘     └─────────────┘     └─────────────┘
                                               │
                    ┌──────────────────────────┼──────────────────────────┐
                    │                          ▼                          │
                    │  ┌─────────────┐  ┌─────────────┐  ┌────────────┐  │
                    │  │  Telemetry  │  │    AI       │  │   Socket   │  │
                    │  │   Module    │  │   Engine    │  │    IO      │  │
                    │  └─────────────┘  └─────────────┘  └────────────┘  │
                    │                                                  │
                    │  ┌─────────────┐  ┌─────────────┐  ┌────────────┐  │
                    │  │  Database   │  │   Traffic   │  │ Dashboard  │  │
                    │  └─────────────┘  │   Control   │  └────────────┘  │
                    │                   └─────────────┘                   │
                    └──────────────────────────────────────────────────────┘
```

---

## Database Schema (Phase 1)

```sql
-- Junctions
CREATE TABLE junctions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    type TEXT DEFAULT 'four_way',
    status TEXT DEFAULT 'online',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Traffic Signals
CREATE TABLE signals (
    id TEXT PRIMARY KEY,
    junction_id TEXT REFERENCES junctions(id),
    arm TEXT NOT NULL,  -- north, east, south, west
    current_state TEXT DEFAULT 'red',
    vehicle_count INTEGER DEFAULT 0,
    wait_time REAL DEFAULT 0,
    mode TEXT DEFAULT 'fixed_time',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Telemetry Readings
CREATE TABLE telemetry (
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
    source TEXT DEFAULT 'simulation'  -- simulation, esp32, mqtt
);

-- Incidents
CREATE TABLE incidents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,  -- gas, power, traffic, network, accident, emergency
    severity TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT,
    sector TEXT,
    resolved BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME
);

-- Vehicles (Phase 2)
CREATE TABLE vehicles (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    speed REAL DEFAULT 0,
    destination TEXT,
    route_id TEXT,
    status TEXT DEFAULT 'active',
    last_update DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Events Log
CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    source TEXT NOT NULL,
    data TEXT,  -- JSON
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## API Specification (Extended)

### Core Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/status` | Full system status |
| `GET` | `/api/junctions` | List all junctions |
| `GET` | `/api/junctions/:id` | Single junction state |
| `POST` | `/api/junctions/:id/mode` | Change signal mode |
| `GET` | `/api/telemetry` | Historical telemetry |
| `POST` | `/api/telemetry` | Submit sensor reading |
| `GET` | `/api/incidents` | List incidents |
| `POST` | `/api/incidents` | Report incident |
| `POST` | `/api/emergency/:type` | Dispatch emergency |
| `POST` | `/api/recover` | System recovery |
| `GET` | `/api/vehicles` | List vehicles (Phase 2) |
| `POST` | `/api/devices` | Register IoT device |
| `GET` | `/api/devices` | List devices |

### Request/Response Examples

#### GET /api/junctions
```json
{
  "junctions": [
    {
      "id": "J1",
      "name": "Main Street & 1st Avenue",
      "x": 500,
      "y": 318,
      "signals": {
        "north": { "state": "green", "vehicles": 7 },
        "east": { "state": "red", "vehicles": 12 },
        "south": { "state": "red", "vehicles": 5 },
        "west": { "state": "red", "vehicles": 8 }
      },
      "phase": "PHASE_1",
      "phaseTimer": 18,
      "density": 0.42
    }
  ]
}
```

#### POST /api/telemetry
```json
{
  "nodeId": "environment_01",
  "telemetry": {
    "temperature": 31.4,
    "humidity": 63.2,
    "airQuality": 82,
    "light": 540
  }
}
```

#### POST /api/emergency/ambulance
```json
{
  "location": { "x": 450, "y": 280 },
  "destination": "hospital_01",
  "priority": "high"
}
```

---

## AI Decision Engine (Future)

### Input Variables

| Category | Variables |
|----------|-----------|
| Traffic | density, vehicleCount, avgSpeed, waitTime, queueLength |
| Environment | temperature, humidity, airQuality, light |
| Power | gridLoad, voltage, watts, batteryLevel |
| Network | latency, packetLoss, rssi, connectedNodes |
| Events | incidentCount, emergencyActive, roadBlocks |
| External | weather, timeOfDay, dayOfWeek |

### Output Actions

| Action | Trigger |
|--------|---------|
| Extend green | High density on main road |
| Preempt signal | Emergency vehicle approaching |
| Redistribution | Congestion detected |
| Alert | Anomaly threshold exceeded |
| Route change | Accident or road block |

### Prediction Targets (Phase 3)

1. **Congestion Prediction** — Traffic density in 5/10/15 min
2. **Arrival Time** — Emergency vehicle ETA
3. **Occupancy** — Parking availability
4. **Consumption** — Power demand forecast
5. **Anomaly** — Equipment failure probability

---

## Hardware Integration Plan

### Phase 4: ESP32 Deployment

```
┌─────────────────────────────────────────────────────────────────┐
│                        CITY NETWORK                              │
├──────────────┬──────────────┬──────────────┬────────────────────┤
│  ENV NODE    │  POWER NODE  │  CAM NODE   │   ACTUATOR NODE   │
│  ESP32       │  ESP32       │  ESP32-CAM   │   ESP32           │
│  DHT22       │  INA219      │  Camera      │   Relay Module    │
│  MQ-135      │  ACS712      │  YOLO        │   Traffic Light   │
│  LDR         │  Solar       │  OCR         │   Street Light    │
└──────┬───────┴──────┬───────┴──────┬───────┴────────┬───────────┘
       │              │              │                │
       └──────────────┴──────┬───────┴────────────────┘
                            │
                     ┌──────▼──────┐
                     │   GATEWAY   │
                     │   ESP32     │
                     │   SX1278    │
                     │   ──────    │
                     │   WiFi      │
                     │   MQTT      │
                     └──────┬──────┘
                            │
                     ┌──────▼──────┐
                     │   MQTT      │
                     │   BROKER    │
                     │  (mosquitto)│
                     └──────┬──────┘
                            │
                     ┌──────▼──────┐
                     │   BACKEND   │
                     │   SERVER    │
                     │   Node.js   │
                     └─────────────┘
```

### MQTT Topics

| Topic | Direction | Payload |
|-------|-----------|---------|
| `city/+/telemetry` | Device → Server | Sensor readings |
| `city/+/status` | Device → Server | Device health |
| `city/+/command` | Server → Device | Control commands |
| `city/junctions/+/signal` | Server → Actuator | Signal state |
| `city/lights/+/state` | Server → Actuator | Light state |
| `city/alerts` | Server → All | System alerts |

### Device Configuration

```javascript
// Example ESP32 Environment Node
const deviceConfig = {
  deviceId: "env_node_01",
  type: "environment",
  sensors: [
    { id: "temp_01", type: "temperature", unit: "celsius", min: -40, max: 80 },
    { id: "humid_01", type: "humidity", unit: "percent", min: 0, max: 100 },
    { id: "air_01", type: "air_quality", unit: "aqi", min: 0, max: 500 },
    { id: "light_01", type: "light", unit: "lux", min: 0, max: 10000 }
  ],
  mqtt: {
    broker: "mqtt://gateway.local:1883",
    topic: "city/env_node_01/telemetry"
  },
  reportingInterval: 5000  // ms
};
```

---

## Testing Strategy

### Unit Tests
- Traffic signal state machine transitions
- Emergency dispatch sequence
- Telemetry validation
- AI prediction models (mocked)

### Integration Tests
- API endpoints with database
- Socket.IO event flow
- MQTT message routing

### Simulation Tests
- Load testing with 100+ vehicles
- Stress test with multiple emergencies
- Network partition scenarios

### Hardware Tests (Phase 4)
- ESP32 connectivity
- Sensor accuracy vs simulation
- Latency measurement
- Packet loss scenarios

---

## Code Style Guidelines

### JavaScript Conventions

```javascript
// Use ES6+ modules
import { EventEmitter } from 'events';

// Use async/await
async function getJunctionState(id) {
  const junction = await db.query('SELECT * FROM junctions WHERE id = ?', [id]);
  return junction;
}

// Use named exports
export function createJunction(data) { ... }
export default class TrafficController { ... }

// JSDoc for documentation
/**
 * @typedef {Object} TelemetryReading
 * @property {string} nodeId
 * @property {number} temperature
 * @property {number} humidity
 */

// Validate with schemas (Zod or Joi)
import { z } from 'zod';
const TelemetrySchema = z.object({
  nodeId: z.string(),
  telemetry: z.object({
    temperature: z.number().min(-40).max(80),
    humidity: z.number().min(0).max(100)
  })
});
```

### File Naming

- `camelCase` for modules: `trafficController.js`
- `kebab-case` for configs: `mqtt-config.yaml`
- `UPPERCASE` for constants: `SIGNAL_STATES.js`

---

## Performance Targets

| Metric | Target |
|--------|--------|
| Tick Rate | 1 second (1 Hz simulation) |
| API Response | < 50ms p95 |
| Socket Latency | < 100ms |
| Memory Usage | < 200MB |
| CPU Usage | < 30% single core |
| Database Write | < 10ms per record |
| MQTT Round-trip | < 500ms |

---

## Contributing

### Before Committing

1. Run `npm test` — All tests must pass
2. Run linting — `npm run lint`
3. Update docs — If adding new endpoints/features
4. Add tests — For any new functionality

### Commit Messages

```
feat(traffic): add adaptive signal timing
fix(emergency): correct ambulance route calculation
docs(api): document /api/junctions endpoint
test(ai): add unit tests for prediction model
refactor(database): move to prepared statements
```

---

## Resources

- [Socket.IO Documentation](https://socket.io/docs/v4/)
- [Express.js Guide](https://expressjs.com/)
- [Unreal Engine 5](https://www.unrealengine.com/)
- [ESP32 Documentation](https://docs.espressif.com/)
- [MQTT Protocol](https://mqtt.org/)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)

---

## Notes for Development

1. **Incremental Development** — Don't try to build everything at once
2. **Test-Driven** — Write tests before implementation when possible
3. **Simulation First** — Everything works in simulation before hardware
4. **Configuration Over Code** — Use config files, not hardcoded values
5. **Logging Everything** — Structured logs for debugging production issues
6. **Error Handling** — Graceful degradation when components fail
7. **Future-Proofing** — Write code that's easy to extend and replace

---

*Last Updated: 2026-07-12*
*Project Phase: Foundation (Phase 1)*
*Lead Architect: Claude Code*
