# Extensive Training Cases: Dynamic Traffic Control AI (Tamil Nadu - Four-Road Junctions)

## Overview
This document contains 50+ detailed training cases covering diverse scenarios, edge cases, emergency situations, and complex traffic patterns. Each case follows a standardized format for LLM training:
- **Case ID & Title**
- **Context** (Time, Weather, Day, Special Events)
- **Inputs** (Queue lengths, sensor data, vehicle types, special events)
- **Expected AI Decision**
- **Rationale & Explanation**
- **Performance Metrics**

---

## SECTION A: NORMAL OPERATIONS (Cases 1-10)

### Case 1: Balanced Morning Traffic (Off-Peak)
**Time**: 07:00 AM | **Day**: Tuesday | **Weather**: Clear | **Location**: Residential Area
**Queue Lengths**: $Q_N = 8, Q_S = 7, Q_E = 9, Q_W = 6$ vehicles
**Sensor Data**: All sensors operational. Occupancy rates: 15-20%.
**Vehicle Composition**: 70% 2-wheelers, 25% 4-wheelers, 5% heavy vehicles.
**Inputs Summary**: Light traffic, minimal congestion.

**Expected AI Decision**:
- Maintain base cycle timing: $G_N = 45s, G_S = 45s, G_E = 45s, G_W = 45s$
- Cycle length: 120 seconds (including amber and all-red times)
- No dynamic adjustment needed

**Rationale**: Traffic is well below saturation levels. All queues are similar in length, indicating balanced demand across all approaches. Maintaining fixed timing minimizes computational overhead and provides predictable service.

**Performance Metrics**:
- Average Delay: 12 seconds per vehicle
- Queue Clearance Rate: 100% (all vehicles clear within green phase)
- Phase Starvation: None
- Throughput: 240 vehicles/hour

---

### Case 2: Mid-Morning Slight Asymmetry
**Time**: 09:30 AM | **Day**: Wednesday | **Weather**: Partly Cloudy | **Location**: Commercial District
**Queue Lengths**: $Q_N = 18, Q_S = 12, Q_E = 14, Q_W = 16$ vehicles
**Sensor Data**: All operational. Occupancy: 25-35%.
**Vehicle Composition**: 40% 2-wheelers, 55% 4-wheelers, 5% heavy vehicles.
**Inputs Summary**: Moderate traffic with slight North-South imbalance.

**Expected AI Decision**:
- Dynamic adjustment: $G_N = 50s, G_S = 40s, G_E = 45s, G_W = 45s$
- Cycle length: 125 seconds
- North approach receives 5 extra seconds due to higher queue

**Rationale**: North queue is 50% higher than South. FDAA detects this and allocates additional green time to North while respecting minimum green times for other approaches. The adjustment is moderate because the overall traffic is still manageable.

**Performance Metrics**:
- Average Delay: 18 seconds per vehicle
- Queue Clearance Rate: 95% (North clears fully; South has 1-2 vehicles remaining)
- Phase Starvation: None
- Throughput: 265 vehicles/hour

---

### Case 3: Late Morning Peak (Single Major Artery)
**Time**: 10:45 AM | **Day**: Thursday | **Weather**: Clear | **Location**: Business District
**Queue Lengths**: $Q_N = 42, Q_S = 8, Q_E = 11, Q_W = 9$ vehicles
**Sensor Data**: All operational. North occupancy: 65%, others: 15-20%.
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Heavy inbound traffic on North; other approaches light.

**Expected AI Decision**:
- Aggressive dynamic adjustment: $G_N = 60s$ (max), $G_S = 20s, G_E = 25s, G_W = 25s$
- Cycle length: 135 seconds
- North receives maximum green time; others receive minimum safe green

**Rationale**: North queue is 4-5x higher than other approaches, indicating a major inbound commute. FDAA maximizes North's green time (60s) while ensuring other approaches still receive at least $G_{min} = 15s + buffer$.

**Performance Metrics**:
- Average Delay: 35 seconds per vehicle (North: 25s; Others: 45s)
- Queue Clearance Rate: 85% (North clears 90%; South/E/W clear 60%)
- Phase Starvation: South, East, West are at minimum green
- Throughput: 310 vehicles/hour
- **Note**: This is an acceptable trade-off; North is the major artery and should be prioritized.

---

### Case 4: Lunch Hour Distributed Peak
**Time**: 12:30 PM | **Day**: Friday | **Weather**: Sunny | **Location**: Mixed Commercial/Residential
**Queue Lengths**: $Q_N = 28, Q_S = 26, Q_E = 30, Q_W = 24$ vehicles
**Sensor Data**: All operational. Occupancy: 40-50%.
**Vehicle Composition**: 35% 2-wheelers, 55% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Relatively balanced high traffic across all approaches.

**Expected AI Decision**:
- Minimal dynamic adjustment: $G_N = 48s, G_S = 46s, G_E = 50s, G_W = 45s$
- Cycle length: 128 seconds
- East slightly favored due to marginally higher queue

**Rationale**: All approaches have similar queue lengths (within 10% variance). The system applies minimal adjustments to maintain fairness while slightly favoring East, which has the highest queue.

**Performance Metrics**:
- Average Delay: 28 seconds per vehicle
- Queue Clearance Rate: 92% (all approaches similar)
- Phase Starvation: None
- Throughput: 340 vehicles/hour

---

### Case 5: Afternoon Off-Peak (Siesta Effect)
**Time**: 02:00 PM | **Day**: Monday | **Weather**: Hot, Clear | **Location**: Residential Area
**Queue Lengths**: $Q_N = 5, Q_S = 4, Q_E = 6, Q_W = 3$ vehicles
**Sensor Data**: All operational. Occupancy: 8-12%.
**Vehicle Composition**: 80% 2-wheelers, 15% 4-wheelers, 5% heavy vehicles.
**Inputs Summary**: Very light traffic; typical afternoon lull.

**Expected AI Decision**:
- Revert to base timing: $G_N = 45s, G_S = 45s, G_E = 45s, G_W = 45s$
- Cycle length: 120 seconds
- No dynamic adjustment

**Rationale**: Traffic is minimal and balanced. Fixed timing is appropriate and reduces unnecessary signal changes that could confuse drivers.

**Performance Metrics**:
- Average Delay: 8 seconds per vehicle
- Queue Clearance Rate: 100%
- Phase Starvation: None
- Throughput: 180 vehicles/hour

---

### Case 6: Evening Rush Hour (Outbound Peak)
**Time**: 05:30 PM | **Day**: Tuesday | **Weather**: Clear | **Location**: Business District
**Queue Lengths**: $Q_N = 12, Q_S = 55, Q_E = 18, Q_W = 20$ vehicles
**Sensor Data**: All operational. South occupancy: 70%, others: 20-30%.
**Vehicle Composition**: 25% 2-wheelers, 65% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Heavy outbound traffic on South (reverse commute).

**Expected AI Decision**:
- Aggressive dynamic adjustment: $G_N = 25s, G_S = 60s$ (max), $G_E = 30s, G_W = 30s$
- Cycle length: 140 seconds
- South receives maximum green time for outbound clearance

**Rationale**: South queue is 2-3x higher than other approaches, indicating major outbound traffic. Maximize South green time to clear the congestion.

**Performance Metrics**:
- Average Delay: 40 seconds per vehicle (South: 30s; Others: 50s)
- Queue Clearance Rate: 88% (South: 92%; Others: 75%)
- Phase Starvation: North, East, West at reduced green
- Throughput: 320 vehicles/hour

---

### Case 7: Evening Mixed Traffic (Balanced Peak)
**Time**: 06:45 PM | **Day**: Wednesday | **Weather**: Partly Cloudy | **Location**: Mixed Use
**Queue Lengths**: $Q_N = 35, Q_S = 38, Q_E = 32, Q_W = 36$ vehicles
**Sensor Data**: All operational. Occupancy: 50-60%.
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: High traffic across all approaches; relatively balanced.

**Expected AI Decision**:
- Balanced dynamic adjustment: $G_N = 48s, G_S = 50s, G_E = 46s, G_W = 49s$
- Cycle length: 132 seconds
- South slightly favored due to marginally higher queue

**Rationale**: All approaches have high but similar demand. Adjust green times proportionally to queue lengths while maintaining overall cycle balance.

**Performance Metrics**:
- Average Delay: 32 seconds per vehicle
- Queue Clearance Rate: 90% (all approaches similar)
- Phase Starvation: None
- Throughput: 350 vehicles/hour

---

### Case 8: Night Off-Peak (Low Traffic)
**Time**: 10:30 PM | **Day**: Thursday | **Weather**: Clear | **Location**: Residential Area
**Queue Lengths**: $Q_N = 2, Q_S = 3, Q_E = 2, Q_W = 1$ vehicle
**Sensor Data**: All operational. Occupancy: 2-5%.
**Vehicle Composition**: 85% 2-wheelers, 10% 4-wheelers, 5% heavy vehicles.
**Inputs Summary**: Minimal traffic; night-time lull.

**Expected AI Decision**:
- Revert to base timing: $G_N = 45s, G_S = 45s, G_E = 45s, G_W = 45s$
- Cycle length: 120 seconds
- Consider switching to flashing amber (if policy allows) for safety

