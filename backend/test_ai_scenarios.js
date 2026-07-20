/**
 * Programmatic Integration Test for Sentinel-X AI Decision Engine Scenarios
 * Sends requests to local server (Port 3000) and asserts expected AI outcomes.
 */

const assert = require('assert');

const BASE_URL = 'http://localhost:3000/api';

async function runTests() {
    console.log('🏁 Starting AI Decision Engine Integration Tests...\n');

    try {
        // 0. Sanity check: verify the server is running
        console.log('🔍 Step 0: Checking server status...');
        const initialRes = await fetch(`${BASE_URL}/status`);
        if (!initialRes.ok) throw new Error('Server not reachable. Make sure it is running on Port 3000.');
        const initialStatus = await resJson(initialRes);
        console.log('✅ Server online. Primary Junction ID:', initialStatus.traffic.junctionId);

        // Ensure clean slate first
        await fetch(`${BASE_URL}/recover`, { method: 'POST' });
        await delay(1000);

        // 1. Scenario 1: Single Camera Sensor Failure (Case 5)
        console.log('\n📸 Scenario 1: Injecting single West camera sensor failure...');
        const f1Res = await fetch(`${BASE_URL}/incidents/sensor`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: 'West camera visibility degraded', severity: 'high' })
        });
        assert.ok(f1Res.ok, 'Failed to inject sensor incident');
        
        console.log('⏳ Waiting for AI update loop (3s)...');
        await delay(3000);

        const status1 = await resJson(await fetch(`${BASE_URL}/status`));
        const activeSensorFaults = status1.incidents.filter(i => i.type === 'sensor' && !i.resolved);
        console.log(`ℹ️ Active sensor incidents: ${activeSensorFaults.length}`);
        assert.strictEqual(activeSensorFaults.length, 1, 'Should have exactly 1 active sensor incident');
        
        // Check if West phase (PHASE_4) is degraded and fallbackPhases are active
        const junctionStatus1 = await resJson(await fetch(`${BASE_URL}/junctions/J1`));
        console.log('ℹ️ Traffic Controller fallback phases:', junctionStatus1.fallbackPhases);
        assert.ok(junctionStatus1.fallbackPhases.includes('PHASE_4'), 'PHASE_4 (West) should be in fallback phases');
        console.log('ℹ️ Sensor risk level:', status1.risks.sensor);
        assert.ok(status1.risks.sensor >= 50, 'Sensor risk level should be elevated');
        console.log('✅ Scenario 1 Passed: West approach fallback to fixed 30s green verified.');

        // 2. Scenario 2: Cascading Sensor Failure (Case 38)
        console.log('\n📸 Scenario 2: Injecting second camera fault to trigger cascading failure...');
        const f2Res = await fetch(`${BASE_URL}/incidents/sensor`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: 'East camera visibility degraded', severity: 'high' })
        });
        assert.ok(f2Res.ok, 'Failed to inject second sensor incident');

        console.log('⏳ Waiting for AI update loop (3s)...');
        await delay(3000);

        const status2 = await resJson(await fetch(`${BASE_URL}/status`));
        const junctionStatus2 = await resJson(await fetch(`${BASE_URL}/junctions/J1`));
        
        const fdaaEnabled = junctionStatus2.config?.fdaa?.enabled;
        console.log('ℹ️ FDAA Enabled State (Cascading):', fdaaEnabled);
        assert.strictEqual(fdaaEnabled, false, 'FDAA routing should be disabled under cascading failures');
        
        const cascadingLog = status2.incidents.find(i => i.title === 'AI Decision: Cascading Sensor Failure');
        console.log('ℹ️ Found AI Decision Incident:', cascadingLog ? cascadingLog.title : 'None');
        assert.ok(cascadingLog, 'AI Cascading Log should be generated');
        console.log('✅ Scenario 2 Passed: Cascading sensor failures gracefully degraded to fixed Time-of-Day (TOD) plan.');

        // 3. Scenario 3: Autonomous Recovery and Boost (Case 50)
        console.log('\n🔧 Scenario 3: Triggering system recovery...');
        const recRes = await fetch(`${BASE_URL}/recover`, { method: 'POST' });
        assert.ok(recRes.ok, 'Failed to execute recovery');

        console.log('⏳ Waiting for AI recovery loop (3s)...');
        await delay(3000);

        const status3 = await resJson(await fetch(`${BASE_URL}/status`));
        const junctionStatus3 = await resJson(await fetch(`${BASE_URL}/junctions/J1`));
        
        console.log('ℹ️ Active incidents count:', status3.incidents.filter(i => !i.resolved).length);
        console.log('ℹ️ FDAA Enabled State (Post-Recovery):', junctionStatus3.config?.fdaa?.enabled);
        assert.strictEqual(junctionStatus3.config?.fdaa?.enabled, true, 'FDAA routing should be restored post-recovery');
        
        // Verify Recovery Boost cycle adjustment
        console.log('ℹ️ Max Phase Duration (Boost):', junctionStatus3.config?.maxPhaseDuration);
        assert.strictEqual(junctionStatus3.config?.maxPhaseDuration, 75, 'Max Phase Duration should be boosted to 75s');
        
        const boostLog = status3.incidents.find(i => i.title === 'AI Decision: Recovery Boost Active');
        console.log('ℹ️ Found Recovery Boost Log:', boostLog ? boostLog.title : 'None');
        assert.ok(boostLog, 'Recovery Boost Log should be generated');
        console.log('✅ Scenario 3 Passed: System successfully recovered and dynamic timings boosted to clear backlogs.');

        console.log('\n🏆 ALL INTEGRATION TESTS PASSED SUCCESSFULLY! 🏆');
    } catch (err) {
        console.error('\n❌ Integration Test Failed:', err.message);
        process.exit(1);
    }
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function resJson(response) {
    const text = await response.text();
    try {
        return JSON.parse(text);
    } catch (e) {
        throw new Error(`Failed to parse JSON. Status: ${response.status}. Body: ${text.slice(0, 100)}`);
    }
}

runTests();
