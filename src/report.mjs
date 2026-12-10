/**
 * Report generation: JSON, Markdown, JUnit XML, ledger progress.
 */
import { getRegistry } from './registry.mjs';

export function generateJSON({ results, coverage, run }) {
  return JSON.stringify(
    {
      version: 1,
      run: { tier: run.tier, ts: run.ts ?? new Date().toISOString(), manifestHash: run.manifestHash },
      summary: {
        total: results.length,
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
      },
      coverage,
      results,
    },
    null,
    2,
  );
}

export function generateMarkdown({ results, coverage, run }) {
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const lines = [
    '# pitest run report',
    '',
    `**Tier:** ${run.tier ?? 'unknown'} | **Date:** ${run.ts ?? new Date().toISOString()} | **Manifest:** ${run.manifestHash ?? 'none'}`,
    '',
    '## Summary',
    '',
    '| Total | Passed | Failed |',
    '|-------|--------|--------|',
    `| ${results.length} | ${passed} | ${failed} |`,
    '',
    '## Coverage gaps',
    '',
    `### OpenAPI operations not covered (${coverage?.gaps?.operations?.length ?? 0})`,
  ];
  for (const op of coverage?.gaps?.operations ?? []) {
    lines.push(`- \`${op.opId}\``);
  }
  lines.push('', `### Manifest entries not covered (${coverage?.gaps?.manifest?.length ?? 0})`);
  for (const e of coverage?.gaps?.manifest ?? []) {
    lines.push(`- ${e.type}: \`${e.id}\``);
  }
  lines.push('', `### Events not covered (${coverage?.gaps?.events?.length ?? 0})`);
  for (const e of coverage?.gaps?.events ?? []) {
    lines.push(`- \`${e}\``);
  }
  lines.push('', '## Results', '');
  for (const r of results) {
    const icon = r.passed ? '✅' : '❌';
    lines.push(`${icon} \`${r.id}\`${r.error ? ` — ${r.error}` : ''}`);
  }
  return lines.join('\n');
}

export function generateJUnit({ results, run }) {
  const failed = results.filter((r) => !r.passed).length;
  const cases = results.map((r) => {
    const name = esc(r.id);
    const cls = esc(r.tier ?? 't0');
    const time = ((r.durationMs ?? 0) / 1000).toFixed(3);
    if (r.passed) return `    <testcase name="${name}" classname="${cls}" time="${time}" />`;
    return [
      `    <testcase name="${name}" classname="${cls}" time="${time}">`,
      `      <failure message="${esc(r.error ?? 'failed')}">${esc(r.error ?? '')}</failure>`,
      `    </testcase>`,
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuite name="pitest-${run.tier ?? 'unknown'}" tests="${results.length}" failures="${failed}" timestamp="${run.ts ?? new Date().toISOString()}">`,
    ...cases,
    '</testsuite>',
  ].join('\n');
}

/** Map ledger IDs to test results. */
export function ledgerProgress(results) {
  const reg = getRegistry();
  const out = {};
  for (const meta of reg) {
    if (!meta.ledgerId) continue;
    const result = results.find((r) => r.id === meta.id);
    out[meta.ledgerId] = {
      testId: meta.id,
      ledgerId: meta.ledgerId,
      status: result ? (result.passed ? 'pass' : 'fail') : 'not_run',
    };
  }
  return out;
}

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
  );
}