**Rationale**: Traffic is so light that fixed timing is appropriate. At this volume, dynamic adjustment provides no benefit.

**Performance Metrics**:
- Average Delay: 5 seconds per vehicle
- Queue Clearance Rate: 100%
- Phase Starvation: None
- Throughput: 120 vehicles/hour

---

### Case 9: Weekend Morning (Leisure Traffic)
**Time**: 09:00 AM | **Day**: Saturday | **Weather**: Sunny | **Location**: Residential/Commercial Mix
**Queue Lengths**: $Q_N = 10, Q_S = 11, Q_E = 13, Q_W = 9$ vehicles
**Sensor Data**: All operational. Occupancy: 18-22%.
**Vehicle Composition**: 50% 2-wheelers, 40% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Moderate leisure traffic; balanced across approaches.

**Expected AI Decision**:
- Minimal dynamic adjustment: $G_N = 45s, G_S = 45s, G_E = 48s, G_W = 44s$
- Cycle length: 122 seconds
- East slightly favored due to marginally higher queue

**Rationale**: Weekend traffic is typically more dispersed and leisure-oriented. Maintain relatively fixed timing with minor adjustments for queue balance.

**Performance Metrics**:
- Average Delay: 15 seconds per vehicle
- Queue Clearance Rate: 98%
- Phase Starvation: None
- Throughput: 250 vehicles/hour

---

### Case 10: Special Event Day (Festival/Market)
**Time**: 11:00 AM | **Day**: Sunday | **Weather**: Clear | **Location**: Near Market/Temple
**Queue Lengths**: $Q_N = 50, Q_S = 45, Q_E = 55, Q_W = 48$ vehicles
**Sensor Data**: All operational. Occupancy: 60-70%.
**Vehicle Composition**: 45% 2-wheelers, 45% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: High traffic across all approaches due to special event; relatively balanced.

**Expected AI Decision**:
- Moderate dynamic adjustment: $G_N = 50s, G_S = 48s, G_E = 52s, G_W = 50s$
- Cycle length: 135 seconds
- East slightly favored; all approaches receive above-average green time

**Rationale**: Special events generate high but balanced traffic. Increase green times across the board while maintaining proportional fairness. Consider deploying traffic police for manual coordination if congestion worsens.

**Performance Metrics**:
- Average Delay: 38 seconds per vehicle
- Queue Clearance Rate: 88%
- Phase Starvation: None
- Throughput: 360 vehicles/hour

---

## SECTION B: DYNAMIC ADJUSTMENT & QUEUE MANAGEMENT (Cases 11-25)

### Case 11: Sudden Queue Build-up (North Approach)
**Time**: 08:15 AM | **Day**: Monday | **Weather**: Clear | **Location**: Business District
**Queue Lengths (Cycle N)**: $Q_N = 15, Q_S = 8, Q_E = 10, Q_W = 9$ vehicles
**Queue Lengths (Cycle N+1)**: $Q_N = 42, Q_S = 8, Q_E = 10, Q_W = 9$ vehicles (North queue tripled)
**Sensor Data**: All operational. North occupancy jumped from 25% to 65%.
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Sudden incident or traffic surge on North approach.

**Expected AI Decision (Cycle N+1)**:
- Rapid dynamic adjustment: $G_N = 60s$ (max), $G_S = 20s, G_E = 25s, G_W = 25s$
- Cycle length: 135 seconds
- North receives maximum green; others at minimum safe green

**Rationale**: The AI must detect the sudden queue build-up and respond immediately. Allocate maximum green time to North to prevent queue spillback onto upstream intersections. Ensure other approaches still receive minimum green for fairness.

**Performance Metrics**:
- Average Delay: 45 seconds per vehicle (North: 35s; Others: 55s)
- Queue Clearance Rate: 80% (North: 85%; Others: 60%)
- Phase Starvation: South, East, West at minimum green
- Throughput: 300 vehicles/hour

---

### Case 12: Gradual Queue Decay (Post-Peak)
**Time**: 09:30 AM | **Day**: Tuesday | **Weather**: Clear | **Location**: Business District
**Queue Lengths (Cycle N)**: $Q_N = 60, Q_S = 15, Q_E = 18, Q_W = 16$ vehicles
**Queue Lengths (Cycle N+1)**: $Q_N = 48, Q_S = 15, Q_E = 18, Q_W = 16$ vehicles
**Queue Lengths (Cycle N+2)**: $Q_N = 35, Q_S = 15, Q_E = 18, Q_W = 16$ vehicles
**Sensor Data**: All operational. North occupancy gradually decreasing.
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Peak is subsiding; North queue declining.

**Expected AI Decision**:
- **Cycle N**: $G_N = 60s, G_S = 20s, G_E = 25s, G_W = 25s$
- **Cycle N+1**: $G_N = 55s, G_S = 25s, G_E = 30s, G_W = 30s$ (Reduce North, increase others)
- **Cycle N+2**: $G_N = 48s, G_S = 30s, G_E = 35s, G_W = 35s$ (Further normalization)

**Rationale**: As the peak subsides, the AI gradually reduces North's green time and increases others, transitioning smoothly to balanced timing. This prevents abrupt changes that could confuse drivers.

**Performance Metrics**:
- Cycle N: Delay 45s, Throughput 300 veh/hr
- Cycle N+1: Delay 38s, Throughput 320 veh/hr
- Cycle N+2: Delay 28s, Throughput 340 veh/hr

---

### Case 13: Priority Credit Recovery (Starved Lane)
**Time**: 10:00 AM | **Day**: Wednesday | **Weather**: Clear | **Location**: Mixed Use
**Cycle N Context**: East was reduced to $G_{min} = 15s$ to serve massive North queue. East accumulated credit: $C_{credit, E} = 25s$.
**Queue Lengths (Cycle N+1)**: $Q_N = 25, Q_S = 12, Q_E = 35, Q_W = 14$ vehicles
**Sensor Data**: All operational. East queue has built up due to previous starvation.
**Vehicle Composition**: 40% 2-wheelers, 50% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: East approach recovering from starvation; has accumulated priority credit.

**Expected AI Decision (Cycle N+1)**:
- Calculate East's requested time: $(Q_E \times k) + C_{credit, E} = (35 \times 2) + 25 = 95s$
- Cap at $G_{max} = 60s$: $G_E = 60s$
- Adjust others: $G_N = 35s, G_S = 25s, G_W = 30s$
- Cycle length: 140 seconds
- Reset East's credit to 0 after serving

**Rationale**: The Priority Credit system ensures that lanes starved in previous cycles get preferential treatment when demand returns. This maintains long-term fairness and prevents perpetual starvation of minor roads.

**Performance Metrics**:
- Average Delay: 32 seconds per vehicle
- Queue Clearance Rate: 92% (East: 95%; Others: 85%)
- Phase Starvation: None (credit system prevents it)
- Throughput: 330 vehicles/hour

---

### Case 14: Oscillating Demand (Alternating Peaks)
**Time**: 11:30 AM | **Day**: Thursday | **Weather**: Clear | **Location**: Business District
**Cycle N**: $Q_N = 50, Q_S = 10, Q_E = 12, Q_W = 11$ (North peak)
**Cycle N+1**: $Q_N = 12, Q_S = 48, Q_E = 11, Q_W = 10$ (South peak)
**Cycle N+2**: $Q_N = 48, Q_S = 11, Q_E = 13, Q_W = 12$ (North peak again)
**Sensor Data**: All operational. Alternating demand pattern detected.
**Vehicle Composition**: 35% 2-wheelers, 55% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Alternating traffic peaks (e.g., shuttle service, alternating traffic signals upstream).

**Expected AI Decision**:
- **Cycle N**: $G_N = 60s, G_S = 20s, G_E = 25s, G_W = 25s$
- **Cycle N+1**: $G_N = 20s, G_S = 60s, G_E = 25s, G_W = 25s$ (Swap N and S)
- **Cycle N+2**: $G_N = 60s, G_S = 20s, G_E = 25s, G_W = 25s$ (Back to N peak)

**Rationale**: The AI detects the alternating pattern and responds dynamically to each cycle's demand. This is common in areas with coordinated signal systems or shuttle services.

**Performance Metrics**:
- Average Delay: 40 seconds per vehicle (across all cycles)
- Queue Clearance Rate: 85% (consistent across cycles)
- Phase Starvation: None (each approach gets peak treatment in turn)
- Throughput: 310 vehicles/hour (average)

---

### Case 15: Persistent Imbalance (Structural Asymmetry)
**Time**: 02:00 PM | **Day**: Friday | **Weather**: Clear | **Location**: Residential Area
**Queue Lengths (Multiple Cycles)**: $Q_N = 5, Q_S = 25, Q_E = 6, Q_W = 7$ (consistent pattern)
**Sensor Data**: All operational. South consistently has 3-4x higher queue than others.
**Vehicle Composition**: 50% 2-wheelers, 40% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Structural imbalance; South is a major artery with consistent high demand.

