import { useEffect, useLayoutEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';

const BACKDROP_FRAME_MS = 1000 / 30;
const PLANE_SIZE = [2, 2];

// Shared navy underlay and frame scheduler for the entire Welcome/auth flow.
export default function WelcomeGradient({
  backdropRef, onFailure, vertexShader, fragmentShader,
}) {
  const { gl, invalidate } = useThree();
  const firstFrame = useRef(true);
  const failed = useRef(false);

  useLayoutEffect(() => {
    const canvas = gl.domElement;
    canvas.setAttribute('data-workshop-canvas', '');
    const field = backdropRef.current;
    firstFrame.current = true;
    failed.current = false;
    const previousShaderError = gl.debug.onShaderError;
    const fail = () => {
      failed.current = true;
      canvas.style.visibility = 'hidden';
      if (field) delete field.dataset.workshopFieldReady;
      onFailure();
    };
    gl.debug.onShaderError = fail;
    canvas.addEventListener('webglcontextlost', fail);
    return () => {
      gl.debug.onShaderError = previousShaderError;
      canvas.removeEventListener('webglcontextlost', fail);
      if (field) delete field.dataset.workshopFieldReady;
    };
  }, [gl, backdropRef, onFailure]);

  useEffect(() => {
    let onscreen = true;
    let timer;
    const sync = () => {
      if (document.hidden || !onscreen) {
        clearInterval(timer);
        timer = undefined;
      } else if (timer === undefined) {
        timer = setInterval(invalidate, BACKDROP_FRAME_MS);
        invalidate();
      }
    };

    let observer;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(([entry]) => {
        onscreen = entry.isIntersecting;
        sync();
      });
      observer.observe(backdropRef.current);
    }
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      clearInterval(timer);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [backdropRef, invalidate]);

  return (
    <mesh frustumCulled={false} onAfterRender={() => {
      if (firstFrame.current && !failed.current && backdropRef.current?.dataset.liquidEtherReady === 'true') {
        firstFrame.current = false;
        if (backdropRef.current) backdropRef.current.dataset.workshopFieldReady = 'true';
      }
    }}>
      <planeGeometry args={PLANE_SIZE} />
      <shaderMaterial
        vertexShader={vertexShader} fragmentShader={fragmentShader}
        toneMapped={false} depthTest={false} depthWrite={false}
      />
    </mesh>
  );
}
