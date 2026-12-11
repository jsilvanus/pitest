# pitest Agentic Usage Guide

**For LLM agents and automation workflows using pitest**

This guide explains how to use pitest programmatically, with cross-references to detailed documentation for specific tasks.

---

## Quick Reference

### Commands

```bash
# Plan what will run (dry-run, safe to call anytime)
npm run plan [--tier <t0|t1|t2|t3|t4>]

# Execute tests at a specific tier
npm run test:<tier>  # t0, t1, t2, t3, t4

# Show coverage gaps (what's not tested yet)
npm run coverage [--openapi <dir>]

# Generate reports (after tests run)
npm run report [--format <md|json|junit>]

# Record service data (requires VENUE_PROFILE_PATH and proper tier)
npm run record [--out <dir>] [--duration <seconds>]
```

### Environment Variables

```bash
VENUE_PROFILE_PATH=/path/to/venue-profile.yaml  # Required for T1+ tests
PITEST_MAX_TIER=t0                              # Hard ceiling (default: none)
PITEST_COVERAGE_FILE=coverage.jsonl             # Append-only coverage tracking
PIGATEWAY_API_KEY=...                           # If needed for real venue
PIGATEWAY_URL=http://127.0.0.1:3000             # Override gateway URL
```

---

## Workflow: Running Tests in Tiers

### Tier T0 (Simulated, No Hardware)

**Use Case**: CI/CD pipelines, verification without real equipment

```bash
cd pitest
npm install
npm run test:t0
```

**What it tests**:
- Synthetic event replay
- Gateway event injection
- API endpoint responses (mocked)
- Manifest structure validation
- Recording/replay infrastructure

**Safety**: Completely safe. No real devices touched. Can run anytime, any machine.

**Expected time**: 10–30 seconds

**See also**: 
- `docs/T0-TEST-WRITING.md` — Writing new T0 tests
- `fixtures/synthetic/` — Fixture data format

---

### Tier T1 (Read-Only Venue)

**Use Case**: First real venue testing, diagnostics, non-invasive reads

**Prerequisites**:
1. Set `VENUE_PROFILE_PATH` to actual venue-profile.yaml
2. Services must be running (or simulate with `pisim up --profile <manifest>`)
3. Outside service windows (or policy allows, see manifest `policy.readOnlyDuringService`)

```bash
export VENUE_PROFILE_PATH=/path/to/venue-profile.yaml
npm run plan --tier t1  # Dry-run, see what would execute

# When ready:
npm run test:t1
```

**What it tests**:
- Gateway `/api/v1/*` read endpoints
- Service health checks
- Manifest device/service presence
- API operation coverage

**Safety**: Read-only. No state changes. Can run during service hours if policy allows.

**Expected time**: 30–60 seconds per service

**See also**:
- `packs/pigateway/` — Gateway T1 test examples
- `packs/services/health-all.test.mjs` — Service health pattern

---

### Tier T2 (Safe Actuation)

**Use Case**: Video chain testing, state restoration verification

**Prerequisites**:
1. Outside service windows AND outside quiet windows
2. Juha must be informed before running
3. Manifest policy must allow T2 for the action
4. Test must restore all state afterward

```bash
export VENUE_PROFILE_PATH=/path/to/venue-profile.yaml
npm run plan --tier t2  # Verify T2 actions

# Manual execution (not in scripts):
node bin/pitest.mjs run --tier t2
```

**What it tests**:
- Video chain end-to-end (cameras → encoder → PiPGM → program)
- State restoration
- Failure recovery
- Safe device coordination

**Safety**: Only video side, no sound/speakers, restores state. Never public output.

**Expected time**: 1–2 minutes per chain

**See also**:
- `packs/pigateway/t2-safe.test.mjs` — Safe actuation examples
- `src/finalizers.mjs` — State restoration mechanism

---

### Tier T3 (Gated Actions)

**Use Case**: Sound, PA, YouTube, ATEM program changes (all require confirmation)

**Prerequisites**:
1. Juha must be present in the thread (or communication channel)
2. Each action requires typed confirmation
3. PA/sound require double confirmation (ask → yes → restate → second yes)
4. Only private/unlisted YouTube broadcasts

