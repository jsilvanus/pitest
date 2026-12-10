# pitest

End-to-end test harness for the Pi production ecosystem.

Reads `venue-profile.yaml` at run time via `VENUE_PROFILE_PATH`. Public repo — no real IPs or private data.

## Tiers

| Tier | Name | When allowed | Touches |
|------|------|-------------|--------|
| T0 | Simulated/replay | Any time, CI | Nothing real |
| T1 | Read-only venue | Outside service windows | Reads only |
| T2 | Safe actuation | Outside service windows; Juha informed | Video side, no sound, restores state |
| T3 | Gated | Juha present; per-action typed confirmation | Sound, PA, YouTube, ATEM program |
| T4 | Heavy/batch | Outside quiet windows | GPU/CPU jobs |

## Quick start

```sh
npm install

# T0 (simulated, no hardware needed):
npm run test:t0

# Plan what would run at T1 (requires VENUE_PROFILE_PATH):
VENUE_PROFILE_PATH=/path/to/venue-profile.yaml node bin/pitest.mjs plan --tier t1

# Run T1 tests:
VENUE_PROFILE_PATH=/path/to/venue-profile.yaml node bin/pitest.mjs run --tier t1

# Coverage gaps:
VENUE_PROFILE_PATH=/path/to/venue-profile.yaml node bin/pitest.mjs coverage
```

## Structure

```
pitest/
  bin/pitest.mjs            CLI: plan | run | report | coverage | record
  src/policy.mjs            Tier + window + gate engine (reads manifest.policy)
  src/gates.mjs             Typed confirmation prompts, PA double-yes
  src/finalizers.mjs        pigateway restart guard, state restore, crash hooks
  src/audit.mjs             HTTP touch audit (fails T1 on non-GET)
  src/coverage.mjs          OpenAPI / CLI / event / manifest coverage
  src/report.mjs            JSON, Markdown, JUnit, ledger progress
  src/registry.mjs          Test registry (plan + shouldRun filtering)
  src/loader.mjs            venue-profile.yaml loader
  src/windows.mjs           Helsinki quiet-window checking
  packs/<service>/          Per-service test packs
  packs/chains/             Cross-app chain tests
  fixtures/synthetic/       Tiny public fixtures (no real IPs)
```

## Writing tests

Every test file registers its metadata and uses `shouldRun()` to skip if the tier is too high:

```js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';

const meta = {
  id: 'myservice.my-operation',
  tier: 't1',
  touches: ['myservice'],
  restores: false,
  needsHuman: false,
  ledgerId: 'L042',
  openapiOp: 'GET /api/v1/status (myservice)',
  description: 'GET /api/v1/status returns 200',
};
register(meta);

describe('myservice status', { skip: !shouldRun(meta) }, () => {
  test('status endpoint returns 200', async () => {
    const res = await fetch('http://127.0.0.1:3200/api/v1/status');
    assert.equal(res.status, 200);
    coverage.op(meta.openapiOp, meta.id);
    coverage.manifest('service', 'myservice', meta.id);
  });
});
```

## Policy rules (always enforced)

- No TTS/test audio to speakers
- Projectors are never pinged (`untestable: reason` in manifest)
- A test that stops pigateway **must** register `pigatewayRestartGuard()` as a finalizer
- "Stop" from Juha = stop acting, all finalizers still run
- YouTube: only private/unlisted throwaway broadcasts; quota counter; abort over ceiling
- T3 PA/sound: double-yes confirmation (ask → yes → restate exact change → second yes)
