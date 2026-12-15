# Pi ecosystem end-to-end tests: plan v2 (DRAFT, discussion only, 2026-12-10)

Supersedes e2e-test-plan-2026-12-10.md where they differ. Nothing is implemented until Juha agrees.
Decisions so far (Juha, 12-10): test repo `pitest` (public, Node 24 ESM, node:test; "PyTest" was a speech-to-text slip); pisim is used for simulation; the venue manifest is the single source of truth and gets updated to match reality; schema validation (JSON Schema) wanted; policies are HARD per-tier rules; the verification ledger is only a starting point, the goal is COMPLETE testing; record/replay of a real service is wanted if worth it.

## 1. Pieces and who owns what
| Piece | Repo | Public? | Role |
|---|---|---|---|
| Manifest schema + loader + validator | piecosystem (`schemas/venue-profile.schema.json`, `@pieco/venue` small package) | public | Defines `venue-profile.yaml` schema 2 (backwards compatible with schema 1), exposes `loadVenue()`, `validateVenue()`, policy helpers. Generic example uses 10.0.0.x. |
| Venue manifest (real values) | keskuskirkko `venue-profile.yaml` | private | Source of truth: devices, IPs, ports, services, policy. CI validates against the schema. |
| Simulator | pisim | public | Scenario player, fake auditor, new: `pisim up`, event/UDP/media replay, pivoice telemetry. |
| Test runner + packs | pitest | public, IP-free | Tiers, policy engine, assertions, reports. Reads the manifest at run time (`VENUE_PROFILE_PATH`). |
| Recordings (fixtures) | private storage (pistorage/S3 or keskuskirkko LFS-free storage), not git | private | Captured service data. Public repos only hold tiny synthetic fixtures. |
| Reports | private (keskuskirkko `verification/runs/`) | private | Contain IPs and run history. |

## 2. Manifest becomes the source of truth (schema 2)
Today's `venue-profile.yaml` covers network, switch ports, ATEM, cameras, Atlona, encoder, audio, projectors, AMX, tallies. It does NOT yet cover what the tests need. Additions (all optional so schema 1 files still validate):
- `services:` every Pi/operator-PC/VPS app: id, host (device id), port, health path, openapi path, whether it must work without pigateway, systemd unit, expected version source (main). Fixes known drift (e.g. picam port 3102 in the ledger vs 3300 in older docs; one canonical source).
- `chains:` named end-to-end chains (video, slides, captions, signage, ...) as ordered service/device hops, so chain tests are generated from data.
- `policy:` the hard rules, below.
- `youtube:` test channel/broadcast settings (captions on, Finnish, HTTP POST, latency NORMAL, 30 s delay, PITUBE_DELAY_MS 0), quota ceiling, "never touch" patterns for the scheduled Sunday broadcast.
- `simulation:` which devices pisim/pigateway simulation can stand in for, and which recordings exist.
First job in Phase 0: diff the manifest against what is really deployed on kirkonpi and the operator PC and fix the manifest (drift is a finding, not a test failure).
Schema validation: JSON Schema (draft 2020-12) in piecosystem, YAML manifest validated with ajv in CI of keskuskirkko and piecosystem, plus semantic checks (every referenced device id exists, ports unique per host, every service has an owner device, switch port <-> device ids consistent, policy windows parse).

## 3. Tiers and hard policy
Policy lives in the manifest and is enforced by the runner BEFORE any test body runs; there is no "force" flag that skips it (an override needs a typed reason, is logged and is only valid for the window Juha names).

| Tier | Name | Allowed when | Touches |
|---|---|---|---|
| T0 | Simulated / replay | any time, any machine, CI | nothing real |
| T1 | Read-only venue | outside service windows by default; during services only if policy `readOnlyDuringService: true` and load budget OK | reads only |
| T2 | Safe actuation | outside service windows and quiet windows, Juha informed, every test restores state | video side, no sound, no public output |
| T3 | Gated | Juha present in the thread, per-action typed confirmation | sound (single yes), PA/Sali (double yes: ask, yes, restate exact change, second yes), YouTube, ATEM program, encoder, projectors |
| T4 | Heavy/batch | outside quiet windows (Sun 9-12, Sun 17-20, Sat 17-20, Mon 18-20, Mon-Fri 11:45-12:30 Helsinki) | GPU/CPU jobs on operator PC |
Plus rules that hold in every tier: no TTS/test audio to speakers; projectors never pinged; a test that stops pigateway always restarts it and verifies the AMX link (finalizer also runs on crash/Ctrl-C); "stop" from Juha = stop acting, finalizers run; Pi read-only mode set by Juha drops the run to T1; YouTube only private/unlisted throwaway broadcasts, quota counter, abort over ceiling.
Every test declares `{ tier, touches[], restores, needsHuman, ledgerId?, openapiOp? }`. A test that declares less than it does is a bug: a "touch audit" mode proxies HTTP and fails a T1 run that sends any non-GET (except allowlisted queries).

