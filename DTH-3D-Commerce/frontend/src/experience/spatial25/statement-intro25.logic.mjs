/** Asset-independent native-scroll statement. No model count, clock or orbit. */
export const STATEMENT_TEXT25 = 'This project is a chance to learn, experiment and push my limits.';
export const STATEMENT_WORDS25 = Object.freeze(STATEMENT_TEXT25.split(' '));
export const STATEMENT_INTRO25 = Object.freeze({
  scrollScreens: 3.2, reducedScrollScreens: 2.1, scrubSeconds: .18,
  openingEnd: .065, rise: Object.freeze([.07, .42]),
  reveal: Object.freeze([.16, .48]), read: Object.freeze([.48, .66]),
  exit: Object.freeze([.66, .84]), studio: Object.freeze([.86, 1]),
  wordSpan: .12, travelHeight: .76,
});
const clamp = n => Math.max(0, Math.min(1, n));
const range = (p, [start, end]) => clamp((p - start) / (end - start));
const smooth = value => value * value * (3 - 2 * value);

export function sampleStatementIntro25(progress, { reduced = false } = {}) {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) throw new TypeError('Invalid statement progress.');
  const p = clamp(progress), c = STATEMENT_INTRO25;
  const rise = smooth(range(p, c.rise)), exit = smooth(range(p, c.exit));
  const opacity = smooth(range(p, [c.rise[0], c.reveal[0]])) * (1 - smooth(range(p, [c.exit[0], c.exit[1] - .02])));
  const words = STATEMENT_WORDS25.map((_, index) => {
    const start = c.reveal[0] + index / (STATEMENT_WORDS25.length - 1) * (c.reveal[1] - c.reveal[0] - c.wordSpan);
    const reveal = smooth(range(p, [start, start + c.wordSpan]));
    return { reveal, opacity: reveal, blur: reduced ? 0 : (1 - reveal) * 8, y: reduced ? 0 : (1 - reveal) * 20 };
  });
  const studio = smooth(range(p, c.studio));
  return {
    progress: p, studio, theme: studio,
    phase: p < c.openingEnd ? 'opening' : p < c.read[0] ? 'statement-enter'
      : p <= c.read[1] ? 'statement-read' : p < c.exit[1] ? 'statement-exit'
        : p < c.studio[0] ? 'handoff' : p < 1 ? 'studio-enter' : 'complete',
    statement: { opacity, reveal: words.reduce((sum, word) => sum + word.reveal, 0) / words.length,
      fullyRevealed: p >= c.read[0] && p <= c.read[1],
      y: reduced ? 0 : (1 - rise - exit) * c.travelHeight, words },
  };
}