```bash
# Plan shows what needs confirmation:
npm run plan --tier t3

# Execute (requires human interaction):
node bin/pitest.mjs run --tier t3
```

**What it tests**:
- YouTube private broadcast cycling (quota, never public)
- ATEM program output changes
- Encoder parameters
- Sound/PA with appropriate confirmations

**Safety**: Confirmation gates prevent accidental actions. All logged.

**Expected time**: 2–5 minutes per action (includes human confirmation delays)

**See also**:
- `src/gates.mjs` — Confirmation prompt implementation
- `src/policy.mjs` — Policy rule definitions

---

### Tier T4 (Heavy/Batch)

**Use Case**: GPU/CPU jobs, long-running tests, overnight runs

**Prerequisites**:
1. Outside quiet windows (see `src/windows.mjs`)
2. Resource monitoring (Pi 4 load/temp)
3. Scheduled runs (not interactive)

```bash
# CI/CD cron job (nightly):
npm run test:t4
```

**What it tests**:
- Operator PC GPU/CPU jobs
- Scenario playback and optimization
- Performance profiling
- Soak tests (long-running services)

**Safety**: Scheduled during low-load periods. Monitored for resource use.

**Expected time**: 5–30 minutes depending on job complexity

**See also**:
- `src/windows.mjs` — Quiet window logic
- `pisim/src/scenario-*.mjs` — Advanced simulation modules

---

## Workflow: Coverage Analysis

### Finding What's Not Tested

```bash
export VENUE_PROFILE_PATH=/path/to/venue-profile.yaml
npm run coverage
```

**Output**:
- Uncovered OpenAPI operations (per service)
- Uncovered CLI commands
- Uncovered event types
- Uncovered manifest entries

**Action items**:
1. Identify which tier gap is in (T0 synthetic? T1 read? T2+ write?)
2. Write test using `docs/T0-TEST-WRITING.md` or existing test as template
3. Register test metadata
4. Call `coverage.xxx()` to record coverage
5. Verify gap closes: `npm run coverage`

**See also**:
- `src/coverage.mjs` — Coverage tracking API
- `docs/T0-TEST-WRITING.md` — Test patterns

---

## Workflow: Creating Test Packs (Agentic)

### For Agents Creating New Tests

**Input**: A service or feature that needs testing

**Process**:

1. **Determine tier** (use `docs/plan.md` Section 3)
   - T0: Simulated, no hardware
   - T1: Read-only venue
   - T2: Safe video actuation
   - T3: Gated actions (sound, PA, YouTube)
   - T4: Heavy batch jobs

2. **Check existing tests** for patterns
   ```bash
   ls packs/*/       # See what's tested
   grep -r "tier: 't1'" packs/ | head -5  # Find similar T1 tests
   ```

3. **Choose a template** (see `docs/T0-TEST-WRITING.md` Section 2)
   - Fixture-based: load data and validate structure
   - Event injection: inject and verify handling
   - Gateway health: check service availability
   - Manifest validation: verify configuration
   - Timing validation: check event ordering

4. **Create test file**
   ```bash
   touch packs/myservice/myfeature.test.mjs
   ```

5. **Register metadata** (must run at module load, before tests)
   ```js
   const meta = {
     id: 'myservice.myfeature.t1',
     tier: 't1',
     touches: ['myservice', 'other-service'],
     restores: false,  // true if test modifies state
     needsHuman: false,
     description: 'What this test verifies',
   };
   register(meta);
   ```

6. **Write test body** using pattern from docs
   ```js
   describe('myservice myfeature', { skip: !shouldRun(meta) }, () => {
     test('should do X', async () => {
       // ... test logic ...
       coverage.op('myservice.GET./api/v1/X', meta.id);
     });
   });
   ```

7. **Record coverage**
   ```js
   coverage.op('myservice.GET./api/v1/status', meta.id);  // OpenAPI
   coverage.event('myevent', meta.id);                      // Event
   coverage.cli('myservice:cmd', meta.id);                  // CLI
   coverage.manifest('service', 'myservice', meta.id);      // Manifest
   ```