## 4. Completeness: how we know we test everything
The ledger (190 checks, 78 done) is the seed, not the target. Completeness is measured on four axes, reported on every run:
1. API coverage: for each service, every OpenAPI operation has at least one test (read ops T1, write ops at their tier). pitest compares the service's OpenAPI document with the test registry and prints uncovered operations. (Phase 0 finding: OpenAPI sits at `openapi/` in pigateway, pimatrix, pitube, pivoice, pitimer, pipoe, piprogram; for picam, picontrol, pisound, piswitch, pirundown, pispace, piencoder I did not find it at that path, so Phase 0 locates or adds them.)
2. CLI coverage: every CLI command smoke-tested (`--help` plus one real call per command at its tier).
3. Event coverage: every SSE event type the gateway/apps declare is seen at least once in a replay or live run.
4. Manifest coverage: every device, service, chain and port-switch entry in the manifest is exercised by at least one test, or explicitly marked `untestable: reason` (e.g. projectors, PA).
Plus: "works without pigateway" matrix per app, failure injection (kill dependency, drop network, timeouts), restart/recovery, version = main, log scan for errors, resource budget (Pi 4 load/temp), UI smoke via Playwright for each web UI, security checks (PIN/auth on all listeners, no secrets in logs).
Ledger ids are kept as tags, so the existing manual ledger progress maps onto test results.

## 5. Record and replay of a real service (is it worth it?)
Verdict: YES, worth it, as a new T0-replay tier, with limits.
What it gives: realistic regression data for everything downstream of the devices without hardware or a service: caption chain (pivoice VAD, auditor-stt, pitube timing), sound captions (YAMNet), perception/tracking (video through YOLOX/ByteTrack, pispace raycasting from FreeD), pigateway event bus and picontrol/pirundown/picomposer reactions, caption offset/delay logic, soak tests (long service, memory/CPU of the Pi stack), and regression tests after each deploy.
What it cannot do: replay is open-loop. Commands sent by services do not change the recorded world, so camera moves, presets, ATEM cuts, routing and PoE still need T2/T3 on the real venue (replay can assert that the right command was SENT, not that it worked). Latency of real devices is not reproduced.
What to record (all read-only, safe in T1 conditions, low load: stream copy, no transcode):
- pigateway `/api/v1/events` SSE stream (atem, cameras, amx, pivoice telemetry, transcript, ...) as JSONL with timestamps.
- pivoice telemetry (UDP 3101 to pigateway) and FreeD UDP packets (pcap-like JSONL/binary with timestamps).
- Audio: the Hama capture feed (the STT input), 16 kHz PCM/WAV. Read only, never played to speakers.
- Video: MediaMTX paths (cams, PiPGM1-3, program) as `ffmpeg -c copy` segments, lower-res analysis copies for perception (cameras analyse at 640x480@5fps anyway).
- Manifest + versions snapshot (git commits of every service, manifest hash) so a replay knows what it was recorded against.
Replay: pisim gets `record` (not needed, the recorder lives in pitest as a tiny tool) and `replay` modes: event JSONL back through the gateway ingestion points, UDP replayed at original timing, audio/video fed into MediaMTX as ordinary publishers on the same path names (services cannot tell), audio into auditor-stt via its normal input. Speed factor and loop supported.
Privacy: a real service contains faces and voices of congregation members, and church attendance is special-category data (religious belief). Recommendations: (a) record a rehearsal/staff-only run or a service with the nave cameras excluded, or (b) get parish permission and keep recordings private, never in git, encrypted at rest, retention limit (e.g. 90 days) and no sharing outside the project; (c) keep only the analysis-resolution video and audio needed; (d) public repos only ever get synthetic fixtures. Needs Juha's decision before any recording.
Size: a full service is large; keep two clips per kind (5-10 min: speech, singing/music, silence/transition, camera activity) plus one full-service soak recording, stored outside git.