**Expected AI Decision**:
- Sustained dynamic adjustment: $G_N = 25s, G_S = 60s, G_E = 30s, G_W = 30s$
- Maintain this pattern across multiple cycles as long as the imbalance persists
- Consider long-term traffic planning (e.g., adding lanes on South approach)

**Rationale**: Some imbalances are structural (e.g., major commercial center on one side). The AI should maintain sustained higher green times for the major artery while ensuring other approaches still receive fair service.

**Performance Metrics**:
- Average Delay: 35 seconds per vehicle (South: 25s; Others: 45s)
- Queue Clearance Rate: 88% (South: 92%; Others: 75%)
- Phase Starvation: None (others still receive minimum green)
- Throughput: 340 vehicles/hour

---

### Case 16: Rapid Demand Fluctuation (Volatile Traffic)
**Time**: 03:30 PM | **Day**: Saturday | **Weather**: Rainy | **Location**: Shopping Mall Area
**Cycle N**: $Q_N = 20, Q_S = 22, Q_E = 18, Q_W = 25$ vehicles
**Cycle N+1**: $Q_N = 35, Q_S = 10, Q_E = 40, Q_W = 8$ vehicles
**Cycle N+2**: $Q_N = 8, Q_S = 35, Q_E = 12, Q_W = 38$ vehicles
**Sensor Data**: All operational. Highly volatile demand pattern.
**Vehicle Composition**: 40% 2-wheelers, 50% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Rainy day with shopping mall traffic; unpredictable demand.

**Expected AI Decision**:
- **Cycle N**: $G_N = 47s, G_S = 48s, G_E = 45s, G_W = 50s$ (Balanced with slight W favor)
- **Cycle N+1**: $G_N = 55s, G_S = 20s, G_E = 58s, G_W = 20s$ (N and E peaks)
- **Cycle N+2**: $G_N = 20s, G_S = 55s, G_E = 20s, G_W = 58s$ (S and W peaks)

**Rationale**: In volatile conditions, the AI must respond quickly to each cycle's demand. The system should use short-term moving averages (e.g., 2-3 cycle average) to smooth out noise while still responding to genuine demand shifts.

**Performance Metrics**:
- Average Delay: 38 seconds per vehicle
- Queue Clearance Rate: 85% (variable across cycles)
- Phase Starvation: None (all approaches get peak treatment in turn)
- Throughput: 320 vehicles/hour (average)

---

### Case 17: Queue Spillback Prevention
**Time**: 08:45 AM | **Day**: Monday | **Weather**: Clear | **Location**: Business District
**Queue Lengths**: $Q_N = 65$ vehicles (spillback detected; queue extends 150m beyond stop line)
**Sensor Data**: North occupancy: 85%. Upstream intersection reports congestion.
**Vehicle Composition**: 25% 2-wheelers, 65% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: North queue is so long it's blocking upstream intersection.

**Expected AI Decision**:
- Maintain $G_N = 60s$ (maximum green) continuously
- Consider extending cycle length to 150+ seconds to give North more time per cycle
- Coordinate with upstream signal to hold traffic temporarily
- Alert traffic management center for potential manual intervention

**Rationale**: Queue spillback is a critical situation. The system must maximize green time for the congested approach and coordinate with adjacent signals to prevent gridlock.

**Performance Metrics**:
- Average Delay: 60+ seconds per vehicle (North)
- Queue Clearance Rate: 70% (spillback condition)
- Phase Starvation: South, East, West at minimum green
- Throughput: 250 vehicles/hour (reduced due to spillback)

---

### Case 18: Left-Turn Lane Saturation
**Time**: 09:00 AM | **Day**: Tuesday | **Weather**: Clear | **Location**: Commercial District
**Queue Lengths**: $Q_N = 18$ (straight), $Q_{N,left} = 35$ (left-turn lane; separate signal)
**Sensor Data**: North left-turn lane occupancy: 90%. Main lane: 35%.
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Left-turn lane is saturated; main lane is moderate.

**Expected AI Decision**:
- Extend left-turn phase duration: $G_{N,left} = 25s$ (from typical 15s)
- Maintain main phase: $G_N = 45s$
- Adjust other approaches slightly: $G_S = 40s, G_E = 42s, G_W = 42s$

**Rationale**: Left-turn lanes often have separate signal phases. If a left-turn lane is saturated, the AI should extend that phase's duration while maintaining fairness for through traffic and other approaches.

**Performance Metrics**:
- Average Delay: 32 seconds per vehicle
- Queue Clearance Rate: 90% (left-turn: 85%; main: 95%)
- Phase Starvation: None
- Throughput: 330 vehicles/hour

---

### Case 19: Heavy Vehicle Adjustment
**Time**: 10:30 AM | **Day**: Wednesday | **Weather**: Clear | **Location**: Industrial Area
**Queue Lengths**: $Q_N = 22, Q_S = 8, Q_E = 10, Q_W = 9$ vehicles
**Vehicle Composition**: 15% 2-wheelers, 45% 4-wheelers, 40% heavy vehicles (trucks, buses)
**Sensor Data**: All operational. North lane has 8 heavy vehicles in queue.
**Inputs Summary**: Heavy vehicle traffic; slower acceleration and clearance.

**Expected AI Decision**:
- Increase North green time: $G_N = 55s$ (vs. typical 45s for light traffic)
- Rationale: Heavy vehicles require more time to clear due to slower acceleration (0.5-0.7 m/s² vs. 1.0+ m/s² for cars)
- Adjust others: $G_S = 35s, G_E = 40s, G_W = 40s$

**Rationale**: The presence of heavy vehicles requires longer green times to achieve the same throughput. The AI should detect vehicle composition and adjust accordingly.

**Performance Metrics**:
- Average Delay: 35 seconds per vehicle
- Queue Clearance Rate: 88% (heavy vehicles clear slower)
- Phase Starvation: None
- Throughput: 280 vehicles/hour (lower due to heavy vehicles)

---

### Case 20: Pedestrian Crossing Demand
**Time**: 11:00 AM | **Day**: Thursday | **Weather**: Clear | **Location**: Residential/School Area
**Queue Lengths**: $Q_N = 12, Q_S = 10, Q_E = 14, Q_W = 11$ vehicles
**Pedestrian Demand**: 45 pedestrians waiting to cross North-South (high school dismissal time)
**Sensor Data**: Pedestrian push-button activated on North and South approaches.
**Vehicle Composition**: 50% 2-wheelers, 40% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: High pedestrian demand; school dismissal time.

**Expected AI Decision**:
- Extend pedestrian crossing time: Ensure $G_{N,ped} \ge 20s$ (time for 45 pedestrians to cross safely)
- Adjust vehicle phases: $G_N = 50s, G_S = 48s, G_E = 40s, G_W = 40s$
- Extend cycle length to 140 seconds to accommodate pedestrian crossing

**Rationale**: Pedestrian safety is paramount. The system must ensure sufficient crossing time while maintaining vehicle flow. In school areas, pedestrian demand often exceeds vehicle demand.

**Performance Metrics**:
- Average Delay: 28 seconds per vehicle
- Pedestrian Crossing Success Rate: 100% (all pedestrians cross safely)
- Queue Clearance Rate: 92%
- Throughput: 300 vehicles/hour

---

### Case 21: Bicycle Lane Consideration
**Time**: 07:30 AM | **Day**: Friday | **Weather**: Clear | **Location**: Residential Area
**Queue Lengths**: $Q_N = 15, Q_S = 12, Q_E = 18, Q_W = 14$ vehicles
**Bicycle Traffic**: 30 cyclists on North approach; 20 on East approach
**Sensor Data**: Bicycle detection sensors active on North and East approaches.
**Vehicle Composition**: 60% 2-wheelers, 30% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Morning commute with significant bicycle traffic.

**Expected AI Decision**:
- Extend green time for North and East (high bicycle traffic): $G_N = 50s, G_E = 52s$
- Adjust others: $G_S = 42s, G_W = 42s$
- Ensure bicycle crossing time is included in pedestrian phase

**Rationale**: Bicycles have similar clearance requirements to pedestrians. The system should account for bicycle traffic and ensure adequate crossing time.

**Performance Metrics**:
- Average Delay: 25 seconds per vehicle
- Bicycle Crossing Success Rate: 95% (most cyclists cross safely)
- Queue Clearance Rate: 90%
- Throughput: 310 vehicles/hour

---

### Case 22: Congestion Propagation (Upstream Effect)
**Time**: 09:15 AM | **Day**: Monday | **Weather**: Clear | **Location**: Business District
**Upstream Intersection Status**: Congested; vehicles backing up toward current intersection
**Queue Lengths (Current Intersection)**: $Q_N = 55, Q_S = 12, Q_E = 14, Q_W = 13$ vehicles
**Sensor Data**: Upstream signals report congestion. North approach queue is growing at 3 vehicles/second.
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Congestion propagating from upstream intersection.

**Expected AI Decision**:
- Maximize North green time: $G_N = 60s$ (max)
- Minimize other green times: $G_S = 20s, G_E = 25s, G_W = 25s$
- Consider coordinating with upstream signal to release traffic in waves
- Alert traffic management for potential gridlock

