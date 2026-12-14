import { forwardRef, useCallback, useImperativeHandle, useRef } from 'react';
import { STATEMENT_TEXT25, STATEMENT_WORDS25 } from './statement-intro25.logic.mjs';
import './statement-intro25.css';

export const STATEMENT_INTRO_25 = STATEMENT_TEXT25;
const LINES = [STATEMENT_WORDS25.slice(0, 5), STATEMENT_WORDS25.slice(5, 9), STATEMENT_WORDS25.slice(9)].map(words => words.join(' '));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const bounded = (value, minimum, maximum, fallback = minimum) => Math.min(maximum, Math.max(minimum, finite(value, fallback)));

/** Presentation only: the shared native-scroll director supplies every value. */
const StatementIntro25 = forwardRef(function StatementIntro25({ lines = LINES, text = STATEMENT_INTRO_25, headingTag: Heading = 'h2' }, forwardedRef) {
  const wordCount = lines.reduce((count, line) => count + line.split(' ').length, 0);
  const container = useRef(null);
  const words = useRef([]);
  const previous = useRef(null);

  const apply = useCallback(sample => {
    const host = container.current;
    if (!host) return;
    const opacity = bounded(sample?.opacity, 0, 1);
    const reveal = bounded(sample?.reveal, 0, 1);
    const shown = opacity > .001 && reveal > .001;
    const fullyRevealed = sample?.fullyRevealed === true;
    const y = bounded(sample?.y, -1, 1);
    const scale = bounded(sample?.scale, .8, 1.1, 1);
    const next = { opacity, reveal, shown, fullyRevealed, y, scale, words: [] };
    const last = previous.current;

    if (last?.opacity !== opacity) host.style.opacity = String(opacity);
    if (last?.y !== y || last?.scale !== scale) { host.style.transform = `translate3d(0, ${y * 100}svh, 0)${scale !== 1 ? ` scale(${scale})` : ''}`; host.dataset.y = String(y); }
    if (last?.shown !== shown) {
      host.style.visibility = shown ? 'visible' : 'hidden';
      host.inert = !shown;
      host.setAttribute('aria-hidden', String(!shown));
    }
    if (last?.fullyRevealed !== fullyRevealed) host.dataset.fullyRevealed = String(fullyRevealed);
    if (last?.reveal !== reveal) host.dataset.reveal = reveal.toFixed(4);

    for (let index = 0; index < wordCount; index++) {
      const supplied = sample?.words?.[index];
      const word = {
        opacity: bounded(supplied?.opacity, 0, 1),
        blur: bounded(supplied?.blur, 0, 8, 8),
        y: bounded(supplied?.y, -24, 24, 20),
        reveal: bounded(supplied?.reveal, 0, 1),
      };
      next.words.push(word);
      const node = words.current[index], before = last?.words[index];
      if (!node) continue;
      if (before?.opacity !== word.opacity) node.style.opacity = String(word.opacity);
      if (before?.blur !== word.blur) node.style.filter = word.blur > .001 ? `blur(${word.blur.toFixed(3)}px)` : 'none';
      if (before?.y !== word.y) node.style.transform = Math.abs(word.y) > .001 ? `translate3d(0, ${word.y.toFixed(3)}px, 0)` : 'none';
      if (before?.reveal !== word.reveal) node.dataset.reveal = word.reveal.toFixed(4);
    }
    previous.current = next;
  }, [wordCount]);

  useImperativeHandle(forwardedRef, () => ({ apply, update: apply }), [apply]);

  let index = 0;
  return <div className="dsp25-statement-viewport"><div className="dsp25-statement" ref={container} aria-hidden="true" inert data-reveal="0" data-fully-revealed="false" data-word-count={wordCount}>
    <Heading className="dsp25-statement-heading" aria-label={text}>
      <span className="dsp25-statement-visual" aria-hidden="true">{lines.map((line, lineIndex) => <span className="dsp25-statement-line" key={line}>
        {line.split(' ').map((word, wordIndex) => {
          const wordIndex25 = index++;
          return <span key={`${lineIndex}-${wordIndex}`}><span className="dsp25-statement-word" data-statement-word={wordIndex25} data-reveal="0" ref={node => { words.current[wordIndex25] = node; }}>{word}</span>{wordIndex < line.split(' ').length - 1 ? ' ' : ''}</span>;
        })}{lineIndex < lines.length - 1 ? ' ' : ''}
      </span>)}</span>
    </Heading>
  </div></div>;
});

export default StatementIntro25;
