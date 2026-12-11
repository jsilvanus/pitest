/**
 * Integration Test Suite for P7 (Client Integration & Dashboard)
 *
 * Tests dashboard server, playback engine, multi-venue monitoring,
 * and performance metrics with end-to-end scenarios.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import { DashboardServer } from '../../../pisim/src/dashboard-server.mjs';
import { PlaybackController } from '../../../pisim/src/playback-engine.mjs';
import { MultiVenueMonitor, VenueCoordinator } from '../../../pisim/src/multi-venue-monitor.mjs';
import { PerformanceMetrics, MetricsAggregator } from '../../../pisim/src/performance-metrics.mjs';

const meta = {
  id: 'dashboard.integration.t3',
  tier: 't3',
  touches: ['pisim', 'pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Dashboard integration, multi-venue monitoring, and performance metrics',
};
register(meta);

describe('Multi-Venue Monitor (P7.3)', { skip: !shouldRun(meta) }, () => {
  let monitor;

  test('creates multi-venue monitor', () => {
    monitor = new MultiVenueMonitor();

    assert.ok(monitor);
    assert.strictEqual(monitor.venues.size, 0);
    assert.deepStrictEqual(monitor.aggregateStats, {
      totalVenues: 0,
      activeVenues: 0,
      totalEvents: 0,
      totalProgress: 0,
    });

    coverage.op('pisim.multi-venue.creation', meta.id);
  });

  test('registers venues', () => {
    monitor = new MultiVenueMonitor();

    const v1 = monitor.registerVenue('studio-1', { name: 'Studio 1' });
    const v2 = monitor.registerVenue('studio-2', { name: 'Studio 2' });

    assert.ok(v1);
    assert.ok(v2);
    assert.strictEqual(monitor.venues.size, 2);
    assert.strictEqual(v1.name, 'Studio 1');
    assert.strictEqual(v2.name, 'Studio 2');

    coverage.op('pisim.multi-venue.register', meta.id);
  });

  test('updates venue state', () => {
    monitor = new MultiVenueMonitor();
    monitor.registerVenue('studio-1', { name: 'Studio 1' });

    monitor.updateVenueState('studio-1', {
      status: 'running',
      progress: 50,
      currentScenario: 'Talk Show',
    });

    const venue = monitor.getVenue('studio-1');
    assert.strictEqual(venue.status, 'running');
    assert.strictEqual(venue.progress, 50);
    assert.strictEqual(venue.currentScenario, 'Talk Show');

    coverage.op('pisim.multi-venue.state-update', meta.id);
  });

  test('tracks venue events', () => {
    monitor = new MultiVenueMonitor();
    monitor.registerVenue('studio-1');

    monitor.addVenueEvent('studio-1', { type: 'camera_move', cameraId: 'cam-1' });
    monitor.addVenueEvent('studio-1', { type: 'audio_switch', microphoneId: 'mic-1' });

    const venue = monitor.getVenue('studio-1');
    assert.strictEqual(venue.eventCount, 2);
    assert.strictEqual(venue.recentEvents.length, 2);

    coverage.op('pisim.multi-venue.events', meta.id);
  });

  test('gets aggregate statistics', () => {
    monitor = new MultiVenueMonitor();

    monitor.registerVenue('studio-1', { name: 'Studio 1' });
    monitor.registerVenue('studio-2', { name: 'Studio 2' });
    monitor.registerVenue('studio-3', { name: 'Studio 3' });

    monitor.updateVenueState('studio-1', { status: 'running', progress: 100 });
    monitor.updateVenueState('studio-2', { status: 'running', progress: 50 });
    monitor.updateVenueState('studio-3', { status: 'idle', progress: 0 });

    const stats = monitor.getAggregateStats();

    assert.strictEqual(stats.totalVenues, 3);
    assert.strictEqual(stats.activeVenues, 2);
    assert.strictEqual(stats.averageProgress, 50);

    coverage.op('pisim.multi-venue.aggregates', meta.id);
  });

  test('filters venues by status', () => {
    monitor = new MultiVenueMonitor();

    monitor.registerVenue('studio-1');
    monitor.registerVenue('studio-2');

    monitor.updateVenueState('studio-1', { status: 'running' });
    monitor.updateVenueState('studio-2', { status: 'idle' });

    const running = monitor.getVenuesByStatus('running');
    const idle = monitor.getVenuesByStatus('idle');

    assert.strictEqual(running.length, 1);
    assert.strictEqual(idle.length, 1);

    coverage.op('pisim.multi-venue.filtering', meta.id);
  });

  test('checks venue health', () => {
    monitor = new MultiVenueMonitor();
    monitor.registerVenue('studio-1');

    const health = monitor.checkVenueHealth('studio-1');

    assert.ok(health.healthy);
    assert.strictEqual(health.status, 'idle');

    coverage.op('pisim.multi-venue.health', meta.id);
  });

  test('tracks multi-venue comparison', () => {
    monitor = new MultiVenueMonitor();

    monitor.registerVenue('studio-1');
    monitor.registerVenue('studio-2');
    monitor.registerVenue('studio-3');

    monitor.updateVenueState('studio-1', { status: 'running', progress: 100 });
    monitor.updateVenueState('studio-2', { status: 'running', progress: 50 });
    monitor.updateVenueState('studio-3', { status: 'idle', progress: 0 });

    const comparison = monitor.getVenueComparison();

    assert.strictEqual(comparison.byStatus.running, 2);
    assert.strictEqual(comparison.byStatus.idle, 1);
    assert.strictEqual(comparison.byProgress.complete, 1);

    coverage.op('pisim.multi-venue.comparison', meta.id);
  });

  test('venue coordinator synchronizes playback', () => {
    const dashboardServer = new DashboardServer();
    const coordinator = new VenueCoordinator(dashboardServer);

    const mockController1 = {
      play: () => {},
      pause: () => {},
      stop: () => {},
      seek: (t) => {},
      getState: () => ({ progress: 0, isPlaying: false }),
    };

    const mockController2 = {
      play: () => {},
      pause: () => {},
      stop: () => {},
      seek: (t) => {},
      getState: () => ({ progress: 0, isPlaying: false }),
    };

    coordinator.registerVenue('studio-1', {}, mockController1);
    coordinator.registerVenue('studio-2', {}, mockController2);

    // Should not throw
    coordinator.synchronizePlayback('play');
    coordinator.synchronizePlayback('pause');
    coordinator.synchronizePlayback('seek', 5000);

    assert.ok(true);

    coverage.op('pisim.multi-venue.coordination', meta.id);
  });

  test('gets system overview', () => {
    monitor = new MultiVenueMonitor();

    monitor.registerVenue('studio-1');
    monitor.registerVenue('studio-2');

    monitor.updateVenueState('studio-1', { status: 'running', progress: 75 });
    monitor.updateVenueState('studio-2', { status: 'idle', progress: 0 });

    monitor.addVenueEvent('studio-1', { type: 'camera_move' });

    const overview = monitor.getSystemOverview();

    assert.ok(overview);
    assert.ok(overview.systemUptime >= 0);
    assert.ok(overview.venues);
    assert.strictEqual(overview.venues.totalVenues, 2);
    assert.ok(overview.comparison);
    assert.strictEqual(overview.comparison.byStatus.running, 1);

    coverage.op('pisim.multi-venue.overview', meta.id);
  });
});

describe('Performance Metrics (P7.4)', { skip: !shouldRun(meta) }, () => {
  let metrics;

  test('creates performance metrics tracker', () => {
    metrics = new PerformanceMetrics();

    assert.ok(metrics);
    assert.strictEqual(metrics.samples.length, 0);
    assert.strictEqual(metrics.eventCounter, 0);

    coverage.op('pisim.performance.creation', meta.id);
  });

  test('records event processing', () => {
    metrics = new PerformanceMetrics();

    metrics.recordEventProcessing(10);
    metrics.recordEventProcessing(15);
    metrics.recordEventProcessing(20);

    assert.strictEqual(metrics.eventCounter, 3);
    assert.strictEqual(metrics.eventLatencies.length, 3);

    coverage.op('pisim.performance.events', meta.id);
  });

  test('collects performance samples', () => {
    metrics = new PerformanceMetrics();

    metrics.recordEventProcessing(10);
    metrics.recordEventProcessing(15);

    const sample = metrics.collectSample();

    assert.ok(sample);
    assert.ok(sample.timestamp > 0);
    assert.ok(typeof sample.eventRate === 'number');
    assert.strictEqual(sample.averageLatency, 12.5);

    coverage.op('pisim.performance.sampling', meta.id);
  });

  test('calculates percentiles', () => {
    metrics = new PerformanceMetrics();

    for (let i = 1; i <= 100; i++) {
      metrics.recordEventProcessing(i);
    }

    const sample = metrics.collectSample();

    assert.ok(sample.p95Latency > 0);
    assert.ok(sample.p99Latency > 0);
    assert.ok(sample.p99Latency >= sample.p95Latency);

    coverage.op('pisim.performance.percentiles', meta.id);
  });

  test('gets performance summary', () => {
    metrics = new PerformanceMetrics();

    for (let i = 0; i < 5; i++) {
      metrics.recordEventProcessing(10 + i);
      metrics.collectSample();
    }

    const summary = metrics.getSummary();

    assert.ok(summary);
    assert.ok(summary.sampleCount > 0);
    assert.ok(typeof summary.averageLatency === 'number');
    assert.ok(summary.systemUptime >= 0);

    coverage.op('pisim.performance.summary', meta.id);
  });

  test('tracks performance trends', () => {
    metrics = new PerformanceMetrics();

    // Simulate increasing latency
    for (let i = 0; i < 15; i++) {
      metrics.recordEventProcessing(10 + i * 5);
      metrics.collectSample();
    }

    const trends = metrics.getTrends(10);

    assert.ok(trends.latencyTrend);
    assert.strictEqual(typeof trends.latencyTrend, 'string');

    coverage.op('pisim.performance.trends', meta.id);
  });

  test('detects performance alerts', () => {
    metrics = new PerformanceMetrics();

    // Record high latencies
    for (let i = 0; i < 20; i++) {
      metrics.recordEventProcessing(200); // High latency
    }

    const sample = metrics.collectSample({ queueDepth: 150 });

    const alerts = metrics.getAlerts();

    // Should detect high queue depth alert
    assert.ok(alerts.length > 0);

    coverage.op('pisim.performance.alerts', meta.id);
  });

  test('manages resource usage tracking', () => {
    metrics = new PerformanceMetrics();

    const sample = metrics.collectSample();

    assert.ok(typeof sample.cpuUsage === 'number');
    assert.ok(typeof sample.memoryUsage === 'number');
    assert.ok(sample.cpuUsage >= 0);
    assert.ok(sample.memoryUsage >= 0);

    coverage.op('pisim.performance.resources', meta.id);
  });

  test('gets samples in time range', () => {
    metrics = new PerformanceMetrics();

    for (let i = 0; i < 5; i++) {
      metrics.recordEventProcessing(10);
      metrics.collectSample();
    }

    const allSamples = metrics.getSamples();
    assert.ok(allSamples.length > 0);

    const startTime = allSamples[0].timestamp;
    const endTime = allSamples[allSamples.length - 1].timestamp;

    const rangeSamples = metrics.getSamplesInRange(startTime, endTime);
    assert.ok(rangeSamples.length > 0);

    coverage.op('pisim.performance.range-query', meta.id);
  });
});

describe('Metrics Aggregator', { skip: !shouldRun(meta) }, () => {
  let aggregator;

  test('creates metrics aggregator', () => {
    aggregator = new MetricsAggregator();

    assert.ok(aggregator);
    assert.strictEqual(aggregator.venuMetrics.size, 0);

    coverage.op('pisim.aggregator.creation', meta.id);
  });

  test('registers multiple venues', () => {
    aggregator = new MetricsAggregator();

    aggregator.registerVenue('studio-1');
    aggregator.registerVenue('studio-2');
    aggregator.registerVenue('studio-3');

    assert.strictEqual(aggregator.venuMetrics.size, 3);

    coverage.op('pisim.aggregator.venues', meta.id);
  });

  test('records events per venue', () => {
    aggregator = new MetricsAggregator();

    aggregator.recordVenueEvent('studio-1', 10);
    aggregator.recordVenueEvent('studio-1', 15);
    aggregator.recordVenueEvent('studio-2', 20);

    const v1Metrics = aggregator.getVenueMetrics('studio-1');
    const v2Metrics = aggregator.getVenueMetrics('studio-2');

    assert.ok(v1Metrics);
    assert.ok(v2Metrics);

    coverage.op('pisim.aggregator.events', meta.id);
  });

  test('gets comparative metrics', () => {
    aggregator = new MetricsAggregator();

    aggregator.recordVenueEvent('studio-1', 10);
    aggregator.recordVenueEvent('studio-1', 15);
    aggregator.recordVenueEvent('studio-2', 20);
    aggregator.recordVenueEvent('studio-2', 25);

    aggregator.collectSystemSample({});

    const comparative = aggregator.getComparativeMetrics();

    assert.ok(comparative);
    assert.strictEqual(comparative.venueCount, 2);
    assert.ok(comparative.aggregates);
    assert.ok(typeof comparative.aggregates.averageCpuUsage === 'number');

    coverage.op('pisim.aggregator.comparative', meta.id);
  });
});

describe('End-to-End Dashboard Integration (P7.5)', { skip: !shouldRun(meta) }, () => {
  test('complete multi-venue dashboard workflow', () => {
    // Setup monitors and coordination
    const monitor = new MultiVenueMonitor();
    const coordinator = new VenueCoordinator(null); // No server for this test
    const aggregator = new MetricsAggregator();

    // Register venues
    monitor.registerVenue('studio-1', { name: 'Studio 1', cameras: [{}, {}] });
    monitor.registerVenue('studio-2', { name: 'Studio 2', cameras: [{}] });

    // Create playback controllers
    const mockControllers = {};
    for (const venueId of ['studio-1', 'studio-2']) {
      mockControllers[venueId] = {
        play: () => {},
        pause: () => {},
        stop: () => {},
        seek: (t) => {},
        getState: () => ({
          progress: Math.floor(Math.random() * 100),
          isPlaying: false,
          currentScenario: 'Test Scenario',
        }),
      };

      coordinator.registerVenue(venueId, { name: venueId }, mockControllers[venueId]);
      aggregator.registerVenue(venueId);
    }

    // Simulate playback
    for (let i = 0; i < 3; i++) {
      monitor.updateVenueState('studio-1', {
        status: 'running',
        progress: i * 30,
        currentScenario: 'Talk Show',
      });

      monitor.addVenueEvent('studio-1', { type: 'camera_move', cameraId: 'cam-1' });

      aggregator.recordVenueEvent('studio-1', 10 + i);
      aggregator.collectSystemSample({});
    }

    // Verify data flow
    const overview = monitor.getSystemOverview();
    assert.strictEqual(overview.venues.totalVenues, 2);

    const systemMetrics = aggregator.getSystemMetrics();
    assert.ok(systemMetrics.summary);

    coverage.op('pisim.integration.workflow', meta.id);
  });

  test('simulates realistic broadcast with all P7 components', () => {
    // Setup monitors and metrics
    const monitor = new MultiVenueMonitor();
    const aggregator = new MetricsAggregator();

    // Register 3 studios
    for (let i = 1; i <= 3; i++) {
      const venueId = `studio-${i}`;
      monitor.registerVenue(venueId, {
        name: `Studio ${i}`,
        cameras: Array(2 + i).fill({}),
      });
      aggregator.registerVenue(venueId);
    }

    // Simulate broadcast events
    const scenarios = [
      'Talk Show',
      'News Broadcast',
      'Live Concert',
    ];

    for (let time = 0; time < 100; time += 10) {
      for (let i = 1; i <= 3; i++) {
        const venueId = `studio-${i}`;
        const progress = time;
        const status = time === 0 ? 'ready' : time >= 100 ? 'complete' : 'running';

        monitor.updateVenueState(venueId, {
          status,
          progress,
          currentScenario: scenarios[i - 1],
        });

        // Simulate events
        if (time % 20 === 0) {
          monitor.addVenueEvent(venueId, {
            type: 'camera_move',
            cameraId: `cam-${(time / 20) % 3}`,
          });
        }

        // Record performance
        aggregator.recordVenueEvent(venueId, 5 + Math.random() * 20);
      }

      aggregator.collectSystemSample({});
    }

    // Verify comprehensive data
    const stats = monitor.getAggregateStats();
    assert.strictEqual(stats.totalVenues, 3);
    assert.ok(stats.totalEvents > 0);

    const metrics = aggregator.getSystemMetrics();
    assert.ok(metrics.summary.sampleCount > 0);

    const comparison = monitor.getVenueComparison();
    assert.ok(comparison.eventStats.total > 0);

    coverage.manifest('integration', 'pisim', meta.id);
  });
});
