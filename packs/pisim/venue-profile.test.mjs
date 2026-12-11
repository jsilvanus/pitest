/**
 * Venue Profile System T1 Test Pack
 *
 * Tests venue configuration, validation, and device constraints.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import {
  validateVenueProfile,
  getCameraById,
  getMicrophoneById,
  getChainById,
  distanceBetweenPositions,
  isPanInRange,
  isTiltInRange,
  isZoomInRange,
  clampCameraPTZ,
} from '../../../pisim/src/venue-profile.mjs';

const meta = {
  id: 'venue.profile.t1',
  tier: 't1',
  touches: ['pisim', 'pigateway', 'piswitch'],
  restores: false,
  needsHuman: false,
  description: 'Venue profile system and device constraints',
};
register(meta);

describe('Venue Profile System (T1)', { skip: !shouldRun(meta) }, () => {
  // Sample venue profile for testing
  const sampleVenue = {
    id: 'studio-1',
    name: 'Main Studio',
    description: 'Primary broadcast studio',
    devices: {
      cameras: [
        {
          id: 'cam-wide',
          name: 'Wide Angle',
          model: 'PTZOptics 12x',
          ptzRanges: {
            pan: [-170, 170],
            tilt: [-30, 90],
            zoom: [0, 100],
          },
          position: { x: 0, y: 1000, z: 500 },
          connected: ['pigateway', 'piswitch'],
        },
        {
          id: 'cam-tight',
          name: 'Tight Zoom',
          model: 'PTZOptics 30x',
          ptzRanges: {
            pan: [-170, 170],
            tilt: [-30, 90],
            zoom: [0, 100],
          },
          position: { x: 2000, y: 500, z: 300 },
          connected: ['pigateway', 'piswitch'],
        },
      ],
      microphones: [
        {
          id: 'mic-stage',
          name: 'Stage Microphone',
          channels: 1,
          connected: ['pivoice', 'pigateway'],
        },
        {
          id: 'mic-audience',
          name: 'Audience Microphone',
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
  };

  test('validates correct venue profile', () => {
    const result = validateVenueProfile(sampleVenue);

    assert.strictEqual(result.valid, true, 'Profile should be valid');
    assert.strictEqual(result.errors.length, 0, 'Should have no errors');

    coverage.op('pisim.venue.validate', meta.id);
  });

  test('detects missing required fields', () => {
    const invalid = {
      name: 'No ID Venue',
      devices: { cameras: [] },
    };

    const result = validateVenueProfile(invalid);

    assert.strictEqual(result.valid, false, 'Profile should be invalid');
    assert.ok(result.errors.some((e) => e.includes('id')), 'Should report missing id');

    coverage.op('pisim.venue.validation-required-fields', meta.id);
  });

  test('validates camera pan/tilt/zoom ranges', () => {
    const invalid = {
      id: 'bad-venue',
      name: 'Bad Venue',
      devices: {
        cameras: [
          {
            id: 'cam-1',
            name: 'Bad Camera',
            ptzRanges: {
              pan: [-200, 200], // Out of bounds
              tilt: [-100, 100], // Out of bounds
              zoom: [0, 100],
            },
            position: { x: 0, y: 0, z: 0 },
          },
        ],
      },
    };

    const result = validateVenueProfile(invalid);

    assert.strictEqual(result.valid, false, 'Profile should be invalid');
    assert.ok(
      result.errors.some((e) => e.includes('pan')),
      'Should report invalid pan range'
    );
    assert.ok(
      result.errors.some((e) => e.includes('tilt')),
      'Should report invalid tilt range'
    );

    coverage.op('pisim.venue.validation-ptz-ranges', meta.id);
  });

  test('retrieves devices by ID', () => {
    const cam = getCameraById(sampleVenue, 'cam-wide');
    assert.ok(cam, 'Should find camera by ID');
    assert.strictEqual(cam.name, 'Wide Angle');

    const mic = getMicrophoneById(sampleVenue, 'mic-stage');
    assert.ok(mic, 'Should find microphone by ID');
    assert.strictEqual(mic.channels, 1);

    const chain = getChainById(sampleVenue, 'video-main');
    assert.ok(chain, 'Should find chain by ID');
    assert.strictEqual(chain.type, 'video');

    // Test not found
    assert.strictEqual(getCameraById(sampleVenue, 'nonexistent'), null);

    coverage.op('pisim.venue.device-lookup', meta.id);
  });

  test('calculates distances between camera positions', () => {
    const cam1 = getCameraById(sampleVenue, 'cam-wide');
    const cam2 = getCameraById(sampleVenue, 'cam-tight');

    const distance = distanceBetweenPositions(cam1.position, cam2.position);

    // Positions: (0, 1000, 500) and (2000, 500, 300)
    // Expected: sqrt(2000^2 + 500^2 + 200^2) ≈ 2061 mm
    assert.ok(distance > 2000 && distance < 2100, 'Distance calculation correct');

    coverage.op('pisim.venue.distance-calculation', meta.id);
  });

  test('validates PTZ values against camera ranges', () => {
    const cam = getCameraById(sampleVenue, 'cam-wide');

    // Within range
    assert.strictEqual(isPanInRange(cam, 0), true, 'Pan 0 should be in range');
    assert.strictEqual(isPanInRange(cam, 170), true, 'Pan 170 should be in range');
    assert.strictEqual(isTiltInRange(cam, 45), true, 'Tilt 45 should be in range');
    assert.strictEqual(isZoomInRange(cam, 50), true, 'Zoom 50 should be in range');

    // Out of range
    assert.strictEqual(isPanInRange(cam, -180), false, 'Pan -180 should be out of range');
    assert.strictEqual(isTiltInRange(cam, -40), false, 'Tilt -40 should be out of range');
    assert.strictEqual(isZoomInRange(cam, 150), false, 'Zoom 150 should be out of range');

    coverage.op('pisim.venue.ptz-range-validation', meta.id);
  });

  test('clamps PTZ values to valid ranges', () => {
    const cam = getCameraById(sampleVenue, 'cam-wide');

    // Clamp out-of-range values
    const clamped = clampCameraPTZ(cam, 180, -50, 150);

    assert.strictEqual(clamped.pan, 170, 'Pan clamped to max 170');
    assert.strictEqual(clamped.tilt, -30, 'Tilt clamped to min -30');
    assert.strictEqual(clamped.zoom, 100, 'Zoom clamped to max 100');

    // Values already in range stay unchanged
    const inRange = clampCameraPTZ(cam, 45, 30, 50);
    assert.strictEqual(inRange.pan, 45);
    assert.strictEqual(inRange.tilt, 30);
    assert.strictEqual(inRange.zoom, 50);

    coverage.op('pisim.venue.ptz-clamping', meta.id);
  });

  test('validates chain structure', () => {
    const invalid = {
      id: 'bad-chain-venue',
      name: 'Bad Chain Venue',
      devices: { cameras: [] },
      chains: [
        {
          id: 'bad-chain',
          name: 'Bad',
          type: 'invalid-type', // Invalid type
          hops: [],             // Empty hops
        },
      ],
    };

    const result = validateVenueProfile(invalid);

    assert.strictEqual(result.valid, false);
    assert.ok(result.errors.some((e) => e.includes('type')));
    assert.ok(result.errors.some((e) => e.includes('hops')));

    coverage.op('pisim.venue.chain-validation', meta.id);
  });

  test('venue profile structure supports realistic studios', () => {
    // Verify that sample venue represents realistic setup
    const cameras = sampleVenue.devices.cameras;
    assert.ok(cameras.length >= 2, 'Studio has multiple cameras');

    const videoChain = getChainById(sampleVenue, 'video-main');
    assert.ok(videoChain.hops.includes('pigateway'), 'Video chain includes gateway');
    assert.ok(videoChain.hops.includes('piswitch'), 'Video chain includes switch');

    const audioChain = getChainById(sampleVenue, 'audio-main');
    assert.ok(audioChain.hops.includes('pivoice'), 'Audio chain includes voice service');

    // Verify cameras have realistic ranges
    for (const cam of cameras) {
      const panRange = cam.ptzRanges.pan[1] - cam.ptzRanges.pan[0];
      assert.ok(panRange >= 300, 'Camera has realistic pan range (at least 300 degrees)');
    }

    coverage.manifest('service', 'pisim', meta.id);
  });

  test('venue profile connects devices to services', () => {
    // Camera connected to multiple services
    const wideCam = getCameraById(sampleVenue, 'cam-wide');
    assert.ok(wideCam.connected.includes('pigateway'));
    assert.ok(wideCam.connected.includes('piswitch'));

    // Microphone connected to voice and gateway
    const stageMic = getMicrophoneById(sampleVenue, 'mic-stage');
    assert.ok(stageMic.connected.includes('pivoice'));
    assert.ok(stageMic.connected.includes('pigateway'));

    // All devices in chains should have service connections
    const videoChain = getChainById(sampleVenue, 'video-main');
    for (const service of videoChain.hops) {
      assert.ok(service.length > 0, `Chain hop has valid service name: ${service}`);
    }

    coverage.op('pisim.venue.service-connectivity', meta.id);
  });
});