**Rationale**: When congestion propagates from upstream, the current intersection must maximize throughput for the congested approach to prevent gridlock. Coordination with upstream signals is critical.

**Performance Metrics**:
- Average Delay: 50 seconds per vehicle
- Queue Clearance Rate: 75% (congestion is still propagating)
- Phase Starvation: South, East, West at minimum green
- Throughput: 290 vehicles/hour

---

### Case 23: Downstream Congestion (Bottleneck Effect)
**Time**: 10:00 AM | **Day**: Tuesday | **Weather**: Clear | **Location**: Business District
**Downstream Intersection Status**: Congested; vehicles cannot clear current intersection
**Queue Lengths (Current Intersection)**: $Q_N = 18, Q_S = 16, Q_E = 50, Q_W = 14$ vehicles
**Sensor Data**: Downstream signals report congestion. East approach queue is not clearing (vehicles backing up from downstream).
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Downstream bottleneck preventing vehicle clearance.

**Expected AI Decision**:
- Reduce East green time: $G_E = 30s$ (vs. typical 45s)
- Increase other approaches: $G_N = 50s, G_S = 48s, G_W = 50s$
- Coordinate with downstream signal to clear the bottleneck
- Consider holding East traffic temporarily to prevent spillback

**Rationale**: If downstream is congested, increasing green time for that approach will only worsen spillback. The system should reduce green time for the blocked approach and divert traffic to other routes (via signal coordination).

**Performance Metrics**:
- Average Delay: 35 seconds per vehicle
- Queue Clearance Rate: 80% (East queue not clearing due to downstream congestion)
- Phase Starvation: East at reduced green
- Throughput: 310 vehicles/hour

---

### Case 24: Ramp Metering Effect (Freeway Merge)
**Time**: 08:30 AM | **Day**: Wednesday | **Weather**: Clear | **Location**: Near Freeway On-Ramp
**Queue Lengths**: $Q_N = 35, Q_S = 8, Q_E = 12, Q_W = 10$ vehicles
**Sensor Data**: Freeway ramp metering is active; vehicles merging from ramp into North approach.
**Vehicle Composition**: 20% 2-wheelers, 70% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Ramp metering is feeding vehicles into North approach.

**Expected AI Decision**:
- Maximize North green time: $G_N = 60s$ (max)
- Minimize others: $G_S = 20s, G_E = 25s, G_W = 25s$
- Coordinate with ramp metering to release vehicles in sync with signal cycles

**Rationale**: Ramp metering is designed to feed vehicles in controlled bursts. The intersection signal should coordinate with ramp metering to maximize throughput.

**Performance Metrics**:
- Average Delay: 40 seconds per vehicle
- Queue Clearance Rate: 85% (North clears most vehicles)
- Phase Starvation: South, East, West at minimum green
- Throughput: 320 vehicles/hour

---

### Case 25: Demand Prediction (Anticipatory Control)
**Time**: 08:00 AM | **Day**: Thursday | **Weather**: Clear | **Location**: Business District
**Current Queue Lengths**: $Q_N = 20, Q_S = 8, Q_E = 10, Q_W = 9$ vehicles
**Predicted Queue Lengths (Next 2 Cycles)**: $Q_N = 50, Q_S = 8, Q_E = 10, Q_W = 9$ vehicles
**Sensor Data**: Historical data and upstream signals predict surge in North traffic.
**Vehicle Composition**: 30% 2-wheelers, 60% 4-wheelers, 10% heavy vehicles.
**Inputs Summary**: Predictive model anticipates surge; system can prepare in advance.

**Expected AI Decision**:
- **Current Cycle**: $G_N = 48s, G_S = 35s, G_E = 40s, G_W = 40s$ (Slightly favor North in anticipation)
- **Next Cycle**: $G_N = 60s, G_S = 20s, G_E = 25s, G_W = 25s$ (Maximize North when surge arrives)

**Rationale**: Advanced prediction (using historical data, upstream signals, or machine learning) allows the system to prepare for demand surges in advance, reducing peak delays.

**Performance Metrics**:
- Average Delay: 32 seconds per vehicle (with prediction)
- vs. 45 seconds per vehicle (without prediction)
- Queue Clearance Rate: 92% (with prediction)
- Throughput: 340 vehicles/hour (with prediction)

---

## SECTION C: EMERGENCY VEHICLE PREEMPTION (Cases 26-35)

### Case 26: Ambulance on Red (Simple Preemption)
**Time**: 02:30 PM | **Day**: Monday | **Weather**: Clear | **Location**: Residential Area
**Current Signal State**: East phase is Green. North phase is Red.
**Emergency Event**: Ambulance detected on North approach (acoustic sensor + GPS OBU). ETA to junction: 12 seconds.
**Queue Lengths**: $Q_N = 8, Q_S = 6, Q_E = 12, Q_W = 7$ vehicles
**Sensor Data**: Ambulance GPS confirms approach speed 60 km/h.
**Inputs Summary**: Ambulance approaching from red phase; immediate preemption required.

**Expected AI Decision**:
1. **Immediate**: Initiate clearance for East phase (3s Amber + 2s All-Red).
2. **At T=5s**: Force North phase to Green. Hold South, East, West at Red.
3. **Monitor**: Track ambulance exit via GPS and exit sensors.
4. **At Ambulance Exit**: Resume East phase (interrupted phase) for its remaining duration.

**Preemption Timeline**:
- T=0: Ambulance detected
- T=0-3: East Amber
- T=3-5: All-Red clearance
- T=5-15: North Green (ambulance passes)
- T=15+: Resume East phase

**Performance Metrics**:
- Ambulance Delay: 5 seconds (from detection to green)
- East Phase Delay: 10 seconds (interrupted; resumed after ambulance clears)
- Other Approaches: Minimal impact (only 5s delay)
- Emergency Response Time Saved: ~30 seconds (vs. waiting for normal cycle)

---

### Case 27: Ambulance on Green (Extend Green)
**Time**: 03:45 PM | **Day**: Tuesday | **Weather**: Clear | **Location**: Business District
**Current Signal State**: North phase is Green. Ambulance approaching from North.
**Emergency Event**: Ambulance detected on North approach (same phase as current green). ETA to junction: 15 seconds.
**Queue Lengths**: $Q_N = 15, Q_S = 8, Q_E = 10, Q_W = 9$ vehicles
**Sensor Data**: Ambulance GPS confirms approach.
**Inputs Summary**: Ambulance on already-green phase; extend green until ambulance clears.

**Expected AI Decision**:
1. **Immediate**: Extend North Green phase. Suppress normal phase transition.
2. **Monitor**: Track ambulance via GPS and exit sensors.
3. **At Ambulance Exit**: Resume normal cycle (transition to next phase).

**Preemption Timeline**:
- T=0: Ambulance detected (North phase already green)
- T=0-20: Extend North Green (normal green + extension)
- T=20: Ambulance exits; resume normal cycle

**Performance Metrics**:
- Ambulance Delay: 0 seconds (already on green phase)
- North Phase Extension: 10-15 seconds
- Other Approaches: 10-15 second delay (due to extended North green)
- Emergency Response Time Saved: ~40 seconds (vs. waiting for normal cycle)

---

### Case 28: Fire Engine Preemption (High Priority)
**Time**: 04:00 PM | **Day**: Wednesday | **Weather**: Clear | **Location**: Commercial District
**Current Signal State**: West phase is Green. Fire engine approaching from South (Red phase).
**Emergency Event**: Fire engine detected on South approach. ETA to junction: 18 seconds. Priority: CRITICAL.
**Queue Lengths**: $Q_N = 12, Q_S = 10, Q_E = 14, Q_W = 16$ vehicles
**Sensor Data**: Fire engine GPS and acoustic siren confirm critical priority.
**Inputs Summary**: High-priority emergency vehicle (fire engine); immediate preemption required.

**Expected AI Decision**:
1. **Immediate**: Initiate clearance for West phase (3s Amber + 2s All-Red).
2. **At T=5s**: Force South phase to Green. Hold all others at Red.
3. **Monitor**: Track fire engine exit.
4. **At Fire Engine Exit**: Resume West phase for its remaining duration.

**Preemption Timeline**:
- T=0: Fire engine detected
- T=0-3: West Amber
- T=3-5: All-Red clearance
- T=5-20: South Green (fire engine passes)
- T=20+: Resume West phase

**Performance Metrics**:
- Fire Engine Delay: 5 seconds
- West Phase Delay: 15 seconds (interrupted; resumed after fire engine clears)
- Other Approaches: Minimal impact
- Emergency Response Time Saved: ~35 seconds

---

### Case 29: Multiple Emergency Vehicles (Sequential Preemption)
**Time**: 05:15 PM | **Day**: Thursday | **Weather**: Clear | **Location**: Business District
**Emergency Events**:
- Ambulance detected on South approach. ETA: 18 seconds.
- Fire engine detected on East approach. ETA: 22 seconds.
**Current Signal State**: North phase is Green.
**Queue Lengths**: $Q_N = 18, Q_S = 12, Q_E = 14, Q_W = 11$ vehicles
**Sensor Data**: Both vehicles confirmed via GPS and acoustic sensors.
**Inputs Summary**: Two emergency vehicles approaching from different approaches; conflict resolution required.

