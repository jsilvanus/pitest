/**
 * Scenario Playback Engine T2 Test Pack
 *
 * Tests frame-by-frame playback, camera animations, event triggering,
 * and dashboard integration.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import { DashboardServer } from '../../../pisim/src/dashboard-server.mjs';
import { ScenarioPlaybackEngine, PlaybackController } from '../../../pisim/src/playback-engine.mjs';

const meta = {
  id: 'playback.engine.t2',
  tier: 't2',
  touches: ['pisim', 'pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Scenario playback and camera animation',
};
register(meta);

describe('Scenario Playback Engine (T2)', { skip: !shouldRun(meta) }, () => {
  let dashboardServer;
  let engine;

  test('creates playback engine', () => {
    dashboardServer = new DashboardServer();
    engine = new ScenarioPlaybackEngine(dashboardServer);

    assert.ok(engine);
    assert.strictEqual(engine.isPlaying, false);
    assert.strictEqual(engine.currentTime, 0);
    assert.strictEqual(engine.scenarioDuration, 0);
    assert.strictEqual(engine.frameRate, 30);

    coverage.op('pisim.playback.creation', meta.id);
  });

  test('parses scenario records', () => {
    engine = new ScenarioPlaybackEngine();

    const records = [
      {
        at: 1000,
        type: 'camera_move',
        label: 'Pan left',
        data: {
          cameraId: 'cam-1',
          pan: 45,
          tilt: 0,
          zoom: 1,
        },
      },
      {
        at: 2000,
        type: 'camera_move',
        label: 'Zoom in',
        data: {
          cameraId: 'cam-1',
          pan: 45,
          tilt: 0,
          zoom: 3,
        },
      },
      {
        at: 3000,
        type: 'audio_switch',
        label: 'Switch mic',
        data: {
          microphoneId: 'mic-1',
        },
      },
    ];

    engine.parseScenarioRecords(records);

    assert.strictEqual(engine.scenarioDuration, 3000);
    assert.strictEqual(engine.events.length, 3);
    assert.ok(engine.cameras['cam-1']);
    assert.strictEqual(engine.cameras['cam-1'].frames.length, 2);

    coverage.op('pisim.playback.parsing', meta.id);
  });

  test('manages camera frames', () => {
    engine = new ScenarioPlaybackEngine();

    engine.addCameraFrame({
      timestamp: 1000,
      cameraId: 'cam-host',
      pan: 0,
      tilt: 0,
      zoom: 1,
      focus: 0,
    });

    engine.addCameraFrame({
      timestamp: 2000,
      cameraId: 'cam-host',
      pan: 90,
      tilt: 0,
      zoom: 2,
      focus: 0,
    });

    assert.strictEqual(engine.cameras['cam-host'].frames.length, 2);
    assert.strictEqual(engine.cameras['cam-host'].frames[0].timestamp, 1000);
    assert.strictEqual(engine.cameras['cam-host'].frames[1].timestamp, 2000);

    coverage.op('pisim.playback.camera-frames', meta.id);
  });

  test('finds camera frame at time', () => {
    engine = new ScenarioPlaybackEngine();

    engine.addCameraFrame({
      timestamp: 1000,
      cameraId: 'cam-1',
      pan: 0,
      tilt: 0,
      zoom: 1,
      focus: 0,
    });

    engine.addCameraFrame({
      timestamp: 3000,
      cameraId: 'cam-1',
      pan: 90,
      tilt: 0,
      zoom: 2,
      focus: 0,
    });

    // Before first frame
    let frame = engine.getCameraFrameAtTime('cam-1', 500);
    assert.strictEqual(frame.timestamp, 1000);

    // Between frames
    frame = engine.getCameraFrameAtTime('cam-1', 2000);
    assert.strictEqual(frame.timestamp, 1000);

    // At second frame
    frame = engine.getCameraFrameAtTime('cam-1', 3000);
    assert.strictEqual(frame.timestamp, 3000);

    // After all frames
    frame = engine.getCameraFrameAtTime('cam-1', 5000);
    assert.strictEqual(frame.timestamp, 3000);

    coverage.op('pisim.playback.frame-lookup', meta.id);
  });

  test('interpolates camera values', () => {
    engine = new ScenarioPlaybackEngine();

    // Test linear interpolation
    let value = engine.interpolate(0, 100, 0);
    assert.strictEqual(value, 0);

    value = engine.interpolate(0, 100, 0.5);
    assert.strictEqual(value, 50);

    value = engine.interpolate(0, 100, 1);
    assert.strictEqual(value, 100);

    // Test negative values
    value = engine.interpolate(-50, 50, 0.5);
    assert.strictEqual(value, 0);

    // Test decimal values
    value = engine.interpolate(1.5, 2.5, 0.5);
    assert.strictEqual(value, 2);

    coverage.op('pisim.playback.interpolation', meta.id);
  });

  test('manages playback state transitions', () => {
    engine = new ScenarioPlaybackEngine();

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
      { at: 2000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
    ];
    engine.parseScenarioRecords(records);

    // Initial state
    assert.strictEqual(engine.isPlaying, false);

    // Start
    engine.start();
    assert.strictEqual(engine.isPlaying, true);
    assert.strictEqual(engine.currentTime, 0);

    // Pause
    engine.pause();
    assert.strictEqual(engine.isPlaying, false);

    // Resume
    engine.resume();
    assert.strictEqual(engine.isPlaying, true);

    // Stop
    engine.stop();
    assert.strictEqual(engine.isPlaying, false);
    assert.strictEqual(engine.currentTime, 0);

    coverage.op('pisim.playback.state-transitions', meta.id);
  });

  test('seeks to specific time', () => {
    engine = new ScenarioPlaybackEngine();

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
      { at: 5000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
    ];
    engine.parseScenarioRecords(records);

    engine.seek(2500);
    assert.strictEqual(engine.currentTime, 2500);

    engine.seek(5000);
    assert.strictEqual(engine.currentTime, 5000);

    // Clamp to scenario duration
    engine.seek(10000);
    assert.strictEqual(engine.currentTime, 5000);

    // Clamp negative
    engine.seek(-500);
    assert.strictEqual(engine.currentTime, 0);

    coverage.op('pisim.playback.seeking', meta.id);
  });

  test('integrates with dashboard server', () => {
    dashboardServer = new DashboardServer();
    engine = new ScenarioPlaybackEngine(dashboardServer);

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
    ];
    engine.parseScenarioRecords(records);

    // Start should update dashboard
    engine.start();
    let state = dashboardServer.getState();
    assert.strictEqual(state.status, 'running');

    // Pause should update dashboard
    engine.pause();
    state = dashboardServer.getState();
    assert.strictEqual(state.status, 'paused');

    // Stop should update dashboard
    engine.stop();
    state = dashboardServer.getState();
    assert.strictEqual(state.status, 'idle');

    coverage.op('pisim.playback.dashboard-integration', meta.id);
  });

  test('tracks animation state', () => {
    engine = new ScenarioPlaybackEngine();

    const targetFrame = {
      timestamp: 2000,
      cameraId: 'cam-1',
      pan: 90,
      tilt: 0,
      zoom: 2,
      focus: 0,
    };

    engine.startAnimation('cam-1', targetFrame);

    const animation = engine.animations.get('cam-1');
    assert.ok(animation);
    assert.strictEqual(animation.to.pan, 90);
    assert.ok(animation.duration > 0);
    // Default duration is 1000ms, clamped to [300, 2000]
    assert.strictEqual(animation.duration, Math.max(1000, 300));

    coverage.op('pisim.playback.animations', meta.id);
  });

  test('gets playback state', () => {
    engine = new ScenarioPlaybackEngine();

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
      { at: 2000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
      { at: 3000, type: 'camera_move', data: { cameraId: 'cam-2', pan: 180 } },
    ];
    engine.parseScenarioRecords(records);

    engine.seek(1500);

    const state = engine.getState();
    assert.strictEqual(state.isPlaying, false);
    assert.strictEqual(state.currentTime, 1500);
    assert.strictEqual(state.scenarioDuration, 3000);
    assert.strictEqual(state.progress, 50);
    assert.strictEqual(state.cameraCount, 2);
    assert.strictEqual(state.eventCount, 3);

    coverage.op('pisim.playback.state-reporting', meta.id);
  });

  test('resets engine', () => {
    engine = new ScenarioPlaybackEngine();

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
      { at: 2000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
    ];
    engine.parseScenarioRecords(records);

    engine.start();
    engine.seek(1500);

    assert.ok(engine.scenarioDuration > 0);
    assert.ok(Object.keys(engine.cameras).length > 0);

    engine.reset();

    assert.strictEqual(engine.scenarioDuration, 0);
    assert.strictEqual(Object.keys(engine.cameras).length, 0);
    assert.strictEqual(engine.events.length, 0);
    assert.strictEqual(engine.currentTime, 0);
    assert.strictEqual(engine.isPlaying, false);

    coverage.op('pisim.playback.reset', meta.id);
  });

  test('playback controller loads scenario', () => {
    dashboardServer = new DashboardServer();
    const controller = new PlaybackController(dashboardServer);

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
    ];

    controller.loadScenarioData(records);

    const state = controller.getState();
    assert.strictEqual(state.scenarioDuration, 1000);

    coverage.op('pisim.playback.controller', meta.id);
  });

  test('playback controller manages playback', () => {
    dashboardServer = new DashboardServer();
    const controller = new PlaybackController(dashboardServer);

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
      { at: 2000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
    ];
    controller.loadScenarioData(records);

    controller.play();
    assert.strictEqual(controller.getEngine().isPlaying, true);

    controller.pause();
    assert.strictEqual(controller.getEngine().isPlaying, false);

    controller.resume();
    assert.strictEqual(controller.getEngine().isPlaying, true);

    controller.stop();
    assert.strictEqual(controller.getEngine().isPlaying, false);

    controller.seek(1500);
    assert.strictEqual(controller.getEngine().currentTime, 1500);

    coverage.op('pisim.playback.controller-ops', meta.id);
  });

  test('handles multiple cameras', () => {
    engine = new ScenarioPlaybackEngine();

    const records = [
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-host', pan: 0 } },
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-guest', pan: 180 } },
      { at: 2000, type: 'camera_move', data: { cameraId: 'cam-wide', pan: 90 } },
      { at: 2000, type: 'camera_move', data: { cameraId: 'cam-host', pan: 45 } },
    ];
    engine.parseScenarioRecords(records);

    assert.strictEqual(Object.keys(engine.cameras).length, 3);
    assert.strictEqual(engine.cameras['cam-host'].frames.length, 2);
    assert.strictEqual(engine.cameras['cam-guest'].frames.length, 1);
    assert.strictEqual(engine.cameras['cam-wide'].frames.length, 1);

    coverage.op('pisim.playback.multi-camera', meta.id);
  });

  test('simulates realistic broadcast scenario', () => {
    dashboardServer = new DashboardServer();
    const controller = new PlaybackController(dashboardServer);

    // Simulate a talk show scenario
    const records = [
      {
        at: 0,
        type: 'camera_move',
        label: 'Start on host',
        data: { cameraId: 'cam-host', pan: 0, tilt: 0, zoom: 1 },
      },
      {
        at: 5000,
        type: 'camera_move',
        label: 'Pan to guest',
        data: { cameraId: 'cam-host', pan: 90, tilt: 0, zoom: 1 },
      },
      {
        at: 5000,
        type: 'camera_move',
        label: 'Start on guest',
        data: { cameraId: 'cam-guest', pan: 0, tilt: 0, zoom: 1 },
      },
      {
        at: 10000,
        type: 'camera_move',
        label: 'Zoom in on host',
        data: { cameraId: 'cam-host', pan: 45, tilt: 0, zoom: 2 },
      },
      {
        at: 15000,
        type: 'audio_switch',
        label: 'Switch to guest mic',
        data: { microphoneId: 'mic-guest' },
      },
      {
        at: 20000,
        type: 'camera_move',
        label: 'Wide shot',
        data: { cameraId: 'cam-wide', pan: 90, tilt: -15, zoom: 0.5 },
      },
    ];

    controller.loadScenarioData(records);

    const initialState = controller.getState();
    // The first record has at: 0, so it's counted, plus the other 5 = 6 events total
    assert.strictEqual(initialState.cameraCount, 3);
    // 6 records should produce 6 events (including the one at time 0)
    assert.strictEqual(initialState.eventCount, records.length);
    assert.strictEqual(initialState.scenarioDuration, 20000);

    controller.play();
    controller.seek(10000);

    const midState = controller.getState();
    assert.strictEqual(midState.progress, 50);

    controller.stop();

    const finalState = controller.getState();
    assert.strictEqual(finalState.isPlaying, false);
    assert.strictEqual(finalState.currentTime, 0);

    coverage.manifest('service', 'pisim', meta.id);
  });
});
