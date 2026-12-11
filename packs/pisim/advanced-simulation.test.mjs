/**
 * Phase P8 (Advanced Simulation Features) - Comprehensive Test Suite
 *
 * Tests scenario recording, editing, optimization, batch playback,
 * and advanced analytics with end-to-end workflows.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import { ScenarioRecorder, RecordingManager } from '../../../pisim/src/scenario-recorder.mjs';
import { ScenarioEditor } from '../../../pisim/src/scenario-editor.mjs';
import { ScenarioOptimizer } from '../../../pisim/src/scenario-optimizer.mjs';
import { BatchScenarioPlayer, AnalyticsEngine } from '../../../pisim/src/advanced-analytics.mjs';

const meta = {
  id: 'advanced.simulation.p8',
  tier: 't3',
  touches: ['pisim'],
  restores: false,
  needsHuman: false,
  description: 'Advanced simulation features: recording, editing, optimization, batch playback, analytics',
};
register(meta);

describe('Scenario Recorder (P8.1)', { skip: !shouldRun(meta) }, () => {
  test('creates scenario recorder', () => {
    const recorder = new ScenarioRecorder({ venueName: 'Studio 1' });

    assert.ok(recorder);
    assert.strictEqual(recorder.isRecording, false);
    assert.strictEqual(recorder.events.length, 0);
    assert.strictEqual(recorder.venueName, 'Studio 1');

    coverage.op('pisim.p8.recorder.creation', meta.id);
  });

  test('records camera movements', () => {
    const recorder = new ScenarioRecorder();

    recorder.start();
    recorder.recordCameraMove('cam-1', { pan: 45, tilt: 0, zoom: 2 });
    recorder.recordCameraMove('cam-1', { pan: 90, tilt: 15, zoom: 3 });
    recorder.stop();

    assert.strictEqual(recorder.events.length, 2);
    assert.strictEqual(recorder.events[0].type, 'camera_move');
    assert.strictEqual(recorder.events[0].data.cameraId, 'cam-1');

    coverage.op('pisim.p8.recorder.camera', meta.id);
  });

  test('records audio events', () => {
    const recorder = new ScenarioRecorder();

    recorder.start();
    recorder.recordAudioEvent('mic-1', 'mute');
    recorder.recordAudioEvent('mic-2', 'unmute');
    recorder.stop();

    assert.strictEqual(recorder.events.length, 2);
    assert.strictEqual(recorder.events[0].type, 'audio_switch');
    assert.strictEqual(recorder.events[0].data.action, 'mute');

    coverage.op('pisim.p8.recorder.audio', meta.id);
  });

  test('records transitions', () => {
    const recorder = new ScenarioRecorder();

    recorder.start();
    recorder.recordTransition('fade', 500);
    recorder.recordTransition('cut', 0);
    recorder.stop();

    assert.strictEqual(recorder.events.length, 2);
    assert.strictEqual(recorder.events[0].type, 'transition');
    assert.strictEqual(recorder.events[0].data.transitionType, 'fade');

    coverage.op('pisim.p8.recorder.transitions', meta.id);
  });

  test('exports as JSONL', () => {
    const recorder = new ScenarioRecorder();

    recorder.start();
    recorder.recordCameraMove('cam-1', { pan: 45 });
    recorder.recordAudioEvent('mic-1', 'mute');
    recorder.stop();

    const jsonl = recorder.exportAsJsonL();

    assert.ok(jsonl.includes('"type":"camera_move"'));
    assert.ok(jsonl.includes('"type":"audio_switch"'));

    coverage.op('pisim.p8.recorder.export', meta.id);
  });

  test('manages multiple recordings', () => {
    const manager = new RecordingManager();

    const rec1 = manager.createRecording('scenario-1');
    const rec2 = manager.createRecording('scenario-2');

    rec1.start();
    rec1.recordCameraMove('cam-1', { pan: 45 });
    rec1.stop();

    rec2.start();
    rec2.recordAudioEvent('mic-1', 'mute');
    rec2.stop();

    const list = manager.listRecordings();

    assert.strictEqual(list.length, 2);
    assert.ok(list.some((r) => r.name === 'scenario-1'));

    coverage.op('pisim.p8.recorder.manager', meta.id);
  });

  test('merges recordings', () => {
    const manager = new RecordingManager();

    const rec1 = manager.createRecording('scenario-1');
    rec1.start();
    rec1.recordCameraMove('cam-1', { pan: 45 });
    rec1.recordCameraMove('cam-1', { pan: 90 });
    rec1.stop();

    const rec2 = manager.createRecording('scenario-2');
    rec2.start();
    rec2.recordAudioEvent('mic-1', 'mute');
    rec2.stop();

    const merged = manager.mergeRecordings(['scenario-1', 'scenario-2'], 'merged');

    assert.ok(merged);
    assert.ok(merged.events.length >= 3);

    coverage.op('pisim.p8.recorder.merge', meta.id);
  });

  test('gets recording statistics', () => {
    const manager = new RecordingManager();

    const rec = manager.createRecording('scenario-1');
    rec.start();
    rec.recordCameraMove('cam-1', { pan: 45 });
    rec.recordAudioEvent('mic-1', 'mute');
    rec.recordCameraMove('cam-2', { pan: 90 });
    rec.stop();

    const stats = manager.getRecordingStats('scenario-1');

    assert.ok(stats);
    assert.strictEqual(stats.eventCount, 3);
    assert.ok(stats.eventTypes.camera_move === 2);
    assert.ok(stats.eventTypes.audio_switch === 1);

    coverage.op('pisim.p8.recorder.stats', meta.id);
  });
});

describe('Scenario Editor (P8.2)', { skip: !shouldRun(meta) }, () => {
  test('creates scenario editor', () => {
    const events = [
      { at: 0, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } },
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
    ];

    const editor = new ScenarioEditor(events);

    assert.ok(editor);
    assert.strictEqual(editor.events.length, 2);

    coverage.op('pisim.p8.editor.creation', meta.id);
  });

  test('adds and removes events', () => {
    const editor = new ScenarioEditor();

    editor.addEvent({ at: 0, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } });
    editor.addEvent({ at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } });

    assert.strictEqual(editor.events.length, 2);

    editor.removeEvent(0);

    assert.strictEqual(editor.events.length, 1);

    coverage.op('pisim.p8.editor.add-remove', meta.id);
  });

  test('updates events', () => {
    const editor = new ScenarioEditor([{ at: 0, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } }]);

    editor.updateEvent(0, { data: { cameraId: 'cam-1', pan: 90 } });

    assert.strictEqual(editor.events[0].data.pan, 90);

    coverage.op('pisim.p8.editor.update', meta.id);
  });

  test('shifts timing', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'camera_move', data: {} },
      { at: 2000, type: 'camera_move', data: {} },
    ];

    const editor = new ScenarioEditor(events);

    editor.shiftTiming(1, 500);

    assert.strictEqual(editor.events[0].at, 0);
    assert.strictEqual(editor.events[1].at, 1500);
    assert.strictEqual(editor.events[2].at, 2500);

    coverage.op('pisim.p8.editor.timing', meta.id);
  });

  test('scales timing', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'camera_move', data: {} },
      { at: 2000, type: 'camera_move', data: {} },
    ];

    const editor = new ScenarioEditor(events);

    editor.scaleTiming(2.0);

    assert.strictEqual(editor.events[0].at, 0);
    assert.strictEqual(editor.events[1].at, 2000);
    assert.strictEqual(editor.events[2].at, 4000);

    coverage.op('pisim.p8.editor.scale', meta.id);
  });

  test('validates scenario', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'camera_move', data: {} },
    ];

    const editor = new ScenarioEditor(events);

    const validation = editor.validate();

    assert.ok(validation.valid);

    coverage.op('pisim.p8.editor.validate', meta.id);
  });

  test('merges nearby events', () => {
    const events = [
      { at: 0, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } },
      { at: 50, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } },
      { at: 2000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
    ];

    const editor = new ScenarioEditor(events);

    const merged = editor.mergeNearbyEvents(100);

    assert.strictEqual(merged, 1);
    assert.strictEqual(editor.events.length, 2);

    coverage.op('pisim.p8.editor.merge', meta.id);
  });

  test('extracts sub-scenario', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'camera_move', data: {} },
      { at: 2000, type: 'camera_move', data: {} },
      { at: 3000, type: 'camera_move', data: {} },
    ];

    const editor = new ScenarioEditor(events);

    const sub = editor.extractSubScenario(500, 2500);

    assert.strictEqual(sub.events.length, 2);
    assert.strictEqual(sub.events[0].at, 500); // 1000 - 500

    coverage.op('pisim.p8.editor.sub-scenario', meta.id);
  });
});

describe('Scenario Optimizer (P8.3)', { skip: !shouldRun(meta) }, () => {
  test('analyzes performance', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 500, type: 'camera_move', data: {} },
      { at: 1000, type: 'camera_move', data: {} },
      { at: 5000, type: 'audio_switch', data: {} },
    ];

    const optimizer = new ScenarioOptimizer(events);

    const perf = optimizer.analyzePerformance();

    assert.ok(perf.eventDensity > 0);
    assert.strictEqual(perf.totalEvents, 4);
    assert.strictEqual(perf.duration, 5000);

    coverage.op('pisim.p8.optimizer.performance', meta.id);
  });

  test('detects bottlenecks', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 10, type: 'camera_move', data: {} },
      { at: 20, type: 'camera_move', data: {} },
      { at: 5000, type: 'audio_switch', data: {} },
    ];

    const optimizer = new ScenarioOptimizer(events);

    const perf = optimizer.analyzePerformance();

    assert.ok(perf.bottlenecks.length > 0);

    coverage.op('pisim.p8.optimizer.bottlenecks', meta.id);
  });

  test('removes redundancy', () => {
    const events = [
      { at: 0, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } },
      { at: 500, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } },
      { at: 1000, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
    ];

    const optimizer = new ScenarioOptimizer(events);

    const result = optimizer.removeRedundancy();

    assert.ok(result.removed.length > 0);
    assert.strictEqual(result.events.length, 2);

    coverage.op('pisim.p8.optimizer.redundancy', meta.id);
  });

  test('merges similar events', () => {
    const events = [
      { at: 0, type: 'camera_move', data: { cameraId: 'cam-1', pan: 0 } },
      { at: 100, type: 'camera_move', data: { cameraId: 'cam-1', pan: 45 } },
      { at: 200, type: 'camera_move', data: { cameraId: 'cam-1', pan: 90 } },
      { at: 5000, type: 'audio_switch', data: {} },
    ];

    const optimizer = new ScenarioOptimizer(events);

    const result = optimizer.mergeSimilarEvents(500);

    assert.ok(result.merged_count > 0);

    coverage.op('pisim.p8.optimizer.merge', meta.id);
  });

  test('gets optimization suggestions', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 10, type: 'camera_move', data: {} },
      { at: 20, type: 'camera_move', data: {} },
      { at: 30, type: 'camera_move', data: {} },
    ];

    const optimizer = new ScenarioOptimizer(events);

    const suggestions = optimizer.getSuggestions();

    assert.ok(Array.isArray(suggestions));
    assert.ok(suggestions.length > 0);

    coverage.op('pisim.p8.optimizer.suggestions', meta.id);
  });

  test('calculates complexity score', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 500, type: 'camera_move', data: {} },
      { at: 1000, type: 'audio_switch', data: {} },
      { at: 2000, type: 'transition', data: {} },
    ];

    const optimizer = new ScenarioOptimizer(events);

    const score = optimizer.getComplexityScore();

    assert.ok(score.score >= 0 && score.score <= 100);
    assert.ok(['Simple', 'Moderate', 'Complex', 'Very Complex'].includes(score.level));

    coverage.op('pisim.p8.optimizer.complexity', meta.id);
  });
});

describe('Batch Scenario Player & Analytics (P8.4-P8.5)', { skip: !shouldRun(meta) }, () => {
  test('creates batch player', () => {
    const batch = new BatchScenarioPlayer();

    assert.ok(batch);
    assert.strictEqual(batch.scenarios.length, 0);
    assert.strictEqual(batch.isRunning, false);

    coverage.op('pisim.p8.batch.creation', meta.id);
  });

  test('adds scenarios to batch', () => {
    const batch = new BatchScenarioPlayer();

    const mockController = {
      play: () => {},
      pause: () => {},
      stop: () => {},
      seek: () => {},
      getState: () => ({ scenarioDuration: 10000, isPlaying: false, progress: 0 }),
    };

    batch.addScenario('scenario-1', mockController);
    batch.addScenario('scenario-2', mockController);

    assert.strictEqual(batch.scenarios.length, 2);

    coverage.op('pisim.p8.batch.add', meta.id);
  });

  test('gets batch status', () => {
    const batch = new BatchScenarioPlayer();

    const mockController = {
      play: () => {},
      pause: () => {},
      stop: () => {},
      seek: () => {},
      getState: () => ({ scenarioDuration: 5000, isPlaying: false, progress: 0 }),
    };

    batch.addScenario('scenario-1', mockController);
    batch.addScenario('scenario-2', mockController);

    const status = batch.getStatus();

    assert.ok(status);
    assert.strictEqual(status.scenarioCount, 2);
    assert.strictEqual(status.isRunning, false);

    coverage.op('pisim.p8.batch.status', meta.id);
  });

  test('creates analytics engine', () => {
    const analytics = new AnalyticsEngine();

    assert.ok(analytics);
    assert.strictEqual(analytics.scenarios.size, 0);

    coverage.op('pisim.p8.analytics.creation', meta.id);
  });

  test('analyzes scenario structure', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'camera_move', data: {} },
      { at: 2000, type: 'audio_switch', data: {} },
      { at: 3000, type: 'camera_move', data: {} },
    ];

    const analytics = new AnalyticsEngine();

    const analysis = analytics.analyzeScenarioStructure('scenario-1', events);

    assert.ok(analysis);
    assert.strictEqual(analysis.eventCount, 4);
    assert.ok(analysis.structure.eventTypes.camera_move === 3);

    coverage.op('pisim.p8.analytics.structure', meta.id);
  });

  test('compares scenarios', () => {
    const analytics = new AnalyticsEngine();

    const events1 = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'audio_switch', data: {} },
    ];

    const events2 = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'transition', data: {} },
    ];

    analytics.analyzeScenarioStructure('scenario-1', events1);
    analytics.analyzeScenarioStructure('scenario-2', events2);

    const comparison = analytics.compareScenarios('scenario-1', 'scenario-2');

    assert.ok(comparison);
    assert.ok(comparison.eventTypeSimilarity > 0);

    coverage.op('pisim.p8.analytics.comparison', meta.id);
  });

  test('detects patterns', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'audio_switch', data: {} },
      { at: 2000, type: 'camera_move', data: {} },
      { at: 3000, type: 'audio_switch', data: {} },
    ];

    const analytics = new AnalyticsEngine();

    analytics.analyzeScenarioStructure('scenario-1', events);

    const patterns = analytics.detectPatterns('scenario-1');

    assert.ok(patterns);
    assert.ok(Array.isArray(patterns.repeatingSequences));

    coverage.op('pisim.p8.analytics.patterns', meta.id);
  });

  test('calculates scenario similarity', () => {
    const events1 = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'audio_switch', data: {} },
      { at: 2000, type: 'camera_move', data: {} },
    ];

    const events2 = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'audio_switch', data: {} },
      { at: 2000, type: 'camera_move', data: {} },
    ];

    const analytics = new AnalyticsEngine();

    const similarity = analytics.calculateSimilarity(events1, events2);

    assert.ok(similarity >= 0 && similarity <= 1);

    coverage.op('pisim.p8.analytics.similarity', meta.id);
  });

  test('records playback sessions', () => {
    const analytics = new AnalyticsEngine();

    analytics.recordSession({ name: 'scenario-1', duration: 10000, success: true });
    analytics.recordSession({ name: 'scenario-2', duration: 15000, success: true });

    const stats = analytics.getSessionStatistics();

    assert.ok(stats);
    assert.strictEqual(stats.sessions, 2);

    coverage.op('pisim.p8.analytics.sessions', meta.id);
  });

  test('generates comprehensive report', () => {
    const events = [
      { at: 0, type: 'camera_move', data: {} },
      { at: 1000, type: 'audio_switch', data: {} },
    ];

    const analytics = new AnalyticsEngine();

    analytics.analyzeScenarioStructure('scenario-1', events);
    analytics.recordSession({ name: 'scenario-1', duration: 10000, success: true });

    const report = analytics.generateReport();

    assert.ok(report);
    assert.ok(report.scenariosAnalyzed > 0);
    assert.ok(report.playbackSessions > 0);

    coverage.manifest('service', 'pisim', meta.id);
  });
});
