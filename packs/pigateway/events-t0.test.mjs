/**
 * pigateway: SSE event stream — T0 replay against synthetic fixture
 *
 * This test does NOT connect to a real service; it replays the synthetic
 * fixture through a local event emitter and asserts on the event types.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(__dirname, '../../fixtures/synthetic/gateway-events.jsonl');

const meta = {
  id: 'pigateway.events.t0',
  tier: 't0',
  touches: [],
  restores: false,
  needsHuman: false,
  description: 'SSE event fixture has expected types and shapes (T0 replay)',
};
register(meta);

describe('pigateway SSE events (T0 synthetic replay)', { skip: !shouldRun(meta) }, () => {
  async function loadEvents() {
    const raw = await fs.readFile(FIXTURE, 'utf8');
    return raw.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
  }

  test('fixture has events with required fields', async () => {
    const events = await loadEvents();
    assert.ok(events.length > 0, 'fixture must not be empty');
    for (const ev of events) {
      assert.ok(typeof ev.ts === 'number', `event must have numeric ts: ${JSON.stringify(ev)}`);
      assert.ok(typeof ev.type === 'string', `event must have string type: ${JSON.stringify(ev)}`);
      assert.ok(typeof ev.data === 'object', `event must have object data: ${JSON.stringify(ev)}`);
    }
  });

  test('fixture contains expected event types', async () => {
    const events = await loadEvents();
    const types = new Set(events.map((e) => e.type));
    for (const expected of ['atem', 'camera', 'pivoice', 'transcript']) {
      assert.ok(types.has(expected), `fixture must include ${expected} events (found: ${[...types].join(', ')})`);
      coverage.event(expected, meta.id);
    }
  });

  test('atem events have required fields', async () => {
    const events = await loadEvents();
    const atemEvents = events.filter((e) => e.type === 'atem');
    assert.ok(atemEvents.length > 0, 'fixture must have at least one atem event');
    for (const ev of atemEvents) {
      assert.ok('programInput' in ev.data, 'atem event must have programInput');
      assert.ok('previewInput' in ev.data, 'atem event must have previewInput');
    }
  });

  test('pivoice events have activity field', async () => {
    const events = await loadEvents();
    const pvEvents = events.filter((e) => e.type === 'pivoice');
    assert.ok(pvEvents.length > 0, 'fixture must have pivoice events');
    for (const ev of pvEvents) {
      assert.ok(
        ['speech', 'music', 'silence', 'noise'].includes(ev.data.activity),
        `pivoice activity must be a known value, got: ${ev.data.activity}`,
      );
    }
  });
});
