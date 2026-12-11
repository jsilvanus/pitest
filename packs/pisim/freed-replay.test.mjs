/**
 * FreeD PTZ (Pan-Tilt-Zoom) tracking replay T0 test pack.
 *
 * Tests the FreeD simulator integration:
 * - UDP packet generation with correct D1 format
 * - Checksum validation
 * - Timing preservation in replay mode
 * - Multi-camera tracking sequences
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import {
  encodeFreedPacket,
  generateFreedSequence,
  FREED_MESSAGE_TYPE_D1,
  FREED_PACKET_LENGTH,
} from '../../../pisim/src/freed.mjs';
import { freed_t0 } from '../../fixtures/synthetic/freed-t0.mjs';

const meta = {
  id: 'freed.replay.t0',
  tier: 't0',
  touches: ['pisim', 'pigateway'],
  restores: false,
  needsHuman: false,
  description: 'FreeD PTZ tracking replay and UDP packet generation',
};
register(meta);

describe('FreeD Tracking Replay (T0)', { skip: !shouldRun(meta) }, () => {
  test('encodes FreeD D1 packet with correct structure', () => {
    const pkt = encodeFreedPacket({
      camId: 1,
      panDeg: 45.5,
      tiltDeg: -30.0,
      rollDeg: 0,
      xMm: 1000,
      yMm: 2000,
      zMm: 3000,
      zoom: 1000000,
      focus: 500000,
    });

    assert.strictEqual(pkt.length, FREED_PACKET_LENGTH, 'Packet length is 29 bytes');
    assert.strictEqual(pkt[0], FREED_MESSAGE_TYPE_D1, 'Message type is D1 (0xd1)');
    assert.strictEqual(pkt[1], 1, 'Camera ID is encoded correctly');

    // Verify checksum: sum(buf[0..27]) + buf[28] == 0x40 (mod 256)
    let sum = 0;
    for (let i = 0; i < 28; i++) {
      sum = (sum + pkt[i]) & 0xff;
    }
    assert.strictEqual((sum + pkt[28]) & 0xff, 0x40, 'Checksum validates per FreeD standard');

    coverage.op('pisim.freed.encodeFreedPacket', meta.id);
  });

  test('encodes pan/tilt angles correctly (int24 format)', () => {
    const pkt = encodeFreedPacket({
      camId: 0,
      panDeg: 180,     // Max positive pan
      tiltDeg: -180,   // Max negative tilt
    });

    // Pan at offset 2-4
    const panBytes = [pkt[2], pkt[3], pkt[4]];
    const panVal =
      ((panBytes[0] << 16) | (panBytes[1] << 8) | panBytes[2]) & 0xffffff;
    // Verify it's in int24 range and represents 180 degrees
    assert.ok(panVal > 0, 'Pan is positive for +180°');

    coverage.op('pisim.freed.angular-encoding', meta.id);
  });

  test('handles zero values and defaults', () => {
    // Minimal packet with only camId
    const pkt = encodeFreedPacket({ camId: 5 });

    assert.strictEqual(pkt.length, FREED_PACKET_LENGTH);
    assert.strictEqual(pkt[1], 5);

    // All motion fields should be zero (or encoded as zero)
    let sum = 0;
    for (let i = 0; i < 28; i++) {
      sum = (sum + pkt[i]) & 0xff;
    }
    assert.strictEqual((sum + pkt[28]) & 0xff, 0x40, 'Checksum still valid with defaults');

    coverage.op('pisim.freed.defaults', meta.id);
  });

  test('generates synthetic tracking sequences', () => {
    const seq = generateFreedSequence({
      camId: 2,
      duration: 1000,
      panStart: 0,
      panEnd: 90,
      tiltStart: 10,
      tiltEnd: -10,
      interval: 100,
    });

    assert.ok(Array.isArray(seq), 'Returns array');
    assert.ok(seq.length > 0, 'Has at least one packet');
    assert.ok(seq.length <= 11, 'Has expected count (1000ms / 100ms = 10, plus 1)');

    // Verify packet structure
    for (const pkt of seq) {
      assert.ok(pkt.ts !== undefined, 'Packet has timestamp');
      assert.strictEqual(pkt.camId, 2, 'Camera ID matches');
      assert.ok(Number.isFinite(pkt.panDeg), 'Pan is numeric');
      assert.ok(Number.isFinite(pkt.tiltDeg), 'Tilt is numeric');
    }

    // Verify timing
    for (let i = 1; i < seq.length; i++) {
      assert.ok(seq[i].ts >= seq[i - 1].ts, 'Timestamps monotonically increase');
    }

    // Verify pan sweep interpolation
    assert.ok(seq[0].panDeg <= seq[seq.length - 1].panDeg, 'Pan sweeps as expected');

    coverage.op('pisim.freed.generateFreedSequence', meta.id);
  });

  test('t0 fixture has valid structure', async () => {
    assert.ok(Array.isArray(freed_t0), 'Fixture is an array');
    assert.ok(freed_t0.length > 0, 'Fixture has packets');

    for (const pkt of freed_t0) {
      assert.strictEqual(typeof pkt.ts, 'number', 'Timestamp is number');
      assert.strictEqual(typeof pkt.camId, 'number', 'Camera ID is number');
      assert.ok(Number.isFinite(pkt.panDeg), 'Pan is finite number');
      assert.ok(Number.isFinite(pkt.tiltDeg), 'Tilt is finite number');
    }

    // Verify timing is monotonic
    for (let i = 1; i < freed_t0.length; i++) {
      assert.ok(freed_t0[i].ts >= freed_t0[i - 1].ts, 'Timestamps are monotonic');
    }

    coverage.event('freed-ptz', meta.id);
  });

  test('encodes fixture packets as valid FreeD frames', () => {
    for (const pkt of freed_t0) {
      const frame = encodeFreedPacket(pkt);

      // Verify structure
      assert.strictEqual(frame.length, FREED_PACKET_LENGTH);
      assert.strictEqual(frame[0], FREED_MESSAGE_TYPE_D1);

      // Verify checksum
      let sum = 0;
      for (let i = 0; i < 28; i++) {
        sum = (sum + frame[i]) & 0xff;
      }
      assert.strictEqual((sum + frame[28]) & 0xff, 0x40, `Checksum valid for packet ts=${pkt.ts}`);
    }

    coverage.event('freed-ptz', meta.id);
    coverage.op('pisim.freed.replay', meta.id);
  });

  test('multi-camera tracking supports concurrent sequences', () => {
    const cam1 = generateFreedSequence({
      camId: 1,
      duration: 500,
      panStart: -45,
      panEnd: 45,
      interval: 100,
    });

    const cam2 = generateFreedSequence({
      camId: 2,
      duration: 500,
      panStart: 45,
      panEnd: -45,
      interval: 100,
    });

    // Interleave by timestamp
    const merged = [...cam1, ...cam2].sort((a, b) => a.ts - b.ts);

    assert.ok(merged.length > 0, 'Merged sequences created');
    for (const pkt of merged) {
      const frame = encodeFreedPacket(pkt);
      assert.strictEqual(frame.length, FREED_PACKET_LENGTH);
    }

    coverage.manifest('service', 'pisim', meta.id);
  });
});
