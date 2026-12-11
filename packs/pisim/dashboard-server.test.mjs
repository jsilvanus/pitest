/**
 * Dashboard Server T1 Test Pack
 *
 * Tests web dashboard server, HTTP API, and WebSocket communication
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import { DashboardServer } from '../../../pisim/src/dashboard-server.mjs';

const meta = {
  id: 'dashboard.server.t1',
  tier: 't1',
  touches: ['pisim', 'pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Dashboard web server and API',
};
register(meta);

describe('Dashboard Server (T1)', { skip: !shouldRun(meta) }, () => {
  let server;

  test('creates dashboard server with defaults', () => {
    server = new DashboardServer();

    assert.ok(server);
    assert.strictEqual(server.port, 3200);
    assert.strictEqual(server.host, 'localhost');
    assert.strictEqual(server.enableWebSocket, true);

    coverage.op('pisim.dashboard.creation', meta.id);
  });

  test('initializes simulation state', () => {
    server = new DashboardServer();
    const state = server.getState();

    assert.strictEqual(state.status, 'idle');
    assert.strictEqual(state.progress, 0);
    assert.strictEqual(state.currentVenue, null);
    assert.strictEqual(state.currentScenario, null);
    assert.ok(Array.isArray(state.events));
    assert.ok(Array.isArray(state.cameras));

    coverage.op('pisim.dashboard.state-init', meta.id);
  });

  test('updates simulation state', () => {
    server = new DashboardServer();

    server.updateState({
      status: 'running',
      progress: 50,
      currentVenue: 'Studio 1',
      currentScenario: 'Talk Show',
    });

    const state = server.getState();
    assert.strictEqual(state.status, 'running');
    assert.strictEqual(state.progress, 50);
    assert.strictEqual(state.currentVenue, 'Studio 1');
    assert.strictEqual(state.currentScenario, 'Talk Show');

    coverage.op('pisim.dashboard.state-update', meta.id);
  });

  test('manages progress updates', () => {
    server = new DashboardServer();

    server.setProgress(0);
    assert.strictEqual(server.getState().progress, 0);

    server.setProgress(50);
    assert.strictEqual(server.getState().progress, 50);

    server.setProgress(100);
    assert.strictEqual(server.getState().progress, 100);

    // Clamp out of range
    server.setProgress(150);
    assert.strictEqual(server.getState().progress, 100);

    server.setProgress(-10);
    assert.strictEqual(server.getState().progress, 0);

    coverage.op('pisim.dashboard.progress', meta.id);
  });

  test('manages event log', () => {
    server = new DashboardServer();

    server.addEvent({
      type: 'camera_move',
      timestamp: 1000,
      camera: 'cam-1',
    });

    server.addEvent({
      type: 'audio_switch',
      timestamp: 2000,
      microphone: 'mic-1',
    });

    const state = server.getState();
    assert.strictEqual(state.events.length, 2);
    assert.strictEqual(state.events[0].type, 'camera_move');
    assert.strictEqual(state.events[1].type, 'audio_switch');

    coverage.op('pisim.dashboard.event-log', meta.id);
  });

  test('server starts and stops gracefully', async () => {
    server = new DashboardServer({ port: 3201 });

    await server.start();
    assert.ok(server.server, 'Server should be running');

    await server.stop();
    assert.ok(true, 'Server stopped without error');

    coverage.op('pisim.dashboard.lifecycle', meta.id);
  });

  test('handles multiple state updates', () => {
    server = new DashboardServer();

    for (let i = 0; i <= 100; i += 10) {
      server.setProgress(i);
      assert.strictEqual(server.getState().progress, i);
    }

    assert.ok(true, 'Multiple updates handled');

    coverage.op('pisim.dashboard.multi-update', meta.id);
  });

  test('server accepts custom configuration', () => {
    server = new DashboardServer({
      port: 3300,
      host: '0.0.0.0',
      enableWebSocket: false,
    });

    assert.strictEqual(server.port, 3300);
    assert.strictEqual(server.host, '0.0.0.0');
    assert.strictEqual(server.enableWebSocket, false);

    coverage.op('pisim.dashboard.config', meta.id);
  });

  test('manages venue and scenario context', () => {
    server = new DashboardServer();

    server.updateState({
      currentVenue: 'Broadway Studio 1',
      currentScenario: 'Talk Show',
      cameras: [
        { id: 'cam-host', x: 0, y: 1000 },
        { id: 'cam-guest', x: 2000, y: 500 },
        { id: 'cam-wide', x: -1500, y: 800 },
      ],
      microphones: [
        { id: 'mic-host', active: true },
        { id: 'mic-guest', active: false },
      ],
    });

    const state = server.getState();
    assert.strictEqual(state.currentVenue, 'Broadway Studio 1');
    assert.strictEqual(state.currentScenario, 'Talk Show');
    assert.strictEqual(state.cameras.length, 3);
    assert.strictEqual(state.microphones.length, 2);

    coverage.op('pisim.dashboard.venue-context', meta.id);
  });

  test('simulates scenario playback states', () => {
    server = new DashboardServer();

    // Idle state
    assert.strictEqual(server.getState().status, 'idle');

    // Load scenario
    server.updateState({
      status: 'ready',
      currentScenario: 'Concert',
      progress: 0,
    });
    assert.strictEqual(server.getState().status, 'ready');

    // Playing
    server.updateState({ status: 'running', progress: 25 });
    assert.strictEqual(server.getState().status, 'running');
    assert.strictEqual(server.getState().progress, 25);

    // Paused
    server.updateState({ status: 'paused' });
    assert.strictEqual(server.getState().status, 'paused');

    // Resume
    server.updateState({ status: 'running', progress: 75 });
    assert.strictEqual(server.getState().status, 'running');

    // Complete
    server.updateState({ status: 'idle', progress: 100 });
    assert.strictEqual(server.getState().progress, 100);

    coverage.op('pisim.dashboard.playback-states', meta.id);
  });

  test('dashboard server supports realistic workflow', async () => {
    server = new DashboardServer({ port: 3202 });

    // Start server
    await server.start();

    // Load venue and scenario
    server.updateState({
      currentVenue: 'Studio 1',
      currentScenario: 'Talk Show',
      cameras: [
        { id: 'cam-host', x: 100, y: 150 },
        { id: 'cam-guest', x: 300, y: 150 },
      ],
    });

    // Start playback
    server.updateState({ status: 'running' });

    // Simulate events during playback
    for (let i = 0; i <= 100; i += 10) {
      server.setProgress(i);

      if (i === 25) {
        server.addEvent({ type: 'camera_move', cameraId: 'cam-host' });
      }
      if (i === 50) {
        server.addEvent({ type: 'audio_switch', microphoneId: 'mic-guest' });
      }
      if (i === 75) {
        server.addEvent({ type: 'transition', type: 'fade' });
      }
    }

    // Verify final state
    const state = server.getState();
    assert.strictEqual(state.progress, 100);
    assert.strictEqual(state.status, 'running');
    assert.ok(state.events.length > 0);

    // Stop server
    await server.stop();

    coverage.manifest('service', 'pisim', meta.id);
  });
});
