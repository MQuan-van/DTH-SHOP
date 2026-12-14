import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { AUTH_DEPTH_MOTION as motion, authSnapshotFieldText } from './authDepthTransition.logic.mjs';

const styleKeys = [
  'display', 'position', 'boxSizing', 'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
  'top', 'right', 'bottom', 'left', 'gap', 'rowGap', 'columnGap', 'gridTemplateColumns', 'gridTemplateRows',
  'alignItems', 'alignContent', 'justifyContent', 'flexDirection', 'flexWrap', 'flexGrow', 'flexShrink', 'flexBasis',
  'fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'lineHeight', 'letterSpacing', 'textAlign', 'whiteSpace',
  'color', 'backgroundColor', 'backgroundImage', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
  'borderRadius', 'boxShadow', 'opacity', 'transform', 'transformOrigin', 'overflow', 'verticalAlign',
];
const svgAttributes = ['viewBox', 'd', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'points'];
const forbiddenTags = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'IFRAME', 'OBJECT', 'EMBED']);

function copyStyle(source, target) {
  const computed = getComputedStyle(source);
  for (const key of styleKeys) target.style[key] = computed[key];
  return computed;
}

/** Construct a noninteractive image of the old form without cloneNode/HTML
 * serialization. Live controls are replaced with divs, with no IDs, names,
 * value attributes, event handlers, actions or focus targets. */
function visualNode(source, document) {
  if (source.nodeType === 3) return document.createTextNode(source.textContent || '');
  if (source.nodeType !== 1 || forbiddenTags.has(source.tagName)) return null;
  const control = /^(INPUT|TEXTAREA|SELECT)$/.test(source.tagName);
  const svg = source.namespaceURI === 'http://www.w3.org/2000/svg';
  const tag = control || /^(FORM|BUTTON|LABEL|A)$/.test(source.tagName) ? 'div' : source.localName;
  const target = svg ? document.createElementNS(source.namespaceURI, tag) : document.createElement(tag);
  if (source.getAttribute('class')) target.setAttribute('class', source.getAttribute('class'));
  if (source.tagName === 'FORM') {
    target.classList.remove('workshop-form');
    target.classList.add('wa-form-visual-copy');
  }
  if (svg) for (const name of svgAttributes) if (source.hasAttribute(name)) target.setAttribute(name, source.getAttribute(name));
  const computed = copyStyle(source, target);
  target.style.pointerEvents = 'none';
  if (control) {
    const field = authSnapshotFieldText(source);
    target.textContent = field.text;
    target.dataset.waSnapshotField = field.masked ? 'masked' : 'text';
    target.style.display = 'block';
    if (field.placeholder) target.style.color = getComputedStyle(source, '::placeholder').color || computed.color;
    return target;
  }
  for (const child of source.childNodes) {
    const visual = visualNode(child, document);
    if (visual) target.appendChild(visual);
  }
  return target;
}

function modeOf(form, fallback) {
  return form.closest('.workshop-form-stage')?.dataset.mode
    || (form.getAttribute('aria-label') === 'Create a new account' ? 'register' : fallback || 'signIn');
}

/** Only form presence/height is animated here. Scroll and mode ownership remain
 * with useWelcomeAuthProgress and the real AccessScreen181 form state. */