**Expected AI Decision**:
1. **Priority Resolution**: Ambulance ETA (18s) < Fire Engine ETA (22s). Serve Ambulance first.
2. **Immediate**: Initiate clearance for North phase (3s Amber + 2s All-Red).
3. **At T=5s**: Force South phase to Green (Ambulance).
4. **Monitor Ambulance Exit**: At T=20s, ambulance clears.
5. **Immediate Transition**: Initiate clearance for South phase (3s Amber + 2s All-Red).
6. **At T=25s**: Force East phase to Green (Fire Engine).
7. **Monitor Fire Engine Exit**: At T=40s, fire engine clears.
8. **Resume Normal Cycle**: Transition to next normal phase.

**Preemption Timeline**:
- T=0: Ambulance and Fire Engine detected
- T=0-5: North clearance (Amber + All-Red)
- T=5-20: South Green (Ambulance passes)
- T=20-25: South clearance (Amber + All-Red)
- T=25-40: East Green (Fire Engine passes)
- T=40+: Resume normal cycle

**Performance Metrics**:
- Ambulance Delay: 5 seconds
- Fire Engine Delay: 25 seconds (waits for ambulance to clear first)
- Other Approaches: 40 second delay
- Total Emergency Response Time Saved: ~60 seconds (combined)

---

### Case 30: Conflicting Emergency Vehicles (Same ETA)
**Time**: 06:30 PM | **Day**: Friday | **Weather**: Clear | **Location**: Mixed Use
**Emergency Events**:
- Ambulance detected on East approach. ETA: 15 seconds.
- Police vehicle detected on West approach. ETA: 15 seconds (same ETA).
**Current Signal State**: North phase is Green.
**Queue Lengths**: $Q_N = 16, Q_S = 14, Q_E = 12, Q_W = 13$ vehicles
**Sensor Data**: Both vehicles confirmed. Same ETA creates conflict.
**Inputs Summary**: Two emergency vehicles with same ETA; cannot serve both simultaneously.

**Expected AI Decision**:
1. **Tie-Breaking**: Use secondary priority (e.g., Ambulance > Police) or location (e.g., closer vehicle first).
2. **Assume Ambulance Priority**: Serve Ambulance first.
3. **Immediate**: Initiate clearance for North phase.
4. **At T=5s**: Force East phase to Green (Ambulance).
5. **Monitor Ambulance Exit**: At T=18s, ambulance clears.
6. **Immediate Transition**: Initiate clearance for East phase.
7. **At T=23s**: Force West phase to Green (Police vehicle).
8. **Monitor Police Exit**: At T=35s, police vehicle clears.

**Preemption Timeline**:
- T=0: Ambulance and Police detected (same ETA)
- T=0-5: North clearance
- T=5-18: East Green (Ambulance passes)
- T=18-23: East clearance
- T=23-35: West Green (Police vehicle passes)
- T=35+: Resume normal cycle

**Performance Metrics**:
- Ambulance Delay: 5 seconds
- Police Delay: 23 seconds (waits for ambulance)
- Other Approaches: 35 second delay
- Total Emergency Response Time Saved: ~40 seconds

---

### Case 31: Emergency Vehicle Exit Detection Failure
**Time**: 07:00 PM | **Day**: Saturday | **Weather**: Rainy | **Location**: Residential Area
**Emergency Event**: Ambulance detected on North approach. Preemption initiated.
**Issue**: Exit sensor on North approach fails (rain-induced malfunction). System cannot confirm ambulance exit.
**Current Signal State**: North phase is forced Green for ambulance.
**Sensor Data**: GPS shows ambulance is still in junction area (possibly stopped or moving slowly).
**Inputs Summary**: Exit sensor failure; system cannot confirm emergency vehicle clearance.

**Expected AI Decision**:
1. **Fallback**: Use GPS data from ambulance OBU to confirm location.
2. **If GPS Unavailable**: Use timeout mechanism (e.g., extend North Green for maximum 30 seconds, then resume normal cycle).
3. **Safety Override**: Ensure all-red clearance before transitioning to other phases.
4. **Alert**: Flag sensor failure for maintenance.

**Preemption Timeline**:
- T=0: Ambulance detected
- T=0-5: North clearance
- T=5-20: North Green (ambulance passing)
- T=20: Exit sensor fails; GPS shows ambulance still in junction
- T=20-30: Continue North Green (timeout mechanism)
- T=30: Force transition to next phase (safety timeout)
- T=30-33: All-Red clearance
- T=33+: Resume normal cycle (South phase)

**Performance Metrics**:
- Ambulance Delay: 5 seconds (preemption worked)
- North Phase Extension: 25 seconds (due to sensor failure)
- Other Approaches: 30 second delay
- System Resilience: Maintained safety despite sensor failure

---

### Case 32: Emergency Vehicle U-Turn (Unexpected Route Change)
**Time**: 08:15 PM | **Day**: Sunday | **Weather**: Clear | **Location**: Business District
**Emergency Event**: Ambulance detected on North approach. Preemption initiated. North phase forced to Green.
**Unexpected Event**: Ambulance makes U-turn and exits via West approach instead of proceeding North.
**Current Signal State**: North phase is Green; West phase is Red.
**Sensor Data**: GPS shows ambulance changing direction. Exit sensors on North show no vehicle exiting.
**Inputs Summary**: Emergency vehicle changes route unexpectedly; system must adapt.

**Expected AI Decision**:
1. **Detect Route Change**: GPS shows ambulance moving toward West exit.
2. **Immediate Action**: Initiate clearance for North phase (3s Amber + 2s All-Red).
3. **Force West Phase to Green**: Allow ambulance to exit via West.
4. **Monitor West Exit**: Confirm ambulance clears via West exit sensor.
5. **Resume Normal Cycle**: After ambulance clears.

**Preemption Timeline**:
- T=0: Ambulance detected on North
- T=0-5: North clearance
- T=5-8: North Green (ambulance makes U-turn)
- T=8-11: North clearance (Amber + All-Red)
- T=11-20: West Green (ambulance exits via West)
- T=20+: Resume normal cycle

**Performance Metrics**:
- Ambulance Delay: 11 seconds (due to route change)
- North Phase Disruption: 11 seconds
- West Phase Disruption: 9 seconds
- System Adaptability: Successfully handled unexpected route change

---

### Case 33: Emergency Vehicle Collision Avoidance
**Time**: 09:30 PM | **Day**: Monday | **Weather**: Clear | **Location**: Business District
**Emergency Events**:
- Ambulance detected on North approach. Preemption initiated.
- Police vehicle detected on South approach (opposite direction). ETA: 10 seconds.
**Current Signal State**: North phase forced to Green for ambulance.
**Sensor Data**: Both vehicles confirmed. Collision risk if South phase is also green.
**Inputs Summary**: Two emergency vehicles on opposite approaches; collision risk.

**Expected AI Decision**:
1. **Collision Detection**: System detects potential collision (North and South on same intersection).
2. **Safety Override**: Maintain North Green for ambulance. Hold South at Red (even though police is approaching).
3. **All-Red Clearance**: Ensure all-red period before any phase transition.
4. **Sequential Service**: After ambulance clears North, then serve police on South.

**Preemption Timeline**:
- T=0: Ambulance on North (preemption), Police on South (detected)
- T=0-5: North clearance
- T=5-20: North Green (Ambulance passes)
- T=20-23: All-Red clearance (safety)
- T=23-35: South Green (Police passes)
- T=35+: Resume normal cycle

**Performance Metrics**:
- Ambulance Delay: 5 seconds
- Police Delay: 23 seconds (waits for ambulance to clear)
- Collision Avoidance: 100% (no collision occurs)
- Safety: Maintained via all-red clearance

---

### Case 34: Emergency Vehicle with Pedestrian Crossing
**Time**: 10:45 AM | **Day**: Tuesday | **Weather**: Clear | **Location**: School Area
**Emergency Event**: Ambulance detected on East approach. Preemption initiated.
**Pedestrian Event**: 25 pedestrians crossing North-South (school dismissal time).
**Current Signal State**: North-South pedestrian phase is active.
**Sensor Data**: Ambulance ETA: 12 seconds. Pedestrians still crossing.
**Inputs Summary**: Emergency vehicle preemption conflicts with pedestrian crossing.

**Expected AI Decision**:
1. **Safety Priority**: Pedestrian safety is paramount. Do NOT interrupt pedestrian crossing for emergency vehicle.
2. **Delay Ambulance**: Allow pedestrians to finish crossing (estimated 8-10 seconds).
3. **Then Preempt**: After pedestrians clear, initiate preemption for ambulance.
4. **Minimize Delay**: Ambulance delay is 8-10 seconds (acceptable for safety).

**Preemption Timeline**:
- T=0: Ambulance detected; pedestrians crossing
- T=0-10: Allow pedestrians to cross (safety priority)
- T=10-13: East clearance (Amber + All-Red)
- T=13-28: East Green (Ambulance passes)
- T=28+: Resume normal cycle

