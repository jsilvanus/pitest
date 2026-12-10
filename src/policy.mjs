/**
 * Tier policy engine.
 *
 * Tiers:
 *   T0  Simulated/replay — any time, any machine, CI
 *   T1  Read-only venue  — outside quiet windows by default
 *   T2  Safe actuation   — outside quiet windows, Juha informed, every test restores state
 *   T3  Gated            — Juha present, per-action confirmation
 *   T4  Heavy/batch      — outside quiet windows
 */
import { isQuietWindow, currentQuietWindow } from './windows.mjs';

export const TIERS = ['t0', 't1', 't2', 't3', 't4'];

export const TIER_NAMES = {
  t0: 'Simulated/replay',
  t1: 'Read-only venue',
  t2: 'Safe actuation',
  t3: 'Gated',
  t4: 'Heavy/batch',
};

export function tierIndex(tier) {
  return TIERS.indexOf(String(tier).toLowerCase());
}

/**
 * Check whether a test at `tier` is allowed to run now.
 *
 * @param {string} tier
 * @param {{ manifest?: any, now?: Date, maxTier?: string }} opts
 * @returns {{ allowed: boolean, reason: string, requiresHuman: boolean, gates: string[] }}
 */
export function checkTier(tier, { manifest, now = new Date(), maxTier } = {}) {
  const t = String(tier).toLowerCase();
  const idx = tierIndex(t);
  if (idx < 0) {
    return { allowed: false, reason: `Unknown tier "${tier}"`, requiresHuman: false, gates: [] };
  }

  if (maxTier) {
    const maxIdx = tierIndex(maxTier);
    if (idx > maxIdx) {
      return {
        allowed: false,
        reason: `Tier ${t} exceeds PITEST_MAX_TIER=${maxTier}`,
        requiresHuman: false,
        gates: [],
      };
    }
  }

  const policy = manifest?.policy ?? {};
  const qw = currentQuietWindow(now);

  if (t === 't0') {
    return { allowed: true, reason: 'T0 always allowed', requiresHuman: false, gates: [] };
  }

  if (t === 't1') {
    if (qw && !policy.readOnlyDuringService) {
      return {
        allowed: false,
        reason: `T1 blocked during quiet window: ${qw.label} (set policy.readOnlyDuringService: true to override)`,
        requiresHuman: false,
        gates: [],
      };
    }
    return { allowed: true, reason: 'T1 allowed (read-only)', requiresHuman: false, gates: [] };
  }

  if (t === 't2') {
    if (qw) {
      return {
        allowed: false,
        reason: `T2 blocked during quiet window: ${qw.label}`,
        requiresHuman: false,
        gates: [],
      };
    }
    return {
      allowed: true,
      reason: 'T2 allowed; Juha must be informed and monitoring',
      requiresHuman: true,
      gates: ['inform_juha'],
    };
  }

  if (t === 't3') {
    if (qw) {
      return {
        allowed: false,
        reason: `T3 blocked during quiet window: ${qw.label}`,
        requiresHuman: false,
        gates: [],
      };
    }
    return {
      allowed: true,
      reason: 'T3 requires Juha present and per-action typed confirmation',
      requiresHuman: true,
      gates: ['juha_present'],
    };
  }

  if (t === 't4') {
    if (qw) {
      return {
        allowed: false,
        reason: `T4 blocked during quiet window: ${qw.label}`,
        requiresHuman: false,
        gates: [],
      };
    }
    return { allowed: true, reason: 'T4 allowed (heavy/batch)', requiresHuman: false, gates: [] };
  }

  return { allowed: false, reason: `Unhandled tier ${tier}`, requiresHuman: false, gates: [] };
}

/**
 * Hard rules that hold at every tier.
 * Returns a list of violations (empty = OK).
 */
export function checkHardRules(meta) {
  const violations = [];
  const { tier, touches = [], restores } = meta;
  const idx = tierIndex(tier ?? 't0');

  if (idx >= 2 && restores !== true) {
    violations.push(`T2+ test "${meta.id}" must declare restores: true`);
  }
  if (idx >= 3 && !meta.needsHuman) {
    violations.push(`T3+ test "${meta.id}" must declare needsHuman: true`);
  }

  const forbidden_t1 = ['speaker', 'pa', 'sali', 'youtube', 'atem_program', 'encoder', 'projector'];
  if (idx === 1) {
    const bad = touches.filter((t) => forbidden_t1.includes(t.toLowerCase()));
    if (bad.length) violations.push(`T1 test "${meta.id}" declares write-side touches: ${bad.join(', ')}`);
  }

  return violations;
}