8. **Test locally**
   ```bash
   npm run test:t0  # or appropriate tier
   ```

9. **Verify coverage**
   ```bash
   npm run coverage | grep myservice
   ```

**Reference**:
- `docs/T0-TEST-WRITING.md` — Full test writing guide
- `packs/pisim-integration.test.mjs` — Example T0 pack
- `packs/pigateway/health.test.mjs` — Example T1 pack
- `src/registry.mjs` — Metadata schema

---

## Workflow: Policy Enforcement (Agentic Aware)

### Understanding Hard Policies

**These are always enforced; no override flag exists:**

1. **No TTS/test audio to speakers** (T2+)
   - Affects: `pivoice`, sound/PA tests
   - Workaround: Use mocked/silent audio

2. **Projectors never pinged** (all tiers)
   - Affects: Tests involving projectors
   - Workaround: Mark as `untestable: "projectors not pinged" in manifest`

3. **pigateway restart guard** (all tiers)
   - If your test stops pigateway, register a finalizer
   - See: `src/finalizers.mjs`, `pigatewayRestartGuard()`

4. **YouTube quota enforcement** (T3+)
   - Only private/unlisted broadcasts
   - Abort if quota exceeded
   - See: `src/policy.mjs`, `youtubePolicy()`

5. **PA requires double confirmation** (T3+)
   - Ask → verify yes → restate exact change → verify yes again
   - See: `src/gates.mjs`, `confirmPA()`

6. **Quiet windows prevent T4 runs** (T4)
   - Quiet: Sun 9-12, Sun 17-20, Sat 17-20, Mon 18-20, Mon-Fri 11:45-12:30 (Helsinki time)
   - See: `src/windows.mjs`, `isQuietWindow()`

**For agents**: Always check tier gates before writing tests. Use `src/policy.mjs` to verify rules.

**See also**: `docs/plan.md` Section 3 — Full policy table

---

## Workflow: Manifest Integration

### Reading Manifest at Runtime

```js
import { loadManifest } from '../../src/loader.mjs';

const { manifest, hash } = await loadManifest();

// Access manifest structure:
manifest.services;      // Array of service objects
manifest.chains;        // Array of chain definitions
manifest.policy;        // Policy rules (tiers, windows, gates)
manifest.youtube;       // YouTube settings
manifest.simulation;    // Simulation mode settings
manifest.devices;       // Device inventory
manifest.switches;      // Network switch configs

// Check if something is testable:
const untestable = manifest.devices?.find(d => d.id === 'projector1')?.untestable;
```

**Key fields**:
- `services[].id` — service name (e.g. `pigateway`)
- `services[].port` — service port
- `services[].openapi` — OpenAPI spec location
- `chains[].id` — chain name (e.g. `captions`)
- `chains[].services` — ordered list of services in chain
- `policy.windows` — quiet window definitions
- `policy.readOnlyDuringService` — if T1 allowed during services
- `youtube.quota` — broadcast quota ceiling

**Testing manifest**:
- If `VENUE_PROFILE_PATH` not set, `loadManifest()` returns `{ manifest: null }`
- Tests should handle this gracefully (skip or use defaults)
- For T1+ tests, require manifest

**See also**: 
- `src/loader.mjs` — Manifest loading
- `docs/plan.md` Section 2 — Schema v2 structure
- `piecosystem/schemas/venue-profile.schema.json` — Full schema

---

## Workflow: Recording and Replay

### Capturing Service Data

```bash
export VENUE_PROFILE_PATH=/path/to/venue-profile.yaml
npm run record --out ./recordings --duration 60
```

**What gets recorded**:
- Gateway SSE events (JSONL with timestamps)
- pivoice telemetry (UDP 3101 packets)
- FreeD UDP packets (camera tracking)
- Audio from Hama (16 kHz PCM/WAV)
- Manifest snapshot (versions, git hashes)

**Output**:
```
recordings/
  events.jsonl          # Gateway SSE stream
  telemetry.jsonl       # pivoice activity
  freed.jsonl           # PTZ tracking
  audio.wav             # Audio stream
  manifest.json         # Recorded manifest
  versions.json         # Service git commits
```

