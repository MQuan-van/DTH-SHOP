/**
 * Compatibility entry point. The 270-degree TTX hero contract was superseded
 * by the statement intro. Its verified historical recording/report remains in
 * gallery-motion-20261129; current acceptance lives beside this wrapper.
 */
import { join } from 'node:path';
if (!process.env.DTH_GALLERY_STATEMENT_EVIDENCE && process.env.DTH_GALLERY_MOTION_EVIDENCE) {
  // Keep historical evidence intact when an older command uses its old folder.
  process.env.DTH_GALLERY_STATEMENT_EVIDENCE = join(process.env.DTH_GALLERY_MOTION_EVIDENCE, 'statement-current');
}
if (process.env.DTH_GALLERY_HARDWARE === 'false') process.env.DTH_GALLERY_SOFTWARE ||= 'true';
await import('./gallery-statement-intro25.mjs');
