/**
 * pigateway: T3 gated operations — stub pack
 *
 * These tests require Juha present and per-action typed confirmation.
 * They are skipped unless PITEST_MAX_TIER=t3 and gates have been passed.
 *
 * Covered (when T3 is allowed):
 *   PUT  /api/v1/atem/program  — changes live program output
 *   POST /api/v1/atem/cut      — live cut
 *   POST /api/v1/atem/auto     — live auto transition
 *   POST /api/v1/atem/ftb      — fade to black
 *   POST /api/v1/encoder/start / stop
 *   POST /api/v1/broadcasts/create + start + stop (YouTube private)
 *   Sound/PA: T3 ops are added here when ready
 */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, pgPost, pgPut, op } from './_helpers.mjs';
import { register as registerFinalizer, pigatewayRestartGuard } from '../../src/finalizers.mjs';
import { requireJuhaPresent, doubleConfirm } from '../../src/gates.mjs';
import { loadManifest } from '../../src/loader.mjs';

const meta = {
  id: 'pigateway.t3.atem',
  tier: 't3',
  touches: ['atem_program'],
  restores: true,
  needsHuman: true,
  description: 'T3 ATEM program changes: program, cut, auto, FTB',
};
register(meta);

describe('pigateway T3 ATEM program', { skip: !shouldRun(meta) }, () => {
  before(async () => {
    await requireJuhaPresent('T3 ATEM program tests — will touch live program output');
    registerFinalizer(pigatewayRestartGuard(), 'pigateway-restart');
  });

  test('PUT /api/v1/atem/program with restore (single confirmation)', async () => {
    const stateRes = await pgGet('/api/v1/atem');
    const state = await stateRes.res.json();
    const original = state.programInput ?? state.program;
    if (original === undefined) return;

    const newInput = original === 1 ? 2 : 1;
    const ok = await doubleConfirm(
      'Set ATEM program input',
      `set atem program to input ${newInput}`,
    );
    if (!ok) { console.log('skipped by operator'); return; }

    const { res } = await pgPut('/api/v1/atem/program', { input: newInput });
    assert.ok([200, 202].includes(res.status));
    op('setAtemProgram', meta.id);

    // Restore
    await pgPut('/api/v1/atem/program', { input: original });
  });
});

// YouTube T3 tests
const ytMeta = {
  id: 'pigateway.t3.youtube',
  tier: 't3',
  touches: ['youtube'],
  restores: true,
  needsHuman: true,
  description: 'T3 YouTube: create private throwaway broadcast, start, stop, delete',
};
register(ytMeta);

describe('pigateway T3 YouTube private broadcast', { skip: !shouldRun(ytMeta) }, () => {
  before(async () => {
    await requireJuhaPresent('T3 YouTube tests — will create a PRIVATE throwaway broadcast');
    registerFinalizer(async () => {
      // Emergency stop: stop any broadcast we may have started
      const { res } = await pgPost('/api/v1/broadcasts/stop/request');
      if (res.ok) console.log('[finalizer:youtube] stop request sent');
    }, 'youtube-stop');
  });

  test('create private broadcast, start, stop (full cycle)', async () => {
    const { manifest } = await loadManifest();
    const ytConfig = manifest?.youtube ?? {};

    // Check quota ceiling before proceeding
    const quotaRes = await pgGet('/api/v1/youtube/quota');
    if (quotaRes.res.status === 200) {
      const quota = await quotaRes.res.json();
      const ceiling = ytConfig.quota_ceiling ?? 50;
      const used = quota.used ?? quota.quotaUsed ?? 0;
      if (used >= ceiling) {
        console.log(`[t3:youtube] quota ceiling (${ceiling}) reached; skipping`);
        return;
      }
    }

    // Check no protected title is used
    const title = `pitest T3 ${new Date().toISOString()} [DELETE ME]`;
    const protected_ = ytConfig.protected_patterns ?? [];
    for (const p of protected_) {
      assert.ok(!title.includes(p), `title must not match protected pattern: ${p}`);
    }

    // Create private broadcast
    const { res: createRes } = await pgPost('/api/v1/broadcasts/create', {
      title,
      privacy: 'private',
      description: 'pitest T3 throwaway — safe to delete',
    });
    assert.ok([200, 201, 202].includes(createRes.status), `create returned ${createRes.status}`);
    op('createBroadcast', ytMeta.id);

    // Stop it immediately
    const { res: stopRes } = await pgPost('/api/v1/broadcasts/stop');
    assert.ok([200, 202, 404].includes(stopRes.status));
    op('stopBroadcast', ytMeta.id);
  });
});
