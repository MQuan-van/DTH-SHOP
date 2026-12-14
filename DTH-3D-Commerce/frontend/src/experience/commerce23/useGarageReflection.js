import { useEffect } from 'react';
import gsap from 'gsap';

export default function useGarageReflection(stageRef, lightRef, enabled) {
  useEffect(() => {
    const stage = stageRef.current;
    const light = lightRef.current;
    if (!stage || !light || !enabled) return undefined;

    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    let visible = typeof IntersectionObserver !== 'function';
    let frame = 0;
    let point;
    let moveX;
    let moveY;

    const context = gsap.context(() => {
      moveX = gsap.quickTo(light, 'x', { duration: .34, ease: 'power3.out' });
      moveY = gsap.quickTo(light, 'y', { duration: .34, ease: 'power3.out' });
    }, stage);

    const canMove = () => visible && !document.hidden && pointer.matches;
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      moveX.tween.pause();
      moveY.tween.pause();
      gsap.set(light, { x: 0, y: 0 });
    }
    function update() {
      frame = 0;
      if (!canMove()) return;
      const bounds = stage.getBoundingClientRect();
      if (!(bounds.width > 0 && bounds.height > 0)) return;
      const x = Math.min(1, Math.max(0, (point.x - bounds.left) / bounds.width)) - .5;
      const y = Math.min(1, Math.max(0, (point.y - bounds.top) / bounds.height)) - .5;
      moveX(x * Math.min(120, bounds.width * .18));
      moveY(y * Math.min(64, bounds.height * .16));
    }
    function onMove(event) {
      if (event.pointerType !== 'mouse' || !canMove()) return;
      point = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(update);
    }
    function onLeave() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (canMove()) {
        moveX(0);
        moveY(0);
      }
    }
    function pauseIfInactive() {
      if (!canMove()) stop();
    }

    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      pauseIfInactive();
    }) : null;
    observer?.observe(stage);
    stage.addEventListener('pointermove', onMove, { passive: true });
    stage.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', pauseIfInactive);
    pointer.addEventListener('change', pauseIfInactive);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', pauseIfInactive);
      pointer.removeEventListener('change', pauseIfInactive);
      context.revert();
      light.style.removeProperty('transform');
    };
  }, [stageRef, lightRef, enabled]);
}
