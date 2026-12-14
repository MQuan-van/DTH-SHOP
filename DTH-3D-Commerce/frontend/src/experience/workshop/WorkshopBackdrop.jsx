import { Component, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import WelcomeGradient from './WelcomeGradient';
import LiquidEther from './liquidEther/LiquidEther';

const MAX_BACKDROP_PIXELS = 540_000;
const RENDER_OPTIONS = {
  alpha: true,
  antialias: false,
  depth: false,
  stencil: false,
  powerPreference: 'low-power',
};

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  void main() {
    // Same navy underlay for every point in the Welcome/auth scroll flow.
    gl_FragColor = vec4(2.0 / 255.0, 6.0 / 255.0, 23.0 / 255.0, 1.0);
  }
`;

class BackdropBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function WorkshopBackdrop({ reducedMotion, rootRef, covered = false }) {
  const backdropRef = useRef(null);
  const [dpr, setDpr] = useState(0);
  const [failed, setFailed] = useState(false);
  const onFailure = useCallback(() => setFailed(true), []);
  const canAnimate = !covered && !reducedMotion && !failed;

  useEffect(() => {
    if (!canAnimate) return;
    const backdrop = backdropRef.current;
    let rect = backdrop.getBoundingClientRect();
    function measure() {
      rect = backdrop.getBoundingClientRect();
      const area = rect.width * rect.height;
      const dprLimit = rect.width < 600 ? 1 : 1.25;
      setDpr(area > 0 ? Math.min(dprLimit, window.devicePixelRatio || 1, Math.sqrt(MAX_BACKDROP_PIXELS / area)) : 0);
    }
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(backdrop);
    window.addEventListener('resize', measure, { passive: true });
    measure();
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [canAnimate]);

  return (
    <div className="workshop-backdrop" ref={backdropRef} aria-hidden="true" style={{ pointerEvents: 'none' }}>
      {canAnimate && dpr > 0 && (
        <BackdropBoundary onFailure={onFailure}>
          <Canvas className="liquid-ether" frameloop="demand" dpr={dpr} gl={RENDER_OPTIONS}
            style={{ pointerEvents: 'none' }} flat onCreated={({ gl }) => gl.domElement.classList.add('liquid-ether__canvas')}>
            <WelcomeGradient
              backdropRef={backdropRef}
              vertexShader={VERTEX_SHADER} fragmentShader={FRAGMENT_SHADER} onFailure={onFailure}
            />
            <LiquidEther backdropRef={backdropRef} rootRef={rootRef} onFailure={onFailure} />
          </Canvas>
        </BackdropBoundary>
      )}
    </div>
  );
}