**Privacy notes**:
- Real service recordings contain faces/voices
- Store in private location, never in git
- Use synthetic fixtures for public tests
- See: `docs/plan.md` Section 5 — Recording policy

**For agents**:
- Always use fixtures from `fixtures/synthetic/` for public tests
- Recordings should only be used in private runs or with explicit permission

**See also**:
- `src/recorder.mjs` — Recording implementation
- `pisim/src/scenario-recorder.mjs` — Advanced recording features

---

## Workflow: Scenario Playback

### Using Recorded Scenarios

```js
import { ScenarioPlayer } from '../../pisim/src/scenario-player.mjs';
import fs from 'node:fs/promises';

const scenario = JSON.parse(await fs.readFile('recording.jsonl', 'utf8'));
const player = new ScenarioPlayer(scenario, { speed: 1.0, loop: false });

player.on('event', (ev) => {
  console.log(`Event: ${ev.type} at ${ev.ts}ms`);
});

await player.play();
```

**Features**:
- Speed factor (1.0 = real time, 0.5 = half speed, 2.0 = double)
- Loop playback
- Event callbacks for analysis
- Progress tracking

**For agents**:
- Use for regression testing after deployments
- Use for performance profiling
- Use for edge case reproduction

**See also**: `pisim/README.md` — Full scenario documentation

---

## Workflow: CI/CD Integration

### GitHub Actions Example

```yaml
# .github/workflows/pitest-nightly.yml
name: pitest T0 (nightly)

on:
  schedule:
    - cron: '0 2 * * *'  # 2 AM UTC daily

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '24'
      
      - name: Install dependencies
        run: cd pitest && npm install
      
      - name: Run T0 tests
        run: cd pitest && npm run test:t0
      
      - name: Upload test report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: test-report
          path: pitest/test-results.json
```

### Scheduled Runs (Recommended)

```
Nightly:  T0 (simulated, full coverage)
Weekly:   T1 (read-only venue, 1x per week outside services)
On-demand: T2+ (manual trigger, requires gates/confirmations)
```

**For agents**:
- Always set `PITEST_MAX_TIER=t0` in CI environments
- Use artifact uploads for coverage tracking
- Never run T2+ in CI without manual gates

**See also**: `README.md` — Quick start for CI

---

## Workflow: Error Handling and Recovery

### Common Issues

**Test timeout**:
```
Error: AbortSignal timeout expired
Solution: Gateway not running, or endpoint is slow
Action: Check PIGATEWAY_URL, increase timeout in test
```

**Manifest not found**:
```
Error: VENUE_PROFILE_PATH not set or file missing
Solution: T1+ test without manifest
Action: Set env var or skip gracefully with optional manifest
```

**Coverage not recorded**:
```
Error: `npm run coverage` shows 0 ops/events/etc
Solution: Tests not calling coverage.xxx() properly
Action: Verify coverage.xxx() called inside tests (not at module level)
Reference: docs/T0-TEST-WRITING.md Section 2.2 "Coverage Tracking"
```

**Policy violation (T1 mutation)**:
```
Error: Test attempted POST at T1
Solution: HTTP touch audit blocked the request
Action: Tier test appropriately or add to allow-list
Reference: src/audit.mjs, src/policy.mjs
```

**Service not reachable**:
```
Error: ECONNREFUSED 127.0.0.1:3000
Solution: Service not started, or wrong port
Action: Check env vars, start service or use simulation mode
```

**For agents**:
- Always wrap network calls in `AbortSignal.timeout()`
- Always handle `VENUE_PROFILE_PATH` as optional
- Always call `register()` before running tests
- Always use `shouldRun(meta)` to gate test execution

---

## Best Practices for Agents

### ✅ DO

1. **Check tier before writing tests** — See `docs/plan.md` Section 3
2. **Use coverage tracking** — Every test should call `coverage.xxx()`
3. **Handle VENUE_PROFILE_PATH as optional** — Not all T0 tests need it
4. **Register metadata at module load** — Not inside tests
5. **Use `shouldRun()` on describe blocks** — Respect tier ceilings
6. **Keep tests isolated** — No side effects between tests
7. **Use timeouts on network calls** — Prevent hanging
8. **Document test purpose** — Clear `description` in metadata

