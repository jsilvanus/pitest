/**
 * FreeD synthetic tracking data fixture for simulation tests.
 *
 * Generated fixture with 10 tracking packets simulating:
 * - Camera 1: 180° pan sweep + tilt variation
 * - Realistic zoom/focus changes
 * - Proper FreeD timestamps and coordinates
 */
import { generateFreedSequence } from '../../../pisim/src/freed.mjs';

// Generate a 2-second tracking sequence at 100ms intervals
const panSweep = generateFreedSequence({
  camId: 1,
  duration: 2000,
  panStart: -90,  // Start at -90°
  panEnd: 90,     // End at +90° (180° sweep)
  tiltStart: 0,   // Keep tilt stable
  tiltEnd: 15,    // Slight upward tilt
  interval: 100,
});

// Export as JSONL fixture
export const FREED_T0_FIXTURE = panSweep.map((p) => JSON.stringify(p)).join('\n');

/**
 * Load this fixture in tests:
 * const lines = FREED_T0_FIXTURE.split('\n').filter(Boolean).map(l => JSON.parse(l));
 */
export const freed_t0 = panSweep;

export default FREED_T0_FIXTURE;
