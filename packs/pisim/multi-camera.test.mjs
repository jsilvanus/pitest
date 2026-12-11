/**
 * Multi-Camera Coordination T1 Test Pack
 *
 * Tests PTZ synchronization, coordinated movements, and tracking
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import {
  createCameraGroup,
  calculateAveragePTZ,
  checkSyncStatus,
  generateSyncCommands,
  planCoordinatedMove,
  calculatePOVIntersection,
  spreadCamerasForCoverage,
  interpolatePTZPath,
  validateCameraGroup,
} from '../../../pisim/src/multi-camera.mjs';

const meta = {
  id: 'multi-camera.t1',
  tier: 't1',
  touches: ['pisim', 'pigateway', 'piswitch'],
  restores: false,
  needsHuman: false,
  description: 'Multi-camera coordination and PTZ synchronization',
};
register(meta);

describe('Multi-Camera Coordination (T1)', { skip: !shouldRun(meta) }, () => {
  test('creates camera group with defaults', () => {
    const group = createCameraGroup('wide-angle-sync', 'Wide Angle Cameras', [
      'cam-1',
      'cam-2',
      'cam-3',
    ]);

    assert.strictEqual(group.id, 'wide-angle-sync');
    assert.strictEqual(group.name, 'Wide Angle Cameras');
    assert.strictEqual(group.cameraIds.length, 3);
    assert.strictEqual(group.syncSettings.lockPan, true);
    assert.strictEqual(group.syncSettings.lockTilt, true);
    assert.strictEqual(group.syncSettings.lockZoom, true);
    assert.strictEqual(group.syncSettings.toleranceDegrees, 2);

    coverage.op('pisim.multi-camera.create-group', meta.id);
  });

  test('rejects invalid camera group parameters', () => {
    assert.throws(() => {
      createCameraGroup('', 'Empty ID', ['cam-1']);
    }, /Invalid camera group parameters/);

    assert.throws(() => {
      createCameraGroup('id', 'No cameras', []);
    }, /Invalid camera group parameters/);

    coverage.op('pisim.multi-camera.validation', meta.id);
  });

  test('calculates average PTZ from multiple cameras', () => {
    const states = [
      { pan: 0, tilt: 30, zoom: 50 },
      { pan: 10, tilt: 40, zoom: 60 },
      { pan: 20, tilt: 50, zoom: 70 },
    ];

    const avg = calculateAveragePTZ(states);

    assert.strictEqual(avg.pan, 10);
    assert.strictEqual(avg.tilt, 40);
    assert.strictEqual(avg.zoom, 60);

    coverage.op('pisim.multi-camera.average-ptz', meta.id);
  });

  test('detects synchronized vs desynchronized cameras', () => {
    const group = createCameraGroup('test-sync', 'Test', ['cam-1', 'cam-2', 'cam-3']);

    // All synchronized
    const syncedStates = [
      { pan: 45, tilt: 30, zoom: 50 },
      { pan: 45, tilt: 30, zoom: 50 },
      { pan: 45, tilt: 30, zoom: 50 },
    ];

    const syncedStatus = checkSyncStatus(syncedStates, group);
    assert.strictEqual(syncedStatus.isFullySynced, true);
    assert.strictEqual(syncedStatus.deviations.length, 0);

    // Out of sync
    const desyncedStates = [
      { pan: 45, tilt: 30, zoom: 50 },
      { pan: 60, tilt: 50, zoom: 70 }, // Desynced
      { pan: 45, tilt: 30, zoom: 50 },
    ];

    const desyncedStatus = checkSyncStatus(desyncedStates, group);
    assert.strictEqual(desyncedStatus.isFullySynced, false);
    assert.ok(desyncedStatus.deviations.length > 0);

    coverage.op('pisim.multi-camera.sync-detection', meta.id);
  });

  test('generates sync commands for misaligned cameras', () => {
    const group = createCameraGroup('sync-group', 'Sync Group', ['cam-1', 'cam-2']);

    const states = [
      { pan: 0, tilt: 0, zoom: 50 },
      { pan: 30, tilt: 30, zoom: 70 },
    ];

    const commands = generateSyncCommands(group, states, 75);

    // Should generate pan, tilt, zoom sync commands
    assert.ok(commands.length >= 3, 'Should generate multiple sync commands');
    assert.ok(commands.some((c) => c.syncType === 'pan'));
    assert.ok(commands.some((c) => c.syncType === 'tilt'));
    assert.ok(commands.some((c) => c.syncType === 'zoom'));

    for (const cmd of commands) {
      assert.strictEqual(cmd.speed, 75);
      assert.deepStrictEqual(cmd.cameraIds, ['cam-1', 'cam-2']);
    }

    coverage.op('pisim.multi-camera.sync-commands', meta.id);
  });

  test('plans coordinated movements with timing', () => {
    const group = createCameraGroup('move-group', 'Move Group', ['cam-1', 'cam-2']);

    const targetPTZ = { pan: 90, tilt: 45, zoom: 75 };
    const currentStates = [
      { pan: 0, tilt: 0, zoom: 50 },
      { pan: 0, tilt: 0, zoom: 50 },
    ];

    const plan = planCoordinatedMove(group, targetPTZ, 50, currentStates);

    assert.strictEqual(plan.groupId, 'move-group');
    assert.deepStrictEqual(plan.target, targetPTZ);
    assert.strictEqual(plan.speed, 50);
    assert.ok(plan.estimatedDuration > 0);
    assert.ok(plan.moveStartTime <= plan.moveEndTime);
    assert.ok(plan.verifySync);

    coverage.op('pisim.multi-camera.movement-planning', meta.id);
  });

  test('detects POV intersection between cameras', () => {
    const cam1 = {
      position: { x: 0, y: 0, z: 0 },
      id: 'cam-1',
    };
    const cam2 = {
      position: { x: 1000, y: 1000, z: 0 },
      id: 'cam-2',
    };

    const cam1State = { pan: 45, tilt: 0, zoom: 50 };
    const cam2State = { pan: 0, tilt: 0, zoom: 50 };

    const intersection = calculatePOVIntersection(
      cam1,
      cam2,
      cam1State,
      cam2State
    );

    assert.ok(intersection.cameraDistance > 0);
    assert.ok(typeof intersection.panDifference === 'number');
    assert.ok(typeof intersection.tiltDifference === 'number');
    assert.ok(typeof intersection.hasOverlapingFOV === 'boolean');

    coverage.op('pisim.multi-camera.pov-intersection', meta.id);
  });

  test('spreads cameras for multi-angle coverage', () => {
    const group = createCameraGroup('coverage', 'Coverage Group', [
      'cam-left',
      'cam-center',
      'cam-right',
    ]);

    const baseTarget = { pan: 0, tilt: 30, zoom: 50 };
    const adjustments = spreadCamerasForCoverage(group, [], baseTarget, 45);

    assert.strictEqual(adjustments.length, 3);
    assert.strictEqual(adjustments[0].target.pan, 0); // base
    assert.strictEqual(adjustments[1].target.pan, 45); // +45
    assert.strictEqual(adjustments[2].target.pan, 90); // +90

    for (const adj of adjustments) {
      assert.strictEqual(adj.target.tilt, 30);
      assert.strictEqual(adj.target.zoom, 50);
    }

    coverage.op('pisim.multi-camera.coverage-spread', meta.id);
  });

  test('interpolates smooth PTZ paths', () => {
    const from = { pan: 0, tilt: 0, zoom: 50 };
    const to = { pan: 90, tilt: 90, zoom: 100 };

    const path = interpolatePTZPath(from, to, 10);

    assert.strictEqual(path.length, 11); // 0 to 10 inclusive
    assert.deepStrictEqual(path[0], from);
    assert.deepStrictEqual(path[10], to);

    // Check intermediate value
    const midpoint = path[5];
    assert.strictEqual(midpoint.pan, 45);
    assert.strictEqual(midpoint.tilt, 45);
    assert.strictEqual(midpoint.zoom, 75);

    coverage.op('pisim.multi-camera.ptz-interpolation', meta.id);
  });

  test('validates camera group structure', () => {
    const valid = createCameraGroup('valid', 'Valid Group', ['cam-1', 'cam-2']);
    const validation = validateCameraGroup(valid);
    assert.strictEqual(validation.valid, true);
    assert.strictEqual(validation.errors.length, 0);

    const invalid = {
      id: 'invalid',
      name: '',
      cameraIds: [],
      syncSettings: { lockPan: 'invalid', toleranceDegrees: -5 },
    };

    const result = validateCameraGroup(invalid);
    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.length > 0);

    coverage.op('pisim.multi-camera.group-validation', meta.id);
  });

  test('multi-camera coordination supports realistic scenarios', () => {
    // Scenario: 3-camera setup with selective sync
    const group = createCameraGroup('studio-3cam', 'Three Camera Studio', [
      'cam-wide',
      'cam-medium',
      'cam-tight',
    ]);

    // Current states
    const states = [
      { pan: 45, tilt: 15, zoom: 30 }, // Wide
      { pan: 50, tilt: 20, zoom: 50 }, // Medium (slightly off)
      { pan: 55, tilt: 25, zoom: 70 }, // Tight (more off)
    ];

    // Check sync
    const status = checkSyncStatus(states, group);
    assert.strictEqual(status.isFullySynced, false);

    // Generate correction commands
    const commands = generateSyncCommands(group, states, 60);
    assert.ok(commands.length > 0);

    // Plan next movement
    const nextTarget = { pan: 90, tilt: 45, zoom: 60 };
    const plan = planCoordinatedMove(group, nextTarget, 60, states);
    assert.ok(plan.estimatedDuration >= 0); // Should calculate duration

    // Spread for multi-angle coverage
    const spread = spreadCamerasForCoverage(group, states, nextTarget, 20);
    assert.strictEqual(spread.length, 3);

    coverage.manifest('service', 'pisim', meta.id);
  });
});
