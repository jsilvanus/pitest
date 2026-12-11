/**
 * Event Sequence Scenarios T1 Test Pack
 *
 * Tests scenario creation, event management, and execution simulation
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import {
  createScenario,
  addScenarioEvent,
  removeScenarioEvent,
  getEventsByTime,
  getEventsByType,
  validateScenario,
  calculateScenarioStats,
  cloneScenario,
  simulateScenarioExecution,
  mergeScenarios,
  calculateCameraMoveTime,
  scenarioToYAML,
} from '../../../pisim/src/scenario-runner.mjs';

const meta = {
  id: 'scenario-runner.t1',
  tier: 't1',
  touches: ['pisim', 'pigateway', 'piswitch'],
  restores: false,
  needsHuman: false,
  description: 'Event sequence scenarios and scenario management',
};
register(meta);

describe('Event Sequence Scenarios (T1)', { skip: !shouldRun(meta) }, () => {
  test('creates basic scenario', () => {
    const scenario = createScenario(
      'talk-show-01',
      'Talk Show Format',
      'Multi-camera talk show with host and guests',
      60000, // 60 seconds
      ['cam-host', 'cam-guest', 'cam-wide'],
      ['mic-host', 'mic-guest']
    );

    assert.strictEqual(scenario.id, 'talk-show-01');
    assert.strictEqual(scenario.name, 'Talk Show Format');
    assert.strictEqual(scenario.duration, 60000);
    assert.strictEqual(scenario.cameras.length, 3);
    assert.strictEqual(scenario.microphones.length, 2);
    assert.strictEqual(scenario.events.length, 0);

    coverage.op('pisim.scenario.creation', meta.id);
  });

  test('adds events to scenario in order', () => {
    const scenario = createScenario('test-scenario', 'Test', 'Test', 30000, [
      'cam-1',
    ], []);

    addScenarioEvent(scenario, 1000, 'camera_move', {
      cameraId: 'cam-1',
      pan: 45,
      tilt: 30,
    });
    addScenarioEvent(scenario, 500, 'audio_switch', {
      microphoneId: 'mic-1',
    });
    addScenarioEvent(scenario, 2000, 'transition', { type: 'fade' });

    // Should be sorted by timestamp
    assert.strictEqual(scenario.events.length, 3);
    assert.strictEqual(scenario.events[0].timestamp, 500);
    assert.strictEqual(scenario.events[1].timestamp, 1000);
    assert.strictEqual(scenario.events[2].timestamp, 2000);

    coverage.op('pisim.scenario.event-management', meta.id);
  });

  test('removes events from scenario', () => {
    const scenario = createScenario('remove-test', 'Test', 'Test', 10000, [
      'cam-1',
    ], []);

    addScenarioEvent(scenario, 1000, 'camera_move', { pan: 45 });
    addScenarioEvent(scenario, 2000, 'camera_move', { pan: 90 });

    assert.strictEqual(scenario.events.length, 2);

    const result = removeScenarioEvent(scenario, 1000, 'camera_move');
    assert.strictEqual(result.success, true);
    assert.strictEqual(scenario.events.length, 1);

    coverage.op('pisim.scenario.event-removal', meta.id);
  });

  test('prevents out-of-range timestamps', () => {
    const scenario = createScenario('range-test', 'Test', 'Test', 10000, [
      'cam-1',
    ], []);

    // Valid timestamp
    let result = addScenarioEvent(scenario, 5000, 'event', {});
    assert.strictEqual(result.success, true);

    // Too late
    result = addScenarioEvent(scenario, 15000, 'event', {});
    assert.strictEqual(result.success, false);
    assert.ok(result.error);

    // Negative
    result = addScenarioEvent(scenario, -1000, 'event', {});
    assert.strictEqual(result.success, false);

    coverage.op('pisim.scenario.timestamp-validation', meta.id);
  });

  test('queries events by time window', () => {
    const scenario = createScenario('query-test', 'Test', 'Test', 30000, [
      'cam-1',
    ], []);

    addScenarioEvent(scenario, 1000, 'event-1', {});
    addScenarioEvent(scenario, 1020, 'event-2', {});
    addScenarioEvent(scenario, 2000, 'event-3', {});

    // Query around timestamp 1010 with 50ms tolerance (default)
    const events = getEventsByTime(scenario, 1010);
    assert.strictEqual(events.length, 2); // 1000 and 1020

    // Query with larger tolerance
    const wideLateEvents = getEventsByTime(scenario, 2000, 100);
    assert.strictEqual(wideLateEvents.length, 1);

    coverage.op('pisim.scenario.time-queries', meta.id);
  });

  test('queries events by type', () => {
    const scenario = createScenario('type-query-test', 'Test', 'Test', 30000, [
      'cam-1',
    ], []);

    addScenarioEvent(scenario, 1000, 'camera_move', {});
    addScenarioEvent(scenario, 2000, 'audio_switch', {});
    addScenarioEvent(scenario, 3000, 'camera_move', {});

    const moves = getEventsByType(scenario, 'camera_move');
    assert.strictEqual(moves.length, 2);

    const switches = getEventsByType(scenario, 'audio_switch');
    assert.strictEqual(switches.length, 1);

    coverage.op('pisim.scenario.type-queries', meta.id);
  });

  test('validates scenario structure', () => {
    const valid = createScenario('valid', 'Valid', 'Valid', 10000, [
      'cam-1',
    ], []);
    addScenarioEvent(valid, 5000, 'event', {});

    const result = validateScenario(valid);
    assert.strictEqual(result.valid, true);
    assert.strictEqual(result.errors.length, 0);

    const invalid = {
      id: '',
      name: 'Invalid',
      duration: 100, // Too short
      cameras: 'not-array',
      events: [],
    };

    const badResult = validateScenario(invalid);
    assert.strictEqual(badResult.valid, false);
    assert.ok(badResult.errors.length > 0);

    coverage.op('pisim.scenario.validation', meta.id);
  });

  test('calculates scenario statistics', () => {
    const scenario = createScenario('stats-test', 'Test', 'Test', 30000, [
      'cam-1',
      'cam-2',
    ], ['mic-1']);

    addScenarioEvent(scenario, 1000, 'camera_move', { cameraId: 'cam-1' });
    addScenarioEvent(scenario, 2000, 'camera_move', { cameraId: 'cam-2' });
    addScenarioEvent(scenario, 3000, 'audio_switch', { microphoneId: 'mic-1' });
    addScenarioEvent(scenario, 4000, 'camera_move', { cameraId: 'cam-1' });

    const stats = calculateScenarioStats(scenario);

    assert.strictEqual(stats.totalEvents, 4);
    assert.strictEqual(stats.totalCameraMoves, 3);
    assert.strictEqual(stats.totalAudioSwitches, 1);
    assert.strictEqual(stats.camerasUsed.length, 2);
    assert.strictEqual(stats.microphonesUsed.length, 1);
    assert.ok(stats.averageEventSpacing > 0);

    coverage.op('pisim.scenario.statistics', meta.id);
  });

  test('clones scenarios with new IDs', () => {
    const original = createScenario('original', 'Original', 'Desc', 30000, [
      'cam-1',
    ], ['mic-1']);
    addScenarioEvent(original, 5000, 'event-1', { data: 'test' });

    const clone = cloneScenario(original, 'clone-01', 'Cloned Scenario');

    assert.strictEqual(clone.id, 'clone-01');
    assert.strictEqual(clone.name, 'Cloned Scenario');
    assert.strictEqual(clone.events.length, 1);
    assert.strictEqual(clone.events[0].params.data, 'test');

    // Verify independence
    addScenarioEvent(clone, 10000, 'new-event', {});
    assert.strictEqual(original.events.length, 1);
    assert.strictEqual(clone.events.length, 2);

    coverage.op('pisim.scenario.cloning', meta.id);
  });

  test('simulates scenario execution', () => {
    const scenario = createScenario('sim-test', 'Test', 'Test', 10000, [
      'cam-1',
    ], []);

    addScenarioEvent(scenario, 1000, 'camera_move', { pan: 45 });
    addScenarioEvent(scenario, 2000, 'camera_move', { pan: 90 });
    addScenarioEvent(scenario, 5000, 'transition', { type: 'fade' });

    const execution = simulateScenarioExecution(scenario, 1); // 1x speed

    assert.strictEqual(execution.events.length, 3);
    assert.strictEqual(execution.events[0].time, 1000);
    assert.strictEqual(execution.events[0].type, 'camera_move');

    // Double speed
    const fastExecution = simulateScenarioExecution(scenario, 2);
    assert.strictEqual(fastExecution.events[0].time, 500); // 1000/2

    coverage.op('pisim.scenario.execution-simulation', meta.id);
  });

  test('merges multiple scenarios', () => {
    const scenario1 = createScenario('s1', 'Scenario 1', 'Desc', 10000, [
      'cam-1',
    ], ['mic-1']);
    addScenarioEvent(scenario1, 2000, 'event-1', {});
    addScenarioEvent(scenario1, 5000, 'event-2', {});

    const scenario2 = createScenario('s2', 'Scenario 2', 'Desc', 15000, [
      'cam-2',
      'cam-3',
    ], ['mic-2']);
    addScenarioEvent(scenario2, 3000, 'event-3', {});
    addScenarioEvent(scenario2, 8000, 'event-4', {});

    const merged = mergeScenarios('merged', 'Merged Scenarios', [
      scenario1,
      scenario2,
    ]);

    assert.strictEqual(merged.id, 'merged');
    assert.strictEqual(merged.events.length, 4);
    assert.strictEqual(merged.duration, 15000); // Max of both
    assert.strictEqual(merged.cameras.length, 3); // Unique cameras
    assert.strictEqual(merged.microphones.length, 2);

    // Check event order preserved
    assert.strictEqual(merged.events[0].timestamp, 2000);
    assert.strictEqual(merged.events[3].timestamp, 8000);

    coverage.op('pisim.scenario.merging', meta.id);
  });

  test('calculates camera move time', () => {
    const scenario = createScenario('move-time', 'Test', 'Test', 30000, [
      'cam-1',
    ], []);

    addScenarioEvent(scenario, 2000, 'camera_move', { pan: 90, tilt: 45 });
    addScenarioEvent(scenario, 5000, 'camera_move', { pan: 180 });

    const time = calculateCameraMoveTime(scenario, 0);
    assert.ok(time > 0);
    assert.ok(time < 10000); // Should be reasonable

    coverage.op('pisim.scenario.move-time-calc', meta.id);
  });

  test('exports scenario to YAML', () => {
    const scenario = createScenario('yaml-test', 'YAML Test', 'Test desc', 10000, [
      'cam-1',
    ], ['mic-1']);
    addScenarioEvent(scenario, 1000, 'camera_move', { pan: 45, tilt: 30 });

    const yaml = scenarioToYAML(scenario);

    assert.ok(yaml.includes('id: yaml-test'));
    assert.ok(yaml.includes('name: YAML Test'));
    assert.ok(yaml.includes('cameras:'));
    assert.ok(yaml.includes('- cam-1'));
    assert.ok(yaml.includes('events:'));
    assert.ok(yaml.includes('type: camera_move'));

    coverage.op('pisim.scenario.yaml-export', meta.id);
  });

  test('event sequences support realistic scenarios', () => {
    // Talk show scenario
    const talkShow = createScenario(
      'talk-show-01',
      'Evening Talk Show',
      'Multi-camera talk show with host and guests',
      300000, // 5 minutes
      ['cam-host', 'cam-guest-1', 'cam-guest-2', 'cam-wide', 'cam-reaction'],
      ['mic-host', 'mic-guest-1', 'mic-guest-2', 'mic-ambient']
    );

    // Opening: wide shot
    addScenarioEvent(talkShow, 0, 'camera_move', {
      cameraId: 'cam-wide',
      pan: 0,
      tilt: 0,
    });

    // Transition to host
    addScenarioEvent(talkShow, 5000, 'transition', { type: 'fade' });
    addScenarioEvent(talkShow, 5000, 'camera_move', {
      cameraId: 'cam-host',
      pan: 0,
      tilt: 0,
    });
    addScenarioEvent(talkShow, 5000, 'audio_switch', {
      microphoneId: 'mic-host',
    });

    // Guest 1 enters
    addScenarioEvent(talkShow, 15000, 'camera_move', {
      cameraId: 'cam-guest-1',
      pan: 30,
      tilt: 0,
    });
    addScenarioEvent(talkShow, 15000, 'audio_switch', {
      microphoneId: 'mic-guest-1',
    });

    // Guest 2 enters
    addScenarioEvent(talkShow, 60000, 'camera_move', {
      cameraId: 'cam-guest-2',
      pan: -30,
      tilt: 0,
    });

    // Verify statistics
    const stats = calculateScenarioStats(talkShow);
    assert.strictEqual(stats.totalEvents, 7);
    assert.ok(stats.totalCameraMoves >= 4);
    assert.ok(stats.totalAudioSwitches >= 2);

    // Validate
    const validation = validateScenario(talkShow);
    assert.strictEqual(validation.valid, true);

    // Simulate
    const execution = simulateScenarioExecution(talkShow, 1);
    assert.strictEqual(execution.events.length, 7);

    coverage.manifest('service', 'pisim', meta.id);
  });
});
