#!/usr/bin/env node
/**
 * pitest CLI
 *
 *   pitest plan [--tier t1]          Print what would run, touching nothing
 *   pitest run  --tier t0            Run tests at the given tier
 *   pitest coverage [--openapi dir]  Show coverage gaps
 *   pitest report [--format md|json|junit]  Format the last run's output
 *   pitest record [--out dir] [--duration s]  Record gateway events + pivoice UDP
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve, dirname } from 'node:path';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';

import { loadManifest } from '../src/loader.mjs';
import { checkTier, TIERS, TIER_NAMES, tierIndex } from '../src/policy.mjs';
import { isQuietWindow, currentQuietWindow, nextQuietWindowDesc } from '../src/windows.mjs';
import { coverageReport } from '../src/coverage.mjs';
import { generateMarkdown, generateJSON, generateJUnit } from '../src/report.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const flag = (name) => args.includes(name);

async function main() {
  if (!cmd || cmd === '--help' || cmd === '-h') { usage(); return; }

  const { manifest, hash: manifestHash } = await loadManifest();

  if (cmd === 'plan')          await cmdPlan({ manifest, manifestHash });
  else if (cmd === 'run')      await cmdRun({ manifest, manifestHash });
  else if (cmd === 'coverage') await cmdCoverage({ manifest });
  else if (cmd === 'report')   await cmdReport();
  else if (cmd === 'record')   await cmdRecord({ manifest, manifestHash });
  else { console.error(`Unknown command: ${cmd}`); usage(); process.exit(1); }
}

function usage() {
  console.log(`pitest — Pi ecosystem end-to-end test harness

Usage:
  pitest plan [--tier t1]                                   Show what would run (read-only)
  pitest run --tier <t0|t1|t2|t3|t4> [--simulator] [--simulator-profile <path>]  Run tests
  pitest coverage [--openapi <dir>]                         Show coverage gaps
  pitest report [--format md|json|junit]                    Format last run results
  pitest record [--out <dir>] [--duration <s>]              Record service data

Simulator mode:
  --simulator                      Start pisim before running T0 tests
  --simulator-profile <path>       Venue profile for simulator (default: VENUE_PROFILE_PATH)
  PISIM_MODE=up                    Alternative way to enable simulator mode
  PIGATEWAY_PORT / PISIM_TARGET_*  Override service URLs in simulator

Environment:
  VENUE_PROFILE_PATH   Path to venue-profile.yaml (required for T1+)
  PITEST_MAX_TIER      Hard ceiling on tier (CI: t0)
  PITEST_COVERAGE_FILE Append-only JSONL file for coverage tracking
  PIGATEWAY_API_KEY    API key for pigateway (if outside allowed-hosts LAN)

Tiers:
  t0  Simulated/replay — any time, CI
  t1  Read-only venue  — outside service windows
  t2  Safe actuation   — outside service windows, Juha informed
  t3  Gated            — Juha present, per-action confirmation
  t4  Heavy/batch      — outside quiet windows
`);
}

async function cmdPlan({ manifest, manifestHash }) {
  const tier = opt('--tier', 't0');
  const maxTier = process.env.PITEST_MAX_TIER;

  console.log(`\n=== pitest plan — tier: ${tier} (${TIER_NAMES[tier] ?? '?'}) ===\n`);
  if (manifestHash) console.log(`Manifest: ${process.env.VENUE_PROFILE_PATH} (sha256:${manifestHash})`);
  else console.log('Manifest: not loaded (VENUE_PROFILE_PATH not set; T0 only)');

  const now = new Date();
  const qw = currentQuietWindow(now);
  if (qw) console.log(`\n⚠  Currently in quiet window: ${qw.label}`);
  else     console.log(`Next quiet window: ${nextQuietWindowDesc(now)}`);

  const check = checkTier(tier, { manifest, now, maxTier });
  console.log(`\nPolicy check for ${tier}: ${check.allowed ? '✓ allowed' : '✗ blocked'} — ${check.reason}`);
  if (!check.allowed) { console.log('\nNothing would run.'); return; }
  if (check.requiresHuman) console.log(`\n⚠  Human gates required: ${check.gates.join(', ')}`);

  const packs = await findPacks();
  for (const p of packs) { try { await import(pathToFileURL(p).href); } catch {} }

  const { forTier } = await import('../src/registry.mjs');
  const tests = forTier(tier);
  if (tests.length === 0) { console.log('\nNo tests registered for this tier.'); return; }

  console.log(`\nTests that would run (${tests.length}):`);
  for (const t of tests) {
    const human = t.needsHuman ? ' (needs human)' : '';
    const ledger = t.ledgerId ? ` ledger:${t.ledgerId}` : '';
    console.log(`  [${t.tier.toUpperCase()}] ${t.id}${human}${ledger}`);
    if (t.description) console.log(`       ${t.description}`);
  }

  if (tests.some((t) => tierIndex(t.tier) >= 1) && !manifest)
    console.log('\n⚠  Some tests require VENUE_PROFILE_PATH to be set.');
}

async function cmdRun({ manifest, manifestHash }) {
  const tier = opt('--tier', process.env.PITEST_MAX_TIER ?? 't0');
  const maxTier = process.env.PITEST_MAX_TIER;
  const simulatorMode = flag('--simulator') || process.env.PISIM_MODE === 'up';
  const simulatorProfile = opt('--simulator-profile', process.env.VENUE_PROFILE_PATH);

  const check = checkTier(tier, { manifest, maxTier });
  if (!check.allowed) { console.error(`\n✗ pitest run blocked: ${check.reason}`); process.exit(1); }

  if (check.requiresHuman) {
    if (check.gates.includes('juha_present')) {
      const { requireJuhaPresent } = await import('../src/gates.mjs');
      await requireJuhaPresent(`tier ${tier} test run`);
    } else if (check.gates.includes('inform_juha')) {
      const { notifyJuha } = await import('../src/gates.mjs');
      notifyJuha(`tier ${tier} test run`);
    }
  }

  // Start simulator if requested
  if (simulatorMode) {
    if (!simulatorProfile) {
      console.error('\n✗ Simulator mode requires --simulator-profile <path> or VENUE_PROFILE_PATH');
      process.exit(1);
    }
    const { startSimulator, stopSimulator } = await import('../src/pisim.mjs');
    try {
      await startSimulator({ profile: simulatorProfile, log: console.log });
      // Set gateway URL to localhost for test run
      process.env.PISIM_TARGET_PIGATEWAY = 'http://127.0.0.1:3000';
    } catch (e) {
      console.error(`\n✗ Failed to start simulator: ${e.message}`);
      process.exit(1);
    }
    // Ensure simulator is stopped on exit
    process.once('SIGINT', () => stopSimulator({ log: console.log }).then(() => process.exit(130)));
    process.once('SIGTERM', () => stopSimulator({ log: console.log }).then(() => process.exit(143)));
  }

  const packs = await findPacks();
  const env = {
    ...process.env,
    PITEST_MAX_TIER: tier,
    PITEST_COVERAGE_FILE: opt('--coverage-file', process.env.PITEST_COVERAGE_FILE ?? ''),
  };
  console.log(`\nRunning ${packs.length} pack file(s) at tier ${tier}${simulatorMode ? ' [simulator mode]' : ''}…\n`);
  const result = spawnSync(process.execPath, ['--test', ...packs], { stdio: 'inherit', env });
  
  // Clean up simulator if running
  if (simulatorMode) {
    const { stopSimulator } = await import('../src/pisim.mjs');
    await stopSimulator({ log: console.log });
  }
  
  process.exit(result.status ?? 0);
}

async function cmdCoverage({ manifest }) {
  const openapiDir = opt('--openapi', null);
  const openapiDocs = {};
  if (openapiDir) {
    try {
      for (const entry of await fs.readdir(openapiDir)) {
        if (entry.endsWith('.json')) {
          openapiDocs[entry.replace('.json', '')] = JSON.parse(
            await fs.readFile(join(openapiDir, entry), 'utf8'),
          );
        }
      }
    } catch (e) { console.error('Could not read openapi dir:', e.message); }
  }

  const report = await coverageReport({ manifest, openapiDocs });
  console.log('\n=== pitest coverage report ===\n');
  console.log(`Covered: ops=${report.covered.ops} events=${report.covered.events} cli=${report.covered.cli} manifest=${report.covered.manifest}`);
  console.log(`\nGaps:`);
  console.log(`  OpenAPI operations not covered: ${report.gaps.operations.length}`);
  for (const op of report.gaps.operations) console.log(`    - ${op.opId}`);
  console.log(`  Manifest entries not covered:   ${report.gaps.manifest.length}`);
  for (const e of report.gaps.manifest) console.log(`    - ${e.type}:${e.id}`);
  console.log(`  Events not covered:             ${report.gaps.events.length}`);
  for (const e of report.gaps.events) console.log(`    - ${e}`);
}

async function cmdReport() {
  const format = opt('--format', 'md');
  const inFile = opt('--in', join(ROOT, 'pitest-out', 'results.json'));
  if (!existsSync(inFile)) { console.error(`No results at ${inFile}.`); process.exit(1); }
  const data = JSON.parse(await fs.readFile(inFile, 'utf8'));
  if (format === 'json')       console.log(generateJSON(data));
  else if (format === 'junit') console.log(generateJUnit(data));
  else                         console.log(generateMarkdown(data));
}

async function cmdRecord({ manifest, manifestHash }) {
  const outDir = resolve(opt('--out', 'pitest-recordings'));
  const durationSec = Number(opt('--duration', 300));
  const durationMs = durationSec * 1000;

  // Determine gateway URL
  const gatewayUrl =
    process.env.PISIM_TARGET_PIGATEWAY ??
    `http://${process.env.PIGATEWAY_HOST ?? '127.0.0.1'}:${process.env.PIGATEWAY_PORT ?? '3000'}`;

  // Determine pivoice UDP port
  const udpPort = Number(process.env.PIGATEWAY_PIVOICE_UDP_PORT ?? 3101);

  console.log(`\npitest record — writing to ${outDir}/`);
  console.log(`  Gateway:    ${gatewayUrl}`);
  console.log(`  UDP listen: 0.0.0.0:${udpPort} (pivoice telemetry)`);
  console.log(`  Duration:   ${durationSec}s (Ctrl-C to stop early)\n`);

  await fs.mkdir(outDir, { recursive: true });

  const { recordGatewayEvents, recordUdpPackets, writeManifestSnapshot } = await import('../src/recorder.mjs');
  const controller = new AbortController();
  process.once('SIGINT', () => { console.log('\n[record] stopping…'); controller.abort(); });

  const [evCount, udpCount] = await Promise.all([
    recordGatewayEvents({
      gatewayUrl,
      outFile: join(outDir, 'gateway-events.jsonl'),
      durationMs,
      signal: controller.signal,
      apiKey: process.env.PIGATEWAY_API_KEY,
      log: console.log,
    }),
    recordUdpPackets({
      port: udpPort,
      outFile: join(outDir, 'pivoice-udp.jsonl'),
      durationMs,
      signal: controller.signal,
      log: console.log,
    }),
    writeManifestSnapshot(join(outDir, 'manifest-snapshot.json'), {
      manifest, manifestHash,
    }),
  ]);

  console.log(`\nDone. Wrote ${evCount} events, ${udpCount} UDP packets.`);
  console.log(`Output: ${outDir}/`);
}

async function findPacks() {
  const packsDir = join(ROOT, 'packs');
  const result = [];
  async function walk(dir) {
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) await walk(full);
      else if (e.name.endsWith('.test.mjs') && !e.name.startsWith('_')) result.push(full);
    }
  }
  await walk(packsDir);
  return result;
}

main().catch((e) => { console.error(e); process.exit(1); });
