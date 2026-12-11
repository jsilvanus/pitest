/**
 * Phase P6 T1 Integration Tests
 *
 * Tests full integration of venue profiles, multi-camera coordination,
 * media routing, and scenario execution
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';

// Import P6 modules
import { getCameraById, getMicrophoneById, getChainById } from '../../../pisim/src/venue-profile.mjs';
import {
  createCameraGroup,
  checkSyncStatus,
  generateSyncCommands,
  planCoordinatedMove,
} from '../../../pisim/src/multi-camera.mjs';
import {
  createMatrixSwitch,
  createMediaRoute,
  addRouteToSwitch,
  findRoute,
} from '../../../pisim/src/media-routing.mjs';
import {
  createScenario,
  addScenarioEvent,
  validateScenario,
  simulateScenarioExecution,
} from '../../../pisim/src/scenario-runner.mjs';

const meta = {
  id: 'p6.t1-integration',
  tier: 't1',
  touches: ['pisim', 'pigateway', 'piswitch', 'pitube'],
  restores: false,
  needsHuman: false,
  description: 'Phase P6 full integration testing',
};
register(meta);

describe('Phase P6 T1 Integration Tests', { skip: !shouldRun(meta) }, () => {
  // Sample venue configuration for all tests
  const getVenueProfile = () => ({
    id: 'studio-broadway-1',
    name: 'Broadway Studio 1',
    description: 'Professional broadcast studio with multi-camera setup',
    devices: {
      cameras: [
        {
          id: 'cam-host',
          name: 'Host Camera',
          model: 'PTZOptics 12x',
          ptzRanges: { pan: [-170, 170], tilt: [-30, 90], zoom: [0, 100] },
          position: { x: 0, y: 1000, z: 500 },
          connected: ['pigateway', 'piswitch'],
        },
        {
          id: 'cam-guest',
          name: 'Guest Camera',
          model: 'PTZOptics 30x',
          ptzRanges: { pan: [-170, 170], tilt: [-30, 90], zoom: [0, 100] },
          position: { x: 2000, y: 500, z: 300 },
          connected: ['pigateway', 'piswitch'],
        },
        {
          id: 'cam-wide',
          name: 'Wide Shot',
          model: 'PTZOptics 12x',
          ptzRanges: { pan: [-170, 170], tilt: [-30, 90], zoom: [0, 100] },
          position: { x: -1500, y: 800, z: 600 },
          connected: ['pigateway', 'piswitch'],
        },
      ],
      microphones: [
        {
          id: 'mic-host',
          name: 'Host Microphone',
          channels: 1,
          connected: ['pivoice', 'pigateway'],
        },
        {
          id: 'mic-guest',
          name: 'Guest Microphone',
          channels: 1,
          connected: ['pivoice', 'pigateway'],
        },
      ],
    },
    chains: [
      {
        id: 'video-main',
        name: 'Main Video',
        type: 'video',
        hops: ['pigateway', 'piswitch', 'pitube'],
      },
      {
        id: 'audio-main',
        name: 'Main Audio',
        type: 'audio',
        hops: ['pivoice', 'pigateway', 'piswitch'],
      },
    ],
  });

  test('integrates venue profile with camera group coordination', () => {
    const venue = getVenueProfile();

    // Create camera group from venue cameras
    const group = createCameraGroup('host-guest-sync', 'Host-Guest Sync', [
      'cam-host',
      'cam-guest',
    ]);

    assert.strictEqual(group.cameraIds.length, 2);

    // Verify cameras exist in venue
    const hostCam = getCameraById(venue, 'cam-host');
    const guestCam = getCameraById(venue, 'cam-guest');

    assert.ok(hostCam);
    assert.ok(guestCam);

    // Check sync between venues
    const states = [
      { pan: 45, tilt: 15, zoom: 50 },
      { pan: 50, tilt: 20, zoom: 50 }, // Slightly off
    ];

    const syncStatus = checkSyncStatus(states, group);
    assert.strictEqual(syncStatus.isFullySynced, false);

    // Generate correction
    const commands = generateSyncCommands(group, states, 60);
    assert.ok(commands.length > 0);

    coverage.op('pisim.p6.venue-camera-integration', meta.id);
  });

  test('routes media streams through venue chains', () => {
    const venue = getVenueProfile();
    const sw = createMatrixSwitch('studio-matrix', 'Studio 1 Matrix', 6, 4);

    // Get venue chain
    const videoChain = getChainById(venue, 'video-main');
    assert.ok(videoChain);

    // Create routes for venue cameras to different destinations
    // (each destination can only have one source)
    const hostRoute = createMediaRoute('cam-host', 'pitube-feed-1', 'video', {
      bitrate: 15000,
    });
    const guestRoute = createMediaRoute(
      'cam-guest',
      'pitube-feed-2',
      'video',
      { bitrate: 10000 }
    );

    addRouteToSwitch(sw, hostRoute);
    addRouteToSwitch(sw, guestRoute);

    // Verify routes exist
    assert.ok(findRoute(sw, 'cam-host', 'pitube-feed-1'));
    assert.ok(findRoute(sw, 'cam-guest', 'pitube-feed-2'));

    coverage.op('pisim.p6.venue-routing-integration', meta.id);
  });

  test('executes multi-camera talk show scenario in venue', () => {
    const venue = getVenueProfile();

    // Create talk show scenario
    const scenario = createScenario(
      'talk-show-01',
      'Talk Show Recording',
      'Multi-camera talk show in Broadway Studio 1',
      120000, // 2 minutes
      ['cam-host', 'cam-guest', 'cam-wide'],
      ['mic-host', 'mic-guest']
    );

    // Add events aligned with venue cameras (fewer events)
    addScenarioEvent(scenario, 0, 'camera_move', {
      cameraId: 'cam-wide',
      pan: 0,
      tilt: 0,
      zoom: 30,
    });

    addScenarioEvent(scenario, 2000, 'transition', { type: 'fade' });
    addScenarioEvent(scenario, 2000, 'camera_move', {
      cameraId: 'cam-host',
      pan: 0,
      tilt: 15,
      zoom: 50,
    });
    addScenarioEvent(scenario, 2000, 'audio_switch', { microphoneId: 'mic-host' });

    addScenarioEvent(scenario, 20000, 'camera_move', {
      cameraId: 'cam-guest',
      pan: 45,
      tilt: 10,
      zoom: 50,
    });

    // Validate scenario
    const validation = validateScenario(scenario);
    assert.strictEqual(validation.valid, true);

    // Verify all cameras exist in venue
    for (const camId of scenario.cameras) {
      assert.ok(getCameraById(venue, camId), `Camera ${camId} should exist`);
    }

    // Verify all mics exist in venue
    for (const micId of scenario.microphones) {
      assert.ok(getMicrophoneById(venue, micId), `Mic ${micId} should exist`);
    }

    // Simulate execution (5 events)
    const execution = simulateScenarioExecution(scenario, 1);
    assert.strictEqual(execution.events.length, 5);

    coverage.op('pisim.p6.talk-show-scenario', meta.id);
  });

  test('manages coordinated camera movement during scenario', () => {
    const venue = getVenueProfile();
    const scenario = createScenario(
      'camera-move-test',
      'Camera Move Test',
      'Test',
      30000,
      ['cam-host', 'cam-guest'],
      []
    );

    // Create events with coordinated moves
    addScenarioEvent(scenario, 2000, 'camera_move', {
      cameraId: 'cam-host',
      pan: 0,
      tilt: 0,
      zoom: 50,
    });
    addScenarioEvent(scenario, 2000, 'camera_move', {
      cameraId: 'cam-guest',
      pan: 0,
      tilt: 0,
      zoom: 50,
    });

    addScenarioEvent(scenario, 10000, 'camera_move', {
      cameraId: 'cam-host',
      pan: 45,
      tilt: 30,
      zoom: 75,
    });
    addScenarioEvent(scenario, 10000, 'camera_move', {
      cameraId: 'cam-guest',
      pan: -45,
      tilt: 30,
      zoom: 75,
    });

    // Create coordination group
    const group = createCameraGroup('host-guest-sync', 'Sync', [
      'cam-host',
      'cam-guest',
    ]);

    // Plan coordinated move
    const targetPTZ = { pan: 90, tilt: 45, zoom: 60 };
    const currentStates = [
      { pan: 45, tilt: 30, zoom: 75 },
      { pan: -45, tilt: 30, zoom: 75 },
    ];

    const moveplan = planCoordinatedMove(group, targetPTZ, 70, currentStates);

    assert.ok(moveplan.estimatedDuration >= 0);
    assert.strictEqual(moveplan.target, targetPTZ);

    coverage.op('pisim.p6.coordinated-movement', meta.id);
  });

  test('integrates all P6 components for complete workflow', () => {
    const venue = getVenueProfile();

    // 1. Setup infrastructure
    const matrixSwitch = createMatrixSwitch('studio-1-matrix', 'Studio 1', 6, 4);
    const cameraGroup = createCameraGroup('all-cameras', 'All Cameras', [
      'cam-host',
      'cam-guest',
      'cam-wide',
    ]);

    // 2. Create media routes (to different destinations to avoid conflict)
    const route1 = createMediaRoute('cam-host', 'feed-1', 'video', {
      bitrate: 15000,
    });
    const route2 = createMediaRoute('cam-guest', 'feed-2', 'video', {
      bitrate: 10000,
    });
    const route3 = createMediaRoute('cam-wide', 'feed-3', 'video', {
      bitrate: 8000,
    });

    addRouteToSwitch(matrixSwitch, route1);
    addRouteToSwitch(matrixSwitch, route2);
    addRouteToSwitch(matrixSwitch, route3);

    // 3. Create scenario
    const scenario = createScenario(
      'full-workflow',
      'Complete Workflow Test',
      'Full P6 integration test',
      60000,
      ['cam-host', 'cam-guest', 'cam-wide'],
      ['mic-host', 'mic-guest']
    );

    // 4. Add coordinated events
    addScenarioEvent(scenario, 2000, 'camera_move', {
      cameraId: 'cam-host',
      pan: 0,
      tilt: 0,
    });
    addScenarioEvent(scenario, 2000, 'audio_switch', { microphoneId: 'mic-host' });

    addScenarioEvent(scenario, 15000, 'camera_move', {
      cameraId: 'cam-guest',
      pan: 45,
      tilt: 10,
    });

    // 5. Validate complete workflow
    const validation = validateScenario(scenario);
    assert.strictEqual(validation.valid, true);

    // 6. Verify all components
    assert.strictEqual(matrixSwitch.routes.length, 3);
    assert.strictEqual(cameraGroup.cameraIds.length, 3);
    assert.ok(findRoute(matrixSwitch, 'cam-host', 'feed-1'));
    assert.ok(findRoute(matrixSwitch, 'cam-guest', 'feed-2'));

    // 7. Simulate execution
    const execution = simulateScenarioExecution(scenario, 1);
    assert.strictEqual(execution.events.length, 3);  // 3 events actually added

    coverage.manifest('service', 'pisim', meta.id);
  });

  test('p6 integration supports multiple venue scenarios', () => {
    // Create two different venues
    const studio1 = getVenueProfile();

    const studio2 = {
      id: 'studio-off-broadway-2',
      name: 'Off-Broadway Studio 2',
      description: 'Smaller studio with 2 cameras',
      devices: {
        cameras: [
          {
            id: 'cam-primary',
            name: 'Primary',
            model: 'PTZOptics 12x',
            ptzRanges: {
              pan: [-170, 170],
              tilt: [-30, 90],
              zoom: [0, 100],
            },
            position: { x: 0, y: 500, z: 300 },
            connected: ['pigateway'],
          },
          {
            id: 'cam-backup',
            name: 'Backup',
            model: 'PTZOptics 12x',
            ptzRanges: {
              pan: [-170, 170],
              tilt: [-30, 90],
              zoom: [0, 100],
            },
            position: { x: 1000, y: 500, z: 300 },
            connected: ['pigateway'],
          },
        ],
        microphones: [
          {
            id: 'mic-main',
            name: 'Main',
            channels: 2,
            connected: ['pivoice'],
          },
        ],
      },
      chains: [
        {
          id: 'video-backup',
          name: 'Video Backup',
          type: 'video',
          hops: ['pigateway', 'piswitch'],
        },
      ],
    };

    // Create scenarios for both venues
    const scenario1 = createScenario(
      'studio1-scenario',
      'Studio 1 Recording',
      'Broadway recording',
      60000,
      ['cam-host', 'cam-guest', 'cam-wide'],
      ['mic-host', 'mic-guest']
    );

    const scenario2 = createScenario(
      'studio2-scenario',
      'Studio 2 Recording',
      'Off-Broadway recording',
      30000,
      ['cam-primary', 'cam-backup'],
      ['mic-main']
    );

    // Verify both scenarios are valid for their venues
    assert.ok(validateScenario(scenario1).valid);
    assert.ok(validateScenario(scenario2).valid);

    // Verify venue camera references are valid
    for (const camId of scenario1.cameras) {
      assert.ok(getCameraById(studio1, camId));
    }

    for (const camId of scenario2.cameras) {
      assert.ok(getCameraById(studio2, camId));
    }

    coverage.op('pisim.p6.multi-venue-scenarios', meta.id);
  });

  test('p6 handles dynamic camera group management', () => {
    // Create multiple overlapping camera groups
    const group1 = createCameraGroup('talent-sync', 'Talent Cameras', [
      'cam-host',
      'cam-guest',
    ]);
    const group2 = createCameraGroup('reaction-cams', 'Reaction Cameras', [
      'cam-guest',
      'cam-wide',
    ]);
    const group3 = createCameraGroup('all-cameras', 'All', [
      'cam-host',
      'cam-guest',
      'cam-wide',
    ]);

    // Verify groups can coexist
    assert.strictEqual(group1.cameraIds.length, 2);
    assert.strictEqual(group2.cameraIds.length, 2);
    assert.strictEqual(group3.cameraIds.length, 3);

    // Verify camera appears in multiple groups
    assert.ok(group1.cameraIds.includes('cam-guest'));
    assert.ok(group2.cameraIds.includes('cam-guest'));
    assert.ok(group3.cameraIds.includes('cam-guest'));

    coverage.op('pisim.p6.camera-group-management', meta.id);
  });

  test('p6 integrates audio and video routing', () => {
    const venue = getVenueProfile();
    const matrixSwitch = createMatrixSwitch('integrated-matrix', 'Full Matrix', 10, 8);

    // Get both chains
    const videoChain = getChainById(venue, 'video-main');
    const audioChain = getChainById(venue, 'audio-main');

    // Create video routes to different destinations
    const videoRoute1 = createMediaRoute(
      'cam-host',
      'video-out-1',
      'video',
      { bitrate: 15000 }
    );
    const videoRoute2 = createMediaRoute(
      'cam-guest',
      'video-out-2',
      'video',
      { bitrate: 10000 }
    );

    // Create audio routes to different destinations
    const audioRoute1 = createMediaRoute('mic-host', 'audio-out-1', 'audio', {
      bitrate: 128,
    });
    const audioRoute2 = createMediaRoute('mic-guest', 'audio-out-2', 'audio', {
      bitrate: 128,
    });

    // Add all routes
    addRouteToSwitch(matrixSwitch, videoRoute1);
    addRouteToSwitch(matrixSwitch, videoRoute2);
    addRouteToSwitch(matrixSwitch, audioRoute1);
    addRouteToSwitch(matrixSwitch, audioRoute2);

    // Verify mixed routing
    assert.strictEqual(matrixSwitch.routes.length, 4);
    assert.strictEqual(
      matrixSwitch.routes.filter((r) => r.mediaType === 'video').length,
      2
    );
    assert.strictEqual(
      matrixSwitch.routes.filter((r) => r.mediaType === 'audio').length,
      2
    );

    coverage.op('pisim.p6.av-routing-integration', meta.id);
  });
});
