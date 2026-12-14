import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import './studio-color-wash25.css';

/**
 * One field for the full gallery. The scroll director owns --gallery-theme on
 * pageRoot (0 = navy, 1 = pearl). Theme changes do not replace this DOM or reset
 * its ambient animation phase. Omit the variable for the original pearl view.
 */
export default function StudioColorWash25({ pageRoot, enabled = false }) {
  const wash = useRef(null), response = useRef(null);

  useEffect(() => {
    const field = wash.current;
    if (!field) return;
    const sync = () => { field.dataset.hidden = String(document.hidden); };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  useEffect(() => {
    const page = pageRoot.current, field = wash.current, layer = response.current;
    if (!enabled || !page || !field || !layer) return;
    const media = gsap.matchMedia(field);
    media.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
      gsap.set(layer, { x: 0, y: 0, rotation: 0, transformOrigin: '50% 50%' });
      const xTo = gsap.quickTo(layer, 'x', { duration: .85, ease: 'power3.out' });
      const yTo = gsap.quickTo(layer, 'y', { duration: .85, ease: 'power3.out' });
      const turnTo = gsap.quickTo(layer, 'rotation', { duration: 1.05, ease: 'power3.out' });
      const relax = () => { xTo(0); yTo(0); turnTo(0); field.dataset.pointer = 'idle'; };
      // This idle callback relaxes pointer deformation only. It never advances
      // a model, camera, theme or scroll stage.
      const idle = gsap.delayedCall(.16, relax).pause();
      let bounds = field.getBoundingClientRect();
      let previous = null;

      const measure = () => { bounds = field.getBoundingClientRect(); };
      const follow = event => {
        if (event.pointerType !== 'mouse' || event.buttons || document.hidden || !bounds.width || !bounds.height) return;
        const point = { x: event.clientX, y: event.clientY };
        if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < .5) return;
        const x = Math.max(-1, Math.min(1, (point.x - bounds.left) / bounds.width * 2 - 1));
        const y = Math.max(-1, Math.min(1, (point.y - bounds.top) / bounds.height * 2 - 1));
        const drift = previous ? Math.max(-1, Math.min(1, (point.x - previous.x) / 75)) : 0;
        previous = point;
        xTo(x * Math.min(54, bounds.width * .035));
        yTo(y * Math.min(42, bounds.height * .04));
        turnTo(drift * 1.8);
        field.dataset.pointer = 'moving';
        idle.restart(true);
      };
      const leave = () => { previous = null; idle.pause(); relax(); field.dataset.pointer = 'idle'; };
      const visibility = () => {
        if (!document.hidden) return;
        previous = null; idle.pause();
        xTo.tween.pause(); yTo.tween.pause(); turnTo.tween.pause();
        gsap.set(layer, { x: 0, y: 0, rotation: 0 });
        field.dataset.pointer = 'idle';
      };
      const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
      observer?.observe(field);
      page.addEventListener('pointerenter', measure, { passive: true });
      page.addEventListener('pointermove', follow, { passive: true });
      page.addEventListener('pointerleave', leave, { passive: true });
      page.addEventListener('pointercancel', leave, { passive: true });
      window.addEventListener('resize', measure, { passive: true });
      document.addEventListener('visibilitychange', visibility);
      return () => {
        observer?.disconnect();
        idle.kill();
        xTo.tween.kill(); yTo.tween.kill(); turnTo.tween.kill();
        page.removeEventListener('pointerenter', measure);
        page.removeEventListener('pointermove', follow);
        page.removeEventListener('pointerleave', leave);
        page.removeEventListener('pointercancel', leave);
        window.removeEventListener('resize', measure);
        document.removeEventListener('visibilitychange', visibility);
        delete field.dataset.pointer;
      };
    });
    return () => media.revert();
  }, [pageRoot, enabled]);

  return <div className="dsp25-color-wash" ref={wash} data-running={String(enabled)} aria-hidden="true">
    <div className="dsp25-color-wash-response" ref={response}>
      {['a', 'b', 'c'].map(name => <div className={`dsp25-color-wash-pool dsp25-color-wash-pool--${name}`} key={name}>
        <div className="dsp25-color-wash-dark" /><div className="dsp25-color-wash-light" />
      </div>)}
    </div>
  </div>;
}
