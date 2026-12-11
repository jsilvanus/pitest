# T0 Test Writing Guidelines

## Overview

T0 tests are **simulated, replay-based tests** that run against the pisim simulator without requiring real hardware. They use:
- Synthetic event fixtures (JSONL files)
- Pre-recorded telemetry data
- Locally-running services in `PIGATEWAY_MODE=simulation`

T0 tests are ideal for CI/CD pipelines and can run any time, without coordination with the venue schedule.

---

## Test Structure

### Basic Template

```javascript
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';

const meta = {
  id: 'my.feature.t0',              // Unique test ID
  tier: 't0',                        // Must be 't0'
  touches: ['pigateway', 'pivoice'], // Services tested
  restores: false,                   // Cleanup not needed for T0
  needsHuman: false,
  description: 'What this test verifies',
};
register(meta);

describe('My T0 Test', { skip: !shouldRun(meta) }, () => {
  // Tests here
});
```

### Key Requirements

1. **Register metadata** at module load time (not in tests)
2. **Skip tests** if `shouldRun(meta)` returns false (allows tier ceiling enforcement)
3. **Use coverage tracking** to record what your test covers
4. **Keep tests isolated** — each test should be runnable independently
5. **No side effects** — tests should not affect other tests or the venue

---

## Common Patterns

### Pattern 1: Fixture-Based Tests

Load data from a JSONL fixture file and validate structure:

```javascript
import fs from 'node:fs/promises';
import path from 'node:path';

async function loadFixture(filename) {
  const raw = await fs.readFile(path.join(__dirname, `../../fixtures/synthetic/${filename}`), 'utf8');
  return raw.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
}

test('fixture has expected structure', async () => {
  const events = await loadFixture('events-t0.jsonl');
  assert.ok(events.length > 0);
  for (const ev of events) {
    assert.ok(ev.ts !== undefined);
    assert.ok(ev.type);
    assert.ok(ev.data);
    coverage.event(ev.type, meta.id);
  }
});
```

### Pattern 2: Event Injection

Inject events into pigateway's simulation endpoint:

```javascript
async function injectEvent(event, url = 'http://127.0.0.1:3000/api/v1/sim/ingest') {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: event.type, data: event.data }),
    signal: AbortSignal.timeout(2000),
  });
  return res.ok;
}

test('atem events can be injected', async () => {
  const events = await loadFixture('events-t0.jsonl');
  const atemEvents = events.filter(e => e.type === 'atem');
  
  for (const ev of atemEvents) {
    const ok = await injectEvent(ev);
    assert.ok(ok, `should inject ${ev.type} event`);
    coverage.event('atem', meta.id);
  }
});
```

### Pattern 3: Gateway Health Verification

Check that services are running:

```javascript
test('gateway is healthy', async () => {
  const res = await fetch('http://127.0.0.1:3000/health', {
    signal: AbortSignal.timeout(2000),
  });
  assert.ok(res.ok, 'health endpoint should respond');
  const data = await res.json();
  assert.ok(data.status);
  coverage.op('pigateway.GET./health', meta.id);
});
```

### Pattern 4: Manifest Validation

Verify manifest structure matches expectations:

```javascript
import { loadManifest } from '../../src/loader.mjs';

test('manifest has expected chains', async () => {
  const { manifest } = await loadManifest();
  if (!manifest) return; // Optional for T0 tests
  
  const chain = manifest.chains?.find(c => c.id === 'captions');
  assert.ok(chain, 'captions chain must exist');
  coverage.manifest('chain', 'captions', meta.id);
});
```

### Pattern 5: Timing Validation

Verify event timing is consistent:

```javascript
test('events have monotonic timestamps', async () => {
  const events = await loadFixture('events-t0.jsonl');
  let prevTs = -1;
  
  for (const ev of events) {
    assert.ok(ev.ts >= prevTs, `timestamps must be monotonic: ${prevTs} → ${ev.ts}`);
    prevTs = ev.ts;
  }
});
```

---

## Coverage Tracking

### Recording Coverage

Call `coverage.xxx()` in your tests to track what you've verified:

```javascript
// Mark an OpenAPI operation as tested
coverage.op('pigateway.POST./api/v1/sim/ingest', meta.id);

// Mark an SSE event type as tested
coverage.event('atem', meta.id);
coverage.event('pivoice-activity', meta.id);

// Mark a CLI command as tested
coverage.cli('pigateway:status', meta.id);

// Mark a manifest entry as tested
coverage.manifest('service', 'pigateway', meta.id);
coverage.manifest('chain', 'captions', meta.id);
coverage.manifest('device', 'local-pi', meta.id);
```

### Format Rules

- **Operation IDs**: `<service>.<METHOD>.<path>` or `<service>.<METHOD>.<path> (<description>)`
- **Event types**: Just the type name, e.g. `atem`, `pivoice-activity`, `transcript`
- **CLI commands**: `<service>:<subcommand>`, e.g. `pigateway:status`
- **Manifest entries**: `<type>:<id>` where type is `service`, `chain`, `device`

---

## Best Practices

### ✅ DO

1. **Use fixtures** — load test data from JSONL files in `fixtures/synthetic/`
2. **Test structure, not behavior** — verify data shapes, timing, presence
3. **Skip gracefully** — always use `skip: !shouldRun(meta)` on describe blocks
4. **Document clearly** — explain what scenario each test covers
5. **Keep tests small** — one assertion per test when possible
6. **Record coverage** — call `coverage.xxx()` for every piece you verify
7. **Handle timeouts** — use `AbortSignal.timeout()` on all fetch calls
8. **Clean up gracefully** — stop spawned processes in `after()` hooks