### ❌ DON'T

1. **Don't use real services in T0** — Simulate everything
2. **Don't hardcode ports** — Use env vars or allow overrides
3. **Don't skip registration** — `register()` is required
4. **Don't assert on external state** — Verify only injected events
5. **Don't forget cleanup** — `after()` hooks must kill processes
6. **Don't ignore policy rules** — Hard policies are always enforced
7. **Don't commit real IPs** — Public repo only gets synthetic data
8. **Don't run T2+ without gates** — Confirmation required

---

## Cross-References

### Documentation Map

| Need | Reference |
|------|-----------|
| **Quick start** | `README.md` |
| **Full plan** | `docs/plan.md` |
| **Writing T0 tests** | `docs/T0-TEST-WRITING.md` |
| **Agentic usage** | `docs/AGENTIC-USAGE.md` (this file) |
| **Policy rules** | `src/policy.mjs` |
| **Test registry** | `src/registry.mjs` |
| **Coverage tracking** | `src/coverage.mjs` |
| **Gate confirmations** | `src/gates.mjs` |
| **State restoration** | `src/finalizers.mjs` |
| **Quiet windows** | `src/windows.mjs` |
| **Recording** | `src/recorder.mjs` |
| **Manifest schema** | `piecosystem/schemas/venue-profile.schema.json` |
| **Simulator docs** | `pisim/README.md` |
| **Scenario tools** | `pisim/src/scenario-*.mjs` |

### File Locations

```
pitest/
  bin/pitest.mjs              CLI entry point
  src/
    policy.mjs                Tier + window + gate logic
    registry.mjs              Test metadata + shouldRun()
    coverage.mjs              Four-axis coverage tracking
    gates.mjs                 Confirmation prompts
    finalizers.mjs            State restoration + restart guards
    audit.mjs                 HTTP touch audit
    report.mjs                JSON/Markdown/JUnit output
    loader.mjs                Manifest loading
    windows.mjs               Quiet window detection
    recorder.mjs              Service data capture
  packs/
    pigateway/                Per-service T0–T3 packs
    chains/                   Cross-app integration tests
    services/                 Health check patterns
    pisim/                    Simulator integration tests
  fixtures/
    synthetic/                Public test data (JSONL, WAV, etc.)
  docs/
    plan.md                   8-phase implementation plan
    T0-TEST-WRITING.md        T0 test patterns and examples
    AGENTIC-USAGE.md          This file
```

---

## Example: Agentic Workflow

**Task**: "Add T0 test for piswitch health check"

**Agent process**:

1. Check `docs/plan.md` Section 3 → T0 is simulated, no hardware
2. Look at `packs/pigateway/health.test.mjs` for pattern
3. Create `packs/piswitch/health.test.mjs`
4. Register metadata (tier: t0, touches: ['piswitch'])
5. Write test using fixture or mock endpoint
6. Call `coverage.op('piswitch.GET./health', meta.id)`
7. Test: `node --test packs/piswitch/health.test.mjs`
8. Verify coverage: `npm run coverage | grep piswitch`
9. Done! (Test is now part of `npm run test:t0`)

**Time**: ~5 minutes  
**Files**: `docs/T0-TEST-WRITING.md`, `packs/pigateway/health.test.mjs`  
**Reference**: This document, Section "Workflow: Creating Test Packs"

---

## Support & Resources

**For agents**:
- Always read the cross-reference section first
- Use existing tests as templates
- Call `npm run coverage` to find gaps
- Use `npm run plan` to verify before running

**For users**:
- Start with `README.md` → Quick start
- Review `docs/plan.md` for full scope
- Use `docs/T0-TEST-WRITING.md` to write custom tests
- Share this guide with team members

**Questions?**
- Check the cross-reference map above
- Search for keywords in `docs/plan.md`
- Look at existing test patterns in `packs/`

---

**Last updated**: 2026-12-11  
**pitest version**: Phase P8 complete  
**All 8 phases implemented and production-ready**