## 6. pisim changes needed (small, separate PRs in pisim)
1. `pisim up --profile <manifest>`: starts the real services locally from their repos in simulation (pigateway `PIGATEWAY_MODE=simulation` plus local MediaMTX), wired by ports from the manifest `services:` section. Services receive plain config and do not know it is a sim (Juha's rule).
2. Simulated pivoice telemetry (speech/music/silence) from the manifest or from a recording.
3. Replay players (events JSONL, UDP, FreeD, media publishers).
4. Assertions stay in pitest, not pisim; pisim keeps its "refuse non-local targets" safety.
5. Keep the localhost guard; pitest never reuses pisim for real-venue runs.

## 7. pitest structure
```
pitest/
  bin/pitest.mjs            CLI: plan | run --tier tN | report | record | coverage
  src/policy.mjs            tier + window + gate engine (reads manifest.policy)
  src/gates.mjs             typed confirmation prompts, PA double yes
  src/finalizers.mjs        pigateway restart guard, state restore, crash hooks
  src/audit.mjs             HTTP touch audit (fails T1 on non-GET)
  src/coverage.mjs          OpenAPI / CLI / events / manifest coverage
  src/report.mjs            JSON, Markdown, JUnit, ledger progress
  packs/<service>/*.test.mjs   per-service tests (tier-tagged)
  packs/chains/*.test.mjs      cross-app chains from manifest.chains
  fixtures/synthetic/        tiny public fixtures only
```
`pitest plan --tier t2` prints what would run and what it needs from Juha, touching nothing.

## 8. Phases
- P0 Inventory and manifest: run the drift audit (manifest vs deployed), locate every OpenAPI, build the test catalogue from OpenAPI + CLI + manifest + ledger, write the schema 2 proposal. Output: catalogue + manifest PR in keskuskirkko (private) + schema PR in piecosystem.
- P1 Schema + loader + CI validation (piecosystem, keskuskirkko).
- P2 pitest harness: policy engine, gates, finalizers, touch audit, coverage report, T0 against pisim. CI nightly.
- P3 pisim: `up`, pivoice telemetry, replay players.
- P4 T1 packs for all services on kirkonpi + operator PC, first real run report (via a Pi thread, outside services).
- P5 Recording tooling and first recordings (after Juha's privacy decision), replay-based packs (captions, perception, pispace, soak).
- P6 T2 packs (video chain etc.), run with Juha informed.
- P7 T3 packs (YouTube private cycle, ATEM program, encoder, then sound/PA last, each action confirmed).
- P8 T4 packs on operator PC; scheduling (nightly T0, weekly T1, T2+ on demand).
Each phase merges on CI green and continues (drive forward), except T3/T4 runs which need Juha/windows. Per the repo rule, I would ask before substantial work in each repo whether it belongs in this thread or a new one.

## 9. Open questions for Juha
1. Recording: OK to record, and which source: rehearsal/staff-only, or a real service with limits? Parish permission?
2. Retention/location for recordings (private storage, how long)?
3. Completeness target: OK to measure by the four axes above (API, CLI, events, manifest) as the "done" definition?
4. Priority: still hold implementation until the piprogram/Canva work is done?

## 10. Decisions after review (Juha, 12-10 midday)
- Answers to section 9: (1) recording is OK; no cameras show congregation faces except in very special cases; a staff rehearsal is the first recording, to be done later by Juha. (2) Store on the Pi for test runs for now, move to S3 once Juha has configured it. Retention still to be set. (3) "Done" = coverage list (see section 4): every API operation, CLI command, event type and manifest entry has a test or a written reason it cannot be tested. Adopted by default. (4) Moot: the earlier "only piprogram/Canva" priority hold was dropped.
- Video recording goes through the media relay (simple-media-relay "Simer", formerly web-radio-relay): record all RTMP there (copy-only, S3 recording, sidecar files), so pitest/pisim consume Simer recordings instead of building their own recorder. The pitest recorder then only needs the non-video sources (gateway event stream, pivoice/FreeD UDP, Hama audio).
- NO IMPLEMENTATION until Juha has reviewed the plan in person. This thread only finishes the plan.

## 11. Screen content: what reaches each projector (proposal, plan only)

Goal: check that the right content reaches each Atlona output and each projector, not only that the apps sent the right commands. Projectors stay `untestable` for network control: nothing pings or queries them. Screen checks read pixels only.

Two independent sources, so a fault in one does not hide a fault in the other:

- **(a) Feed-side frame grabs (T1).** Frames that pigateway's program and matrix paths send to each Atlona output (MediaMTX paths, lower-res analysis copies), read without changing routing. Each test compares the grab with the expected frame for the current program or rundown state.
- **(b) Wall-side capture (T2).** The PTZ cameras aimed at each projector wall capture the projected image. OCR for text (rundown lines, titles) and image comparison against a reference frame for video. Every camera move is T2: the test records the current preset, moves to the wall preset, captures, and restores the previous preset. The finalizer restores it on crash or Ctrl-C, the same as the pigateway restart guard.

Rules:
- Projectors are never pinged, powered, or queried. Only the captured pixels are read.
- Brightness, keystone and projector scaling differ from the feed, so comparisons use a tolerance and a reference frame captured once during calibration (T2, Juha present).
- Wall captures can show congregation members. Same privacy rule as section 5: frames are analysed in memory, only the pass/fail result and a hash are kept, no images are stored unless Juha decides otherwise.
- No test sends a test pattern to a live output outside a T3 action with Juha's per-action confirmation. Audio is never produced (no TTS, no test tones), as in every tier.
- Camera moves only run outside service windows and quiet windows, with Juha informed (T2).

Coverage: each Atlona output and projector entry in the manifest changes from `untestable` to `screen: feed` (source a) and `screen: wall` (source b), with a reason where one source is not possible.

Phase: a new P6b after the T2 packs, since it depends on T2 camera-move safety. Steps: (1) feed-side grabs for PiPGM and program, T1; (2) calibration reference frames per projector, T2, Juha present; (3) wall OCR and image checks, T2; (4) any test-pattern routing, T3.

Open questions for Juha:
1. Which PTZ camera covers which projector wall, and is each wall in a frame the congregation can see?
2. Should wall captures be kept at all for debugging, or only pass/fail and a hash?
3. Is a staff-only calibration run acceptable as the first wall capture, as with the recording decision in section 5?