### ❌ DON'T

1. **Don't use real services** — T0 must be fully simulated
2. **Don't require VENUE_PROFILE_PATH** — make it optional
3. **Don't start multiple services** — coordinate via `before()`/`after()` hooks
4. **Don't assert on external state** — only verify injected events work
5. **Don't assume timing** — human action may delay event delivery
6. **Don't skip registration** — `register()` must run at module load
7. **Don't hardcode ports** — use env vars or allow overrides
8. **Don't leave processes running** — always kill children in cleanup

---

## Running T0 Tests

### Direct node test runner

```bash
# Run all T0 tests
npm run test:t0

# Run specific test file
node --test packs/pisim-integration.test.mjs

# Run with verbose output
node --test packs/*.test.mjs --verbose
```

### Via pitest CLI with simulator

```bash
# Start pisim and run T0 tests
pitest run --tier t0 --simulator --simulator-profile ./venue-profile.yaml

# Or via environment variable
PISIM_MODE=up pitest run --tier t0

# Plan what would run (dry-run)
pitest plan --tier t0
```

### In CI/CD

```yaml
# GitHub Actions example
- name: Run T0 tests (simulator mode)
  run: |
    cd pitest
    npm install
    npm run test:t0  # Uses PITEST_MAX_TIER=t0 from scripts
```

---

## Fixture Format

### Event JSONL Format

Each line is a JSON object with:
- `ts` (number): milliseconds since start (monotonic)
- `type` (string): event type (atem, pivoice, transcript, etc.)
- `data` (object): event-specific payload

```jsonl
{"ts": 0, "type": "atem", "data": {"programInput": 1, "previewInput": 2}}
{"ts": 100, "type": "pivoice-activity", "data": {"activity": "silence", "confidence": 0.98}}
{"ts": 500, "type": "matrix", "data": {"from": "cam1", "to": "output1"}}
```

### Telemetry JSONL Format

Each line represents a UDP packet:
- `ts` (number): milliseconds since start
- `activity` (string): silence | speech | music | noise
- `confidence` (number): 0.0–1.0
- `speaker` (string, optional): speaker identifier

```jsonl
{"ts": 0, "activity": "silence", "confidence": 0.98}
{"ts": 2000, "activity": "speech", "confidence": 0.91, "speaker": "speaker1"}
{"ts": 4000, "activity": "music", "confidence": 0.88}
```

---

## Example: Writing a New T0 Test Pack

**Goal**: Test piswitch video routing

```javascript
// packs/piswitch-routing.test.mjs
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';

const meta = {
  id: 'piswitch.routing.t0',
  tier: 't0',
  touches: ['piswitch'],
  restores: false,
  description: 'Video routing events are injected correctly',
};
register(meta);

async function loadFixture() {
  const raw = await fs.readFile(
    path.join(__dirname, '../../fixtures/synthetic/events-t0.jsonl'),
    'utf8'
  );
  return raw.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
}

describe('piswitch routing (T0)', { skip: !shouldRun(meta) }, () => {
  test('matrix routing events have required fields', async () => {
    const events = await loadFixture();
    const routes = events.filter(e => e.type === 'matrix');
    
    assert.ok(routes.length > 0, 'fixture must have matrix events');
    for (const route of routes) {
      assert.ok(route.data.from, 'routing must have source');
      assert.ok(route.data.to, 'routing must have destination');
      coverage.event('matrix', meta.id);
    }
  });

  test('piswitch health check passes', async () => {
    // Note: requires piswitch to be running in simulation mode
    // In practice, this would be started in a before() hook
    const res = await fetch('http://127.0.0.1:3103/health', {
      signal: AbortSignal.timeout(2000),
    }).catch(() => null);
    
    if (res) {
      assert.ok(res.ok, 'piswitch should be healthy');
      coverage.op('piswitch.GET./health', meta.id);
    }
  });
});
```

---

## Troubleshooting

### Test times out

- Check gateway is running: `curl http://127.0.0.1:3000/health`
- Check simulation endpoint: `curl http://127.0.0.1:3000/api/v1/sim/status`
- Use shorter timeout in development: `AbortSignal.timeout(500)`

### Fixture parsing fails

- Verify JSONL has one JSON object per line (no extra whitespace)
- Check for valid JSON: `cat fixture.jsonl | jq . > /dev/null`
- Ensure numeric `ts` and `confidence` fields (not strings)

### Coverage not recorded

- Call `coverage.xxx()` **inside** a test (not at module level)
- Use correct format: `coverage.event('typename', meta.id)` (not `'event.typename'`)
- Check `PITEST_COVERAGE_FILE` env var is set if using `pitest coverage`

### Process cleanup issues

- Ensure `after()` hook calls `kill('SIGTERM')` then waits for `exit`
- Use `setTimeout(..., 3000)` to `kill('SIGKILL')` if SIGTERM doesn't work
- Check `ps` or Task Manager for zombie processes

---

## References

- **Fixture files**: `pitest/fixtures/synthetic/`
- **Test registry**: `pitest/src/registry.mjs`
- **Coverage tracking**: `pitest/src/coverage.mjs`
- **Existing tests**: `pitest/packs/*.test.mjs`
- **Simulator docs**: `pisim/README.md`
