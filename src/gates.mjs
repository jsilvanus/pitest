/**
 * Typed confirmation gates for T3 operations.
 *
 * Rules from the plan:
 *   - Any T3 action: Juha present, single "yes" confirmation
 *   - PA / Sali changes: double yes (ask → yes → restate exact change → second yes)
 *   - Sound (single): single yes
 */
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

function rl() {
  return readline.createInterface({ input, output, terminal: true });
}

function requireTTY() {
  if (!process.stdin.isTTY) {
    throw new Error('T3 gate requires an interactive terminal (stdin is not a TTY)');
  }
}

/** Single confirmation. Returns true if user typed the expected string. */
export async function confirm(prompt, expected = 'yes') {
  requireTTY();
  const iface = rl();
  try {
    const answer = await iface.question(`\n${prompt}\n  → Type "${expected}" to confirm: `);
    return answer.trim().toLowerCase() === expected.toLowerCase();
  } finally {
    iface.close();
  }
}

/**
 * Double confirmation for PA / Sali changes.
 * User must say yes, then retype the exact change description.
 */
export async function doubleConfirm(action, detail) {
  requireTTY();
  console.log('\n⚠️  SOUND/PA ACTION — DOUBLE CONFIRMATION REQUIRED');
  console.log(`  Action : ${action}`);
  console.log(`  Detail : ${detail}`);

  const first = await confirm('First confirmation — proceed?', 'yes');
  if (!first) { console.log('  Cancelled.'); return false; }

  console.log(`\n  You are about to: ${detail}`);
  const second = await confirm(
    `Second confirmation — retype the exact change`,
    detail.toLowerCase(),
  );
  if (!second) { console.log('  Cancelled on second confirmation.'); return false; }

  return true;
}

/** Gate run before any T3 test suite. Juha must confirm they are present. */
export async function requireJuhaPresent(context = '') {
  const msg = context
    ? `T3 TEST SUITE: ${context}\n  Juha must be present and monitoring. This will touch real equipment.`
    : 'T3 TEST SUITE\n  Juha must be present and monitoring. This will touch real equipment.';
  const ok = await confirm(msg, 'juha present');
  if (!ok) throw new Error('T3 gate: Juha did not confirm presence; aborting');
}

/** Non-blocking: log that Juha must be informed of a T2 run. */
export function notifyJuha(context) {
  console.log(`\n📋 T2 RUN — Juha must be informed: ${context ?? 'T2 safe-actuation tests'}`);
  console.log('  All T2 tests restore state. Continue only if Juha is aware.\n');
}
