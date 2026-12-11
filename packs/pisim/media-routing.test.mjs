/**
 * Media Stream Routing T1 Test Pack
 *
 * Tests matrix switching, stream routing, and bandwidth management
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import {
  createMatrixSwitch,
  createMediaRoute,
  addRouteToSwitch,
  removeRouteFromSwitch,
  findRoute,
  getSourceRoutes,
  getDestinationRoutes,
  planStreamChain,
  calculateBandwidth,
  validateStreamConfig,
  calculateStreamCompatibility,
  monitorRouteHealth,
  calculateNetworkLoad,
  suggestOptimalCodec,
} from '../../../pisim/src/media-routing.mjs';

const meta = {
  id: 'media-routing.t1',
  tier: 't1',
  touches: ['pisim', 'pigateway', 'piswitch'],
  restores: false,
  needsHuman: false,
  description: 'Media stream routing and matrix switching',
};
register(meta);

describe('Media Stream Routing (T1)', { skip: !shouldRun(meta) }, () => {
  test('creates matrix switch with proper capacity', () => {
    const sw = createMatrixSwitch('switch-1', 'Main Switch', 16, 8);

    assert.strictEqual(sw.id, 'switch-1');
    assert.strictEqual(sw.name, 'Main Switch');
    assert.strictEqual(sw.inputCount, 16);
    assert.strictEqual(sw.outputCount, 8);
    assert.strictEqual(sw.routes.length, 0);
    assert.ok(sw.state.createdAt);

    coverage.op('pisim.media-routing.matrix-creation', meta.id);
  });

  test('creates media routes with defaults', () => {
    const videoRoute = createMediaRoute('cam-1', 'pitube', 'video');

    assert.ok(videoRoute.id);
    assert.strictEqual(videoRoute.source, 'cam-1');
    assert.strictEqual(videoRoute.destination, 'pitube');
    assert.strictEqual(videoRoute.mediaType, 'video');
    assert.strictEqual(videoRoute.codec, 'h264');
    assert.ok(videoRoute.bandwidth > 0);
    assert.strictEqual(videoRoute.active, true);

    const audioRoute = createMediaRoute('mic-1', 'pivoice', 'audio');
    assert.strictEqual(audioRoute.codec, 'aac');

    coverage.op('pisim.media-routing.route-creation', meta.id);
  });

  test('adds and removes routes from matrix', () => {
    const sw = createMatrixSwitch('sw-1', 'Test Switch', 4, 4);
    const route1 = createMediaRoute('source-1', 'dest-1', 'video');
    const route2 = createMediaRoute('source-2', 'dest-2', 'audio');

    // Add routes
    let result = addRouteToSwitch(sw, route1);
    assert.strictEqual(result.success, true);
    assert.strictEqual(sw.routes.length, 1);

    result = addRouteToSwitch(sw, route2);
    assert.strictEqual(result.success, true);
    assert.strictEqual(sw.routes.length, 2);

    // Remove route
    result = removeRouteFromSwitch(sw, route1.id);
    assert.strictEqual(result.success, true);
    assert.strictEqual(sw.routes.length, 1);

    // Try to remove non-existent
    result = removeRouteFromSwitch(sw, 'nonexistent');
    assert.strictEqual(result.success, false);

    coverage.op('pisim.media-routing.route-management', meta.id);
  });

  test('prevents duplicate destinations', () => {
    const sw = createMatrixSwitch('sw-2', 'Test Switch', 4, 2);
    const route1 = createMediaRoute('cam-1', 'pitube', 'video');
    const route2 = createMediaRoute('cam-2', 'pitube', 'video');

    addRouteToSwitch(sw, route1);
    const result = addRouteToSwitch(sw, route2);

    assert.strictEqual(result.success, false);
    assert.ok(result.error.includes('already in use'));

    coverage.op('pisim.media-routing.duplicate-destination', meta.id);
  });

  test('enforces output port capacity', () => {
    const sw = createMatrixSwitch('sw-3', 'Limited Switch', 8, 2);
    const route1 = createMediaRoute('source-1', 'dest-1', 'video');
    const route2 = createMediaRoute('source-2', 'dest-2', 'video');
    const route3 = createMediaRoute('source-3', 'dest-3', 'video');

    addRouteToSwitch(sw, route1);
    addRouteToSwitch(sw, route2);

    // Should fail due to output capacity
    const result = addRouteToSwitch(sw, route3);
    assert.strictEqual(result.success, false);
    assert.ok(result.error.includes('capacity exceeded'));

    coverage.op('pisim.media-routing.capacity-limits', meta.id);
  });

  test('finds routes by source and destination', () => {
    const sw = createMatrixSwitch('sw-4', 'Test Switch', 8, 4);
    const route = createMediaRoute('cam-wide', 'pitube', 'video');
    addRouteToSwitch(sw, route);

    // Find exact route
    const found = findRoute(sw, 'cam-wide', 'pitube');
    assert.ok(found);
    assert.strictEqual(found.source, 'cam-wide');

    // Not found
    const notFound = findRoute(sw, 'cam-wide', 'nonexistent');
    assert.strictEqual(notFound, null);

    coverage.op('pisim.media-routing.route-lookup', meta.id);
  });

  test('retrieves routes by source or destination', () => {
    const sw = createMatrixSwitch('sw-5', 'Test Switch', 8, 4);
    const route1 = createMediaRoute('cam-1', 'pitube', 'video');
    const route2 = createMediaRoute('cam-1', 'pirecorder', 'video');
    const route3 = createMediaRoute('cam-2', 'pivoice', 'audio');

    addRouteToSwitch(sw, route1);
    addRouteToSwitch(sw, route2);
    addRouteToSwitch(sw, route3);

    // Get all routes from cam-1
    const fromCam1 = getSourceRoutes(sw, 'cam-1');
    assert.strictEqual(fromCam1.length, 2);

    // Get all routes to pirecorder
    const toRecorder = getDestinationRoutes(sw, 'pirecorder');
    assert.strictEqual(toRecorder.length, 1);

    coverage.op('pisim.media-routing.route-queries', meta.id);
  });

  test('plans stream routing chains', () => {
    const chain = planStreamChain('cam-1', 'pitube', [
      'pigateway',
      'piswitch',
    ]);

    assert.strictEqual(chain.chain.length, 3); // gateway, switch, final
    assert.strictEqual(chain.chain[0].from, 'cam-1');
    assert.strictEqual(chain.chain[0].to, 'pigateway');
    assert.strictEqual(chain.chain[1].to, 'piswitch');
    assert.strictEqual(chain.chain[2].to, 'pitube');
    assert.ok(chain.totalLatency > 0);

    coverage.op('pisim.media-routing.chain-planning', meta.id);
  });

  test('calculates bandwidth requirements', () => {
    const config = {
      format: 'mts',
      codec: 'h264',
      bitrate: 5000,
      width: 1920,
      height: 1080,
      frameRate: 30,
      audioBitrate: 128,
    };

    const bw = calculateBandwidth(config);

    // 5000 kbps + 128 kbps + 10% = 5664.8 Mbps... wait that's wrong
    // Should be (5000 + 128) / 1000 * 1.1 = 5.6408 Mbps
    assert.ok(bw > 5 && bw < 6, 'Bandwidth calculated correctly');

    coverage.op('pisim.media-routing.bandwidth', meta.id);
  });

  test('validates stream configurations', () => {
    const valid = {
      format: 'mp4',
      codec: 'h264',
      bitrate: 5000,
      width: 1920,
      height: 1080,
      frameRate: 30,
    };

    const result = validateStreamConfig(valid);
    assert.strictEqual(result.valid, true);
    assert.strictEqual(result.errors.length, 0);

    const invalid = {
      format: 'mp4',
      codec: 'h264',
      bitrate: 1, // Too low
      width: 100, // Too low
      height: 1080,
      frameRate: 150, // Too high
    };

    const badResult = validateStreamConfig(invalid);
    assert.strictEqual(badResult.valid, false);
    assert.ok(badResult.errors.length > 0);

    coverage.op('pisim.media-routing.stream-validation', meta.id);
  });

  test('determines stream compatibility', () => {
    const device = { id: 'cam-1', name: 'Camera 1' };

    const tubeCom = calculateStreamCompatibility(device, 'pitube');
    assert.strictEqual(tubeCom.compatible, true);
    assert.strictEqual(tubeCom.suggestedCodec, 'h265');
    assert.strictEqual(tubeCom.maxBitrate, 50000);

    const switchCom = calculateStreamCompatibility(device, 'piswitch');
    assert.strictEqual(switchCom.suggestedCodec, 'h264');
    assert.strictEqual(switchCom.maxBitrate, 20000);

    coverage.op('pisim.media-routing.compatibility', meta.id);
  });

  test('monitors route health', () => {
    const route = createMediaRoute('cam-1', 'pitube', 'video');
    const health = monitorRouteHealth(route);

    assert.strictEqual(health.healthy, true);
    assert.ok(health.signal >= 95 && health.signal <= 100);
    assert.ok(health.jitter >= 2 && health.jitter <= 5);
    assert.ok(health.packetLoss >= 0 && health.packetLoss <= 0.5);

    coverage.op('pisim.media-routing.health-monitoring', meta.id);
  });

  test('calculates network load', () => {
    const sw = createMatrixSwitch('sw-load', 'Load Test', 8, 4);
    const route1 = createMediaRoute('cam-1', 'pitube', 'video', {
      bandwidth: 10,
    });
    const route2 = createMediaRoute('mic-1', 'pivoice', 'audio', {
      bandwidth: 0.5,
    });

    addRouteToSwitch(sw, route1);
    addRouteToSwitch(sw, route2);

    const load = calculateNetworkLoad(sw);

    assert.ok(load.totalBandwidth > 10);
    assert.ok(load.utilizationPercent >= 0 && load.utilizationPercent <= 100);
    assert.strictEqual(load.activeRoutes, 2);

    coverage.op('pisim.media-routing.network-load', meta.id);
  });

  test('suggests optimal codecs', () => {
    const high = suggestOptimalCodec(20000);
    assert.strictEqual(high.codec, 'h265');

    const medium = suggestOptimalCodec(8000);
    assert.strictEqual(medium.codec, 'h264');

    const low = suggestOptimalCodec(2000);
    assert.strictEqual(low.codec, 'vp9');

    const veryLow = suggestOptimalCodec(500);
    assert.strictEqual(veryLow.codec, 'vp9');

    coverage.op('pisim.media-routing.codec-suggestion', meta.id);
  });

  test('media routing supports realistic broadcast scenarios', () => {
    // 3-camera studio streaming to multiple outputs
    const sw = createMatrixSwitch('studio-matrix', 'Studio 1', 6, 4);

    const cam1ToTube = createMediaRoute('cam-wide', 'pitube', 'video', {
      bandwidth: 15,
    });
    const cam1ToRecorder = createMediaRoute('cam-wide', 'pirecorder', 'video', {
      bandwidth: 10,
    });
    const micToVoice = createMediaRoute('mic-stage', 'pivoice', 'audio', {
      bandwidth: 0.128,
    });

    addRouteToSwitch(sw, cam1ToTube);
    addRouteToSwitch(sw, cam1ToRecorder);
    addRouteToSwitch(sw, micToVoice);

    // Check network load
    const load = calculateNetworkLoad(sw);
    assert.strictEqual(load.activeRoutes, 3);
    assert.ok(load.totalBandwidth > 25);

    // Chain from camera to streaming
    const chain = planStreamChain('cam-wide', 'pitube', [
      'pigateway',
      'piswitch',
    ]);
    assert.ok(chain.totalLatency > 0);

    // Verify codec compatibility
    const compat = calculateStreamCompatibility({ id: 'cam-wide' }, 'pitube');
    assert.strictEqual(compat.compatible, true);

    coverage.manifest('service', 'pisim', meta.id);
  });
});