export default function useAuthDepthTransition({ rootRef, mode, reduced = false, enabled = true }) {
  const inputs = useRef({ mode, reduced, enabled });
  inputs.current = { mode, reduced, enabled };
  const api = useRef(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const panel = root?.querySelector('.workshop-auth-content');
    if (!panel) return;
    let alive = true, actual = null, cache = null, ghost = null, transitioning = false, transitionEpoch = 0;
    let heightTween = null, contentTween = null, exitTween = null;
    const originalHeight = panel.style.height;
    const originalMinHeight = panel.style.minHeight;
    let editingMinHeight = 0;
    const document = panel.ownerDocument;
    const context = gsap.context(() => {}, root);
    const heading = () => panel.querySelector('.workshop-auth-kicker');
    const currentForm = () => panel.querySelector('form.workshop-form');
    const yOf = element => Number(gsap.getProperty(element, 'y')) || 0;
    const opacityOf = element => Number(gsap.getProperty(element, 'opacity'));
    const appearanceOf = (element, fallback = { opacity: 1, y: 0 }) => {
      const inlineOpacity = parseFloat(element?.style.opacity);
      return {
        opacity: Number.isFinite(inlineOpacity) ? inlineOpacity : fallback.opacity,
        // A detached, settled form no longer has computed transform styles.
        // Its last connected appearance is authoritative; an in-flight GSAP
        // transform still has an explicit inline value and cached current y.
        y: element?.style.transform ? yOf(element) : fallback.y,
      };
    };

    function publish() {
      root.dataset.waFormTransition = String(transitioning);
      root.dataset.waFormMode = actual ? modeOf(actual, inputs.current.mode) : inputs.current.mode;
      root.dataset.waFormHeight = (parseFloat(panel.style.height) || panel.getBoundingClientRect().height).toFixed(2);
    }
    function removeGhost() {
      exitTween?.kill(); exitTween = null;
      ghost?.element.remove(); ghost = null;
    }
    function stopTweens() {
      heightTween?.kill(); contentTween?.kill(); exitTween?.kill();
      heightTween = contentTween = exitTween = null;
    }
    function releaseEditingHeight() {
      editingMinHeight = 0;
      panel.style.minHeight = originalMinHeight;
    }
    function pinEditingHeight() {
      // Capture listeners run before React clears a field error on input.
      // Retaining that rendered height prevents a centered card from shrinking
      // and moving the focused input under the person's cursor/typing position.
      editingMinHeight = Math.max(editingMinHeight, panel.getBoundingClientRect().height);
      panel.style.minHeight = `${editingMinHeight}px`;
    }
    function capture() {
      if (!alive || !actual?.isConnected) return;
      const title = heading();
      const box = panel.getBoundingClientRect(), formBox = actual.getBoundingClientRect();
      const formVisual = visualNode(actual, document);
      formVisual.style.opacity = '1'; formVisual.style.transform = 'none';
      const titleBox = title?.getBoundingClientRect();
      const titleVisual = title ? document.createElement('div') : null;
      if (titleVisual) {
        copyStyle(title, titleVisual); titleVisual.textContent = title.textContent;
        titleVisual.style.opacity = '1'; titleVisual.style.transform = 'none';
      }
      cache = {
        mode: modeOf(actual, inputs.current.mode), panelHeight: box.height, formVisual,
        appearance: { opacity: Number(getComputedStyle(actual).opacity), y: yOf(actual) },
        form: { top: formBox.top - box.top - yOf(actual), left: formBox.left - box.left, width: formBox.width, height: formBox.height },
        titleVisual,
        title: titleBox ? { top: titleBox.top - box.top - yOf(title), left: titleBox.left - box.left, width: titleBox.width, height: titleBox.height } : null,
      };
    }
    function makeGhost(snapshot, opacity, y) {
      if (!snapshot) return null;
      const element = document.createElement('div');
      element.className = 'wa-form-transition-ghost';
      element.dataset.waVisualSnapshot = '';
      element.setAttribute('aria-hidden', 'true'); element.inert = true;
      Object.assign(element.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '2' });
      const position = (node, box) => {
        if (!node || !box) return;
        Object.assign(node.style, { position: 'absolute', top: `${box.top}px`, left: `${box.left}px`, right: 'auto', bottom: 'auto', width: `${box.width}px`, height: `${box.height}px`, margin: '0', pointerEvents: 'none' });
        element.appendChild(node);
      };
      position(snapshot.titleVisual, snapshot.title); position(snapshot.formVisual, snapshot.form);
      panel.appendChild(element);
      gsap.set(element, { opacity: Number.isFinite(opacity) ? opacity : 1, y });
      return { element, mode: snapshot.mode };
    }
    function clearActualMotion() {
      if (actual) gsap.set(actual, { clearProps: 'opacity,transform' });
      const title = heading(); if (title) gsap.set(title, { clearProps: 'opacity,transform' });
    }
    context.add('finish', () => {
      transitionEpoch++; stopTweens(); removeGhost();
      transitioning = false; panel.style.height = originalHeight;
      if (!inputs.current.enabled) releaseEditingHeight();
      clearActualMotion(); capture(); publish();
    });
    function naturalHeight() {
      panel.style.height = 'auto';
      return panel.getBoundingClientRect().height;
    }
    context.add('change', next => {
      const previous = actual, snapshot = cache;
      const inherited = ghost?.mode === modeOf(next, inputs.current.mode)
        ? { opacity: opacityOf(ghost.element), y: yOf(ghost.element) } : null;
      const previousAppearance = previous ? appearanceOf(previous, snapshot?.appearance || { opacity: 1, y: 0 }) : { opacity: 1, y: 0 };
      const startHeight = parseFloat(panel.style.height) || snapshot?.panelHeight || panel.getBoundingClientRect().height;
      transitionEpoch++; const request = transitionEpoch;
      stopTweens(); removeGhost(); actual = next;
      // The next mode can have its own natural height. Read the current visual
      // height above before releasing the editing floor, then animate from it.
      releaseEditingHeight();
      resizeObserver.disconnect(); resizeObserver.observe(next); if (heading()) resizeObserver.observe(heading());
      if (!previous || !snapshot || !inputs.current.enabled || inputs.current.reduced) { context.finish(); return; }
      const targetHeight = naturalHeight();
      panel.style.height = `${startHeight}px`;
      transitioning = true;
      ghost = makeGhost(snapshot, previousAppearance.opacity, previousAppearance.y);
      const visual = ghost;
      const targets = [heading(), actual].filter(Boolean);
      gsap.set(targets, { opacity: inherited?.opacity ?? 0.15, y: inherited?.y ?? motion.travelPx });
      capture();
      if (visual) exitTween = gsap.to(visual.element, {
        opacity: 0, y: previousAppearance.y - motion.travelPx, duration: motion.exitSeconds, ease: motion.ease,
        onComplete: () => { if (ghost === visual) { visual.element.remove(); ghost = null; } },
      });
      heightTween = gsap.to(panel, { height: targetHeight, duration: motion.frameSeconds, ease: motion.ease,
        onUpdate: publish, onComplete: () => { if (alive && request === transitionEpoch) panel.style.height = originalHeight; } });
      contentTween = gsap.to(targets, { opacity: 1, y: 0, delay: inherited ? 0 : motion.enterDelaySeconds,
        duration: inherited ? motion.frameSeconds : motion.enterSeconds, ease: motion.ease,
        onComplete: () => {
          if (!alive || request !== transitionEpoch) return;
          transitioning = false; clearActualMotion(); capture(); publish();
        } });
      publish();
    });
    function sync() {
      if (!alive) return;
      const next = currentForm();
      if (!next) {
        context.finish(); releaseEditingHeight(); actual = null; cache = null; resizeObserver.disconnect(); return;
      }
      if (next !== actual) context.change(next);
      else if (!transitioning) { capture(); publish(); }
    }
    const resizeObserver = new ResizeObserver(() => {
      if (!alive || !actual?.isConnected) return;
      // Field errors and typing resize naturally. They never receive a second
      // translate animation or a queued frame-height transition.
      if (!transitioning) { panel.style.height = originalHeight; capture(); publish(); }
    });
    const observer = new MutationObserver(sync);
    observer.observe(panel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-invalid', 'aria-busy', 'type'] });
    const stabilise = event => {
      if (!actual?.contains(event.target)) return;
      if (transitioning) context.finish();
      pinEditingHeight(); capture(); publish();
    };
    panel.addEventListener('pointerdown', stabilise, true);
    panel.addEventListener('focusin', stabilise, true);
    panel.addEventListener('input', stabilise, true);
    api.current = { finish: () => context.finish() };
    sync();
    return () => {
      alive = false; transitionEpoch++; api.current = null;
      observer.disconnect(); resizeObserver.disconnect(); stopTweens(); removeGhost();
      panel.removeEventListener('pointerdown', stabilise, true);
      panel.removeEventListener('focusin', stabilise, true);
      panel.removeEventListener('input', stabilise, true);
      context.revert(); panel.style.height = originalHeight; panel.style.minHeight = originalMinHeight;
      clearActualMotion();
      delete root.dataset.waFormTransition; delete root.dataset.waFormMode; delete root.dataset.waFormHeight;
    };
  }, [rootRef]);

  useLayoutEffect(() => {
    if (reduced || !enabled) api.current?.finish();
  }, [reduced, enabled]);
}