**Performance Metrics**:
- Ambulance Delay: 13 seconds (includes pedestrian crossing time)
- Pedestrian Safety: 100% (crossing completed safely)
- Other Vehicles: 28 second delay
- Safety vs. Efficiency Trade-off: Safety prioritized

---

### Case 35: Emergency Vehicle with Disabled Vehicle in Junction
**Time**: 11:30 AM | **Day**: Wednesday | **Weather**: Clear | **Location**: Business District
**Emergency Event**: Ambulance detected on North approach. Preemption initiated.
**Obstruction**: Disabled vehicle stalled in the junction (East-West intersection area).
**Current Signal State**: East-West phases are active; disabled vehicle blocking traffic.
**Sensor Data**: Video analytics detect disabled vehicle. Ambulance ETA: 15 seconds.
**Inputs Summary**: Ambulance preemption requested, but junction is obstructed by disabled vehicle.

**Expected AI Decision**:
1. **Detect Obstruction**: Video analytics identify disabled vehicle as obstruction.
2. **Alert Traffic Management**: Immediately notify traffic police/management to clear obstruction.
3. **Preempt Carefully**: Force North phase to Green for ambulance, but alert ambulance driver to proceed with caution (disabled vehicle may still be in junction).
4. **Coordinate with Ambulance**: Use V2I communication to warn ambulance of obstruction.

**Preemption Timeline**:
- T=0: Ambulance detected; disabled vehicle detected
- T=0-3: Alert traffic management to clear obstruction
- T=0-5: East-West clearance (Amber + All-Red)
- T=5-20: North Green (Ambulance passes, with caution alert)
- T=20+: Resume normal cycle (assuming obstruction cleared by then)

**Performance Metrics**:
- Ambulance Delay: 5 seconds (preemption successful despite obstruction)
- Obstruction Clearance: Depends on manual intervention (police)
- System Resilience: Handled obstruction gracefully
- Safety: Ambulance warned of obstruction via V2I

---

## SECTION D: SENSOR FAILURES & DEGRADATION (Cases 36-42)

### Case 36: Single Inductive Loop Failure (North Approach)
**Time**: 08:00 AM | **Day**: Monday | **Weather**: Clear | **Location**: Business District
**Sensor Failure**: Inductive loop on North approach fails (no queue data).
**Queue Lengths (Actual)**: $Q_N = 35, Q_S = 12, Q_E = 14, Q_W = 13$ vehicles
**Queue Lengths (Detected)**: $Q_N = ?$ (unknown), $Q_S = 12, Q_E = 14, Q_W = 13$ vehicles
**Sensor Data**: North loop reports zero vehicles (false negative).
**Inputs Summary**: Loss of queue data for one approach; system must adapt.

**Expected AI Decision**:
1. **Detect Failure**: System detects inconsistency (North loop reports 0 vehicles, but video analytics show 35 vehicles).
2. **Fallback to Video Analytics**: Use video analytics for North queue estimation.
3. **Maintain Service**: Continue dynamic control using video data for North.
4. **Flag for Maintenance**: Alert maintenance team to repair North inductive loop.

**Adjusted Timing**:
- Use video analytics for North: $Q_N = 35$ (estimated)
- Apply FDAA: $G_N = 60s, G_S = 20s, G_E = 25s, G_W = 25s$
- Cycle length: 135 seconds

**Performance Metrics**:
- System Resilience: Maintained despite sensor failure
- Queue Estimation Accuracy: 90% (video analytics)
- Average Delay: 40 seconds per vehicle
- Throughput: 310 vehicles/hour

---

### Case 37: Video Analytics Failure (Low Visibility)
**Time**: 02:30 PM | **Day**: Tuesday | **Weather**: Heavy Rain | **Location**: Residential Area
**Sensor Failure**: Video analytics on West approach fails (heavy rain; visibility < 20%).
**Queue Lengths (Actual)**: $Q_N = 10, Q_S = 12, Q_E = 14, Q_W = 11$ vehicles
**Queue Lengths (Detected)**: $Q_N = 10, Q_S = 12, Q_E = 14, Q_W = ?$ (unknown)
**Sensor Data**: Video analytics reports "Visibility Low; Confidence < 40%".
**Inputs Summary**: Video analytics degraded due to weather; inductive loop still operational.

**Expected AI Decision**:
1. **Detect Degradation**: System detects low confidence in video analytics.
2. **Fallback to Inductive Loop**: Use inductive loop data for West approach.
3. **Maintain Service**: Continue dynamic control using loop data for West.
4. **Reduce Confidence**: Mark video analytics as unreliable; prioritize loop data.

**Adjusted Timing**:
- Use inductive loop for West: $Q_W = 11$ (from loop)
- Apply FDAA: $G_N = 45s, G_S = 47s, G_E = 50s, G_W = 45s$
- Cycle length: 128 seconds

**Performance Metrics**:
- System Resilience: Maintained despite video failure
- Queue Estimation Accuracy: 95% (inductive loop)
- Average Delay: 22 seconds per vehicle
- Throughput: 320 vehicles/hour

---

### Case 38: Multiple Sensor Failures (Cascading Failure)
**Time**: 03:45 PM | **Day**: Wednesday | **Weather**: Clear | **Location**: Business District
**Sensor Failures**:
- North inductive loop fails
- East video analytics fails (low confidence)
- West acoustic sensor fails
**Queue Lengths (Actual)**: $Q_N = 25, Q_S = 18, Q_E = 22, Q_W = 20$ vehicles
**Queue Lengths (Detected)**: $Q_N = ?$, $Q_S = 18, Q_E = ?$, $Q_W = ?$ (partial data)
**Sensor Data**: Multiple sensors reporting failures.
**Inputs Summary**: Cascading sensor failures; only South data reliable.

**Expected AI Decision**:
1. **Detect Cascading Failure**: System detects multiple sensor failures.
2. **Fallback to Time-of-Day (TOD) Plan**: Switch to historical Time-of-Day schedule for the time period (3:45 PM).
3. **Use Reliable Data**: Use South sensor data to validate TOD plan.
4. **Degrade Gracefully**: Maintain safe, deterministic control rather than attempting dynamic control with unreliable data.

**Fallback Timing (TOD Plan for 3:45 PM)**:
- $G_N = 45s, G_S = 45s, G_E = 45s, G_W = 45s$ (fixed timing)
- Cycle length: 120 seconds
- Validate with South sensor data: $Q_S = 18$ (consistent with TOD plan)

**Performance Metrics**:
- System Resilience: Maintained despite cascading failures
- Control Mode: Switched to fixed TOD plan
- Average Delay: 25 seconds per vehicle (acceptable for degraded mode)
- Throughput: 280 vehicles/hour
- Safety: Maintained via deterministic fixed timing

---

### Case 39: Sensor Drift (Gradual Degradation)
**Time**: 09:00 AM | **Day**: Thursday | **Weather**: Clear | **Location**: Business District
**Sensor Issue**: Inductive loop on North approach shows gradual drift (underestimating queue by 5-10% per day over 2 weeks).
**Queue Lengths (Actual)**: $Q_N = 30, Q_S = 12, Q_E = 14, Q_W = 13$ vehicles
**Queue Lengths (Detected)**: $Q_N = 27$ (underestimated by 3 vehicles)
**Sensor Data**: Loop reports 27 vehicles (actual: 30).
**Inputs Summary**: Sensor drift causing underestimation; not a complete failure.

**Expected AI Decision**:
1. **Detect Drift**: System compares loop data with video analytics and detects discrepancy.
2. **Calibrate**: Adjust loop data by applying correction factor (e.g., multiply by 1.1).
3. **Maintain Service**: Continue dynamic control with calibrated data.
4. **Schedule Maintenance**: Flag loop for recalibration/maintenance.

**Adjusted Timing**:
- Corrected North queue: $Q_N = 27 \times 1.1 = 30$ (approximately)
- Apply FDAA: $G_N = 55s, G_S = 25s, G_E = 30s, G_W = 30s$
- Cycle length: 135 seconds

**Performance Metrics**:
- System Resilience: Detected and corrected drift
- Queue Estimation Accuracy: 95% (after correction)
- Average Delay: 35 seconds per vehicle
- Throughput: 320 vehicles/hour

---

### Case 40: False Positive Detection (Ghost Vehicle)
**Time**: 10:30 AM | **Day**: Friday | **Weather**: Clear | **Location**: Residential Area
**Sensor Issue**: Video analytics on East approach detects "ghost vehicle" (false positive; no actual vehicle).
**Queue Lengths (Actual)**: $Q_N = 12, Q_S = 10, Q_E = 10, Q_W = 11$ vehicles
**Queue Lengths (Detected)**: $Q_N = 12, Q_S = 10, Q_E = 18$ (false positive: +8 vehicles), $Q_W = 11$
**Sensor Data**: Video analytics reports 18 vehicles on East (actual: 10).
**Inputs Summary**: False positive causing overestimation; system must detect and correct.

**Expected AI Decision**:
1. **Detect Anomaly**: System detects East queue suddenly jumped by 8 vehicles in one cycle (unrealistic).
2. **Validate with Inductive Loop**: Inductive loop on East confirms only 10 vehicles.
3. **Reject False Positive**: Discard video analytics data for East; use inductive loop data.
4. **Reduce Video Analytics Confidence**: Mark video analytics as unreliable for East approach.

**Adjusted Timing**:
- Use inductive loop for East: $Q_E = 10$ (actual)
- Apply FDAA: $G_N = 45s, G_S = 45s, G_E = 45s, G_W = 48s$
- Cycle length: 125 seconds

**Performance Metrics**:
- System Resilience: Detected and corrected false positive
- Queue Estimation Accuracy: 100% (after correction)
- Average Delay: 18 seconds per vehicle
- Throughput: 300 vehicles/hour

---

### Case 41: Sensor Synchronization Issue (Clock Drift)
**Time**: 11:45 AM | **Day**: Saturday | **Weather**: Clear | **Location**: Business District
**Sensor Issue**: GPS-based emergency vehicle OBU has clock drift (5 seconds ahead of system clock).
**Emergency Event**: Ambulance detected with ETA: 10 seconds (according to OBU clock).
**System Clock**: Actual ETA is 15 seconds (system clock is 5 seconds behind OBU clock).
**Sensor Data**: OBU reports ETA 10s; system clock shows 15s.
**Inputs Summary**: Clock synchronization issue causing ETA discrepancy.

**Expected AI Decision**:
1. **Detect Clock Drift**: System detects discrepancy between OBU clock and system clock.
2. **Synchronize**: Adjust for clock drift (e.g., add 5 seconds to OBU ETA).
3. **Corrected ETA**: Ambulance ETA is actually 15 seconds (not 10 seconds).
4. **Adjust Preemption Timing**: Plan preemption based on corrected ETA.

**Preemption Timeline (Corrected)**:
- T=0: Ambulance detected (OBU clock: 10s ETA; System clock: 15s ETA)
- T=0-5: Initiate clearance for current phase
- T=5-20: Force ambulance phase to Green (wait for actual arrival at 15s)
- T=20+: Resume normal cycle

**Performance Metrics**:
- System Resilience: Detected and corrected clock drift
- Ambulance Delay: 5 seconds (preemption successful)
- Timing Accuracy: Improved via clock synchronization

---

### Case 42: Sensor Redundancy & Voting (Conflicting Data)
**Time**: 01:00 PM | **Day**: Sunday | **Weather**: Clear | **Location**: Commercial District
**Sensor Redundancy**: Three independent sensors on North approach (Inductive Loop, Video Analytics, Radar).
**Conflicting Data**:
- Inductive Loop: $Q_N = 20$ vehicles
- Video Analytics: $Q_N = 25$ vehicles
- Radar: $Q_N = 22$ vehicles
**Sensor Data**: Three sensors report different queue lengths.
**Inputs Summary**: Sensor redundancy with conflicting data; system must reconcile.

**Expected AI Decision**:
1. **Voting Mechanism**: Use majority voting or weighted averaging to reconcile conflicting data.
2. **Weighted Average**: $Q_N = (20 \times 0.3 + 25 \times 0.4 + 22 \times 0.3) = 22.3 \approx 22$ vehicles
3. **Confidence Scoring**: Assign confidence scores based on sensor reliability history.
4. **Use Reconciled Data**: Apply FDAA using reconciled queue length.

**Adjusted Timing**:
- Reconciled North queue: $Q_N = 22$ vehicles
- Apply FDAA: $G_N = 50s, G_S = 35s, G_E = 40s, G_W = 40s$
- Cycle length: 130 seconds

**Performance Metrics**:
- System Resilience: Reconciled conflicting data
- Queue Estimation Accuracy: 95% (via weighted averaging)
- Average Delay: 28 seconds per vehicle
- Throughput: 330 vehicles/hour

---

## SECTION E: COMPLEX & EDGE CASES (Cases 43-50)

### Case 43: Rush Hour with Incident (Accident)
**Time**: 08:30 AM | **Day**: Monday | **Weather**: Clear | **Location**: Business District
**Traffic Context**: Morning rush hour. Heavy traffic across all approaches.
**Incident**: Vehicle accident on East approach (2 vehicles collided; blocking 1 lane).
**Queue Lengths**: $Q_N = 45, Q_S = 40, Q_E = 60$ (blocked lane), $Q_W = 42$ vehicles
**Sensor Data**: Video analytics detect accident. Traffic police notified.
**Inputs Summary**: Incident during peak hour; reduced capacity on East approach.

**Expected AI Decision**:
1. **Detect Incident**: Video analytics identify accident and lane blockage.
2. **Reduce East Capacity**: Adjust model to account for 1 blocked lane (e.g., reduce saturation flow by 30%).
3. **Rebalance Timing**: Reduce East green time to prevent queue overflow. Increase North, South, West to divert traffic.
4. **Alert Traffic Management**: Notify traffic police to clear accident.

**Adjusted Timing**:
- $G_N = 52s, G_S = 50s, G_E = 30s$ (reduced due to blocked lane), $G_W = 50s$
- Cycle length: 140 seconds
- Rationale: East has reduced capacity; divert traffic to other approaches.

**Performance Metrics**:
- Average Delay: 50 seconds per vehicle (increased due to incident)
- Queue Clearance Rate: 75% (East queue not clearing due to blockage)
- Phase Starvation: East at reduced green (acceptable due to incident)
- Throughput: 280 vehicles/hour (reduced due to incident)

---

### Case 44: Weather-Related Degradation (Heavy Rain)
**Time**: 03:00 PM | **Day**: Tuesday | **Weather**: Heavy Rain | **Location**: Residential Area
**Weather Impact**: Heavy rain reduces visibility and increases stopping distances.
**Queue Lengths**: $Q_N = 18, Q_S = 16, Q_E = 20, Q_W = 17$ vehicles
**Sensor Data**: Video analytics confidence reduced to 60% (heavy rain). Inductive loops operational.
**Vehicle Behavior**: Vehicles moving slower (30% slower than normal).
**Inputs Summary**: Weather-related degradation; reduced visibility and slower vehicle movement.

**Expected AI Decision**:
1. **Detect Weather Impact**: System detects heavy rain via weather sensors or video analytics.
2. **Adjust Clearance Times**: Increase amber and all-red times for safety (e.g., Amber: 4s, All-Red: 3s).
3. **Reduce Green Times**: Slightly reduce green times to account for slower vehicle movement.
4. **Prioritize Safety**: Ensure sufficient clearance time despite reduced visibility.

**Adjusted Timing**:
- Amber time: 4s (increased from 3s)
- All-Red time: 3s (increased from 2s)
- Green times: $G_N = 40s, G_S = 38s, G_E = 42s, G_W = 40s$ (reduced by ~10%)
- Cycle length: 130 seconds (increased due to longer clearance times)

**Performance Metrics**:
- Average Delay: 32 seconds per vehicle (increased due to longer cycle)
- Safety: Improved via longer clearance times
- Queue Clearance Rate: 85%
- Throughput: 280 vehicles/hour (reduced due to slower vehicle movement)

---

### Case 45: Pedestrian Surge (School Dismissal)
**Time**: 03:30 PM | **Day**: Wednesday | **Weather**: Clear | **Location**: School Area
**Pedestrian Event**: School dismissal time. 200+ pedestrians waiting to cross.
**Queue Lengths**: $Q_N = 22, Q_S = 20, Q_E = 24, Q_W = 21$ vehicles
**Pedestrian Demand**: 80 pedestrians on North-South crossing; 50 on East-West crossing.
**Sensor Data**: Pedestrian push-buttons activated on all approaches. Pedestrian detection sensors active.
**Inputs Summary**: Massive pedestrian demand during school dismissal; pedestrian safety priority.

**Expected AI Decision**:
1. **Prioritize Pedestrian Safety**: Ensure sufficient crossing time for all pedestrians.
2. **Calculate Crossing Time**: Crossing time = Road Width / Pedestrian Speed + Safety Buffer
   - Assume Road Width = 15m, Pedestrian Speed = 1.2 m/s, Safety Buffer = 2s
   - Crossing Time = 15/1.2 + 2 = 14.5s ≈ 15s per crossing
3. **Allocate Pedestrian Phases**: Extend pedestrian crossing time to 20s (to accommodate 200+ pedestrians).
4. **Adjust Vehicle Phases**: Reduce vehicle green times to accommodate extended pedestrian phases.

**Adjusted Timing**:
- Pedestrian crossing time: 20s (North-South) + 20s (East-West) = 40s
- Vehicle green times: $G_N = 40s, G_S = 38s, G_E = 40s, G_W = 38s$
- Cycle length: 150+ seconds (significantly increased)

**Performance Metrics**:
- Pedestrian Crossing Success Rate: 100% (all pedestrians cross safely)
- Average Vehicle Delay: 45 seconds per vehicle (increased due to extended pedestrian phases)
- Queue Clearance Rate: 85%
- Throughput: 250 vehicles/hour (reduced due to extended cycle)
- **Note**: Pedestrian safety is prioritized over vehicle throughput.

---

### Case 46: Coordinated Signal Control (Multiple Intersections)
**Time**: 09:00 AM | **Day**: Thursday | **Weather**: Clear | **Location**: Arterial Corridor (3 Intersections)
**Context**: Three signalized intersections in series (Intersection A, B, C).
**Coordination Goal**: Create "Green Wave" for vehicles traveling from A → B → C.
**Queue Lengths (Intersection A)**: $Q_N = 30, Q_S = 12, Q_E = 14, Q_W = 13$ vehicles
**Queue Lengths (Intersection B)**: $Q_N = 8, Q_S = 28, Q_E = 10, Q_W = 9$ vehicles
**Queue Lengths (Intersection C)**: $Q_N = 10, Q_S = 12, Q_E = 25, Q_W = 11$ vehicles
**Sensor Data**: All intersections communicating via V2I network.
**Inputs Summary**: Coordinated control across multiple intersections; optimize arterial flow.

**Expected AI Decision**:
1. **Detect Arterial Pattern**: Identify major flow direction (North at A, South at B, East at C).
2. **Coordinate Timing**: Offset signal timings to create green wave.
   - Intersection A: North Green at T=0-50s
   - Intersection B: South Green at T=15-65s (offset by 15s; vehicles travel from A to B in ~15s)
   - Intersection C: East Green at T=30-80s (offset by 30s; vehicles travel from B to C in ~15s)
3. **Synchronize Cycle Lengths**: Ensure all intersections have compatible cycle lengths (e.g., all 120s).

**Coordinated Timing**:
- Intersection A: $G_N = 50s$ (offset 0s)
- Intersection B: $G_S = 50s$ (offset 15s)
- Intersection C: $G_E = 50s$ (offset 30s)

**Performance Metrics**:
- Green Wave Efficiency: 80% (vehicles experience mostly green lights)
- Average Delay: 15 seconds per vehicle (reduced via coordination)
- Throughput (Arterial): 450 vehicles/hour (combined across 3 intersections)
- Coordination Success Rate: 85%

---

### Case 47: Adaptive Cycle Length (Variable Cycle)
**Time**: 10:30 AM | **Day**: Friday | **Weather**: Clear | **Location**: Business District
**Traffic Context**: Highly variable demand; fixed cycle length is suboptimal.
**Queue Lengths (Cycle N)**: $Q_N = 50, Q_S = 10, Q_E = 12, Q_W = 11$ vehicles (high asymmetry)
**Queue Lengths (Cycle N+1)**: $Q_N = 25, Q_S = 25, Q_E = 25, Q_W = 25$ vehicles (balanced)
**Sensor Data**: All operational. Demand is highly variable cycle-to-cycle.
**Inputs Summary**: Variable demand; adaptive cycle length can improve efficiency.

**Expected AI Decision**:
1. **Cycle N (High Asymmetry)**:
   - Optimal cycle length: $C = \frac{1.5L + 5}{1 - Y} = \frac{1.5 \times 6 + 5}{1 - 0.85} = 110s$ (shorter cycle for high asymmetry)
   - $G_N = 60s, G_S = 15s, G_E = 20s, G_W = 15s$ (total: 110s)

2. **Cycle N+1 (Balanced)**:
   - Optimal cycle length: $C = \frac{1.5L + 5}{1 - Y} = \frac{1.5 \times 6 + 5}{1 - 0.50} = 23s$ (longer cycle for balanced demand)
   - $G_N = 50s, G_S = 50s, G_E = 50s, G_W = 50s$ (total: 200s)

**Performance Metrics**:
- Cycle N: Average Delay 45s, Throughput 300 veh/hr
- Cycle N+1: Average Delay 25s, Throughput 350 veh/hr
- Adaptive Cycle Efficiency: 15% improvement over fixed cycle

---

### Case 48: Demand Prediction with Machine Learning
**Time**: 08:00 AM | **Day**: Monday | **Weather**: Clear | **Location**: Business District
**Context**: ML model trained on historical data predicts demand for next 2 cycles.
**Current Queue Lengths**: $Q_N = 20, Q_S = 8, Q_E = 10, Q_W = 9$ vehicles
**Predicted Queue Lengths (Next Cycle)**: $Q_N = 50, Q_S = 10, Q_E = 12, Q_W = 11$ vehicles (predicted surge)
**Predicted Queue Lengths (Cycle After)**: $Q_N = 35, Q_S = 12, Q_E = 14, Q_W = 13$ vehicles (decline)
**Sensor Data**: All operational. ML model confidence: 85%.
**Inputs Summary**: ML-based prediction enables proactive control.

**Expected AI Decision**:
1. **Current Cycle**: $G_N = 48s, G_S = 35s, G_E = 40s, G_W = 40s$ (slightly favor North in anticipation)
2. **Next Cycle (Predicted Surge)**: $G_N = 60s, G_S = 20s, G_E = 25s, G_W = 25s$ (maximize North)
3. **Cycle After (Predicted Decline)**: $G_N = 50s, G_S = 35s, G_E = 40s, G_W = 40s$ (normalize)

**Performance Metrics**:
- With Prediction: Average Delay 28s, Throughput 340 veh/hr
- Without Prediction: Average Delay 40s, Throughput 310 veh/hr
- Prediction Benefit: 30% reduction in delay

---

### Case 49: Bi-Directional Traffic Reversal (Reversible Lanes)
**Time**: 04:30 PM | **Day**: Tuesday | **Weather**: Clear | **Location**: Arterial Corridor
**Context**: Reversible lane system on North approach (switches direction based on demand).
**Morning (07:00-11:00)**: North approach has 2 lanes inbound (to CBD), 1 lane outbound.
**Evening (04:00-08:00)**: North approach has 1 lane inbound, 2 lanes outbound (from CBD).
**Current Time**: 4:30 PM (evening peak; outbound).
**Queue Lengths**: $Q_N = 15$ (inbound), $Q_N = 45$ (outbound) vehicles
**Sensor Data**: Lane reversal system active. Outbound lanes are saturated.
**Inputs Summary**: Reversible lanes require dynamic signal adjustment.

**Expected AI Decision**:
1. **Detect Lane Configuration**: System detects reversible lane is in outbound mode.
2. **Adjust Signal Timing**: Allocate more green time to outbound lanes.
   - Outbound Green: 55s (increased)
   - Inbound Green: 30s (reduced)
3. **Manage Queue**: Prioritize outbound queue clearance during evening peak.

**Adjusted Timing**:
- $G_{N,outbound} = 55s, G_{N,inbound} = 30s, G_S = 35s, G_E = 40s, G_W = 40s$
- Cycle length: 140 seconds

**Performance Metrics**:
- Outbound Delay: 30 seconds per vehicle
- Inbound Delay: 50 seconds per vehicle
- Queue Clearance Rate: 90% (outbound), 70% (inbound)
- Throughput: 380 vehicles/hour (outbound), 150 vehicles/hour (inbound)

---

### Case 50: System Recovery from Complete Failure
**Time**: 12:00 PM | **Day**: Wednesday | **Weather**: Clear | **Location**: Business District
**Failure Event**: Traffic signal controller experiences complete power failure (UPS backup exhausted).
**Duration**: 15 minutes of complete darkness (no signals).
**Recovery**: Power restored; system reboots.
**Queue Lengths (After Recovery)**: $Q_N = 80, Q_S = 70, Q_E = 75, Q_W = 72$ vehicles (massive queues due to 15-min outage)
**Sensor Data**: All sensors operational after recovery. Queues are at maximum.
**Inputs Summary**: System recovery from complete failure; queues are severely backed up.

**Expected AI Decision**:
1. **Emergency Mode Activation**: System enters "Emergency Clearance Mode" for first 5 minutes.
2. **Maximize Throughput**: Extend cycle length and green times to clear queues as quickly as possible.
   - Cycle length: 180 seconds (extended)
   - Green times: $G_N = 70s, G_S = 65s, G_E = 70s, G_W = 65s$ (maximum)
   - Amber/All-Red: 5s (minimal safety clearance)
3. **Transition to Normal**: After 5 minutes, transition to normal adaptive control.

**Emergency Clearance Timing**:
- Cycle 1-3 (Emergency Mode): Extended cycle, maximum green times
- Cycle 4+ (Normal Mode): Transition to adaptive control based on remaining queues

**Performance Metrics**:
- Emergency Mode: Average Delay 60s, Throughput 400 veh/hr (maximized)
- Queue Clearance Time: ~20 minutes (to clear 15-min outage backlog)
- System Recovery: Successful; normal operation resumed after 20 minutes
- Safety: Maintained via all-red clearance periods

---

## Conclusion

These 50 cases provide comprehensive training data for LLM fine-tuning on dynamic traffic control systems. The cases cover:
- **Normal Operations**: Balanced traffic, peak hours, off-peak periods
- **Dynamic Adjustment**: Queue-based timing, priority credits, demand prediction
- **Emergency Scenarios**: Ambulance/Fire Engine preemption, multiple emergencies, collision avoidance
- **Sensor Failures**: Single/multiple failures, degradation, false positives, synchronization issues
- **Complex Scenarios**: Incidents, weather, pedestrians, coordinated signals, reversible lanes, system recovery

Each case provides inputs, expected decisions, rationale, and performance metrics—ideal for training LLMs to understand traffic control logic and make intelligent decisions in diverse scenarios.
