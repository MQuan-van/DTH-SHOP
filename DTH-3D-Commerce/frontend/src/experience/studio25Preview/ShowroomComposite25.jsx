import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/** Same renderer, same R3F frame. Only neighboring product passes are blurred.
 * The imported GLB materials are never cloned, recolored or modified.
 */
export default function ShowroomComposite25({ registry }) {
  const { gl, scene, camera, size } = useThree();
  const dimensions = useRef(new THREE.Vector2());
  const resources = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, stencilBuffer: false, type: THREE.HalfFloatType });
    const peripheral = target.clone();
    const material = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, toneMapped: true,
      uniforms: { image: { value: target.texture }, texel: { value: new THREE.Vector2(1, 1) }, blur: { value: 0 }, opacity: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `
        uniform sampler2D image; uniform vec2 texel; uniform float blur; uniform float opacity; varying vec2 vUv;
        void main(){
          vec4 color;
          if(blur < .01){ color=texture2D(image,vUv); }
          else {
            vec3 rgb=vec3(0.); float alpha=0.; float total=0.;
            for(int x=-2;x<=2;x++) for(int y=-2;y<=2;y++){
              vec2 offset=vec2(float(x),float(y)); float weight=exp(-dot(offset,offset)*.5);
              vec4 sampleColor=texture2D(image,vUv+offset*texel*blur*1.0403);
              rgb+=sampleColor.rgb*sampleColor.a*weight; alpha+=sampleColor.a*weight; total+=weight;
            }
            color=vec4(rgb/max(alpha,.00001),alpha/total);
          }
          gl_FragColor=vec4(color.rgb,color.a*opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), overlay = new THREE.Scene();
    overlay.add(quad);
    return { target, peripheral, material, quad, overlay, camera: new THREE.Camera(), viewport: new THREE.Vector4(), scissor: new THREE.Vector4(), clear: new THREE.Color() };
  }, []);
  useEffect(() => () => { resources.target.dispose(); resources.peripheral.dispose(); resources.quad.geometry.dispose(); resources.material.dispose(); }, [resources]);
  useFrame(() => {
    const entries = [...registry.entries.values()], products = entries.filter(entry => entry.root.visible && entry.showroom?.visible);
    if (!registry.showroomComposite || !products.length) { gl.render(scene, camera); return; }
    gl.getDrawingBufferSize(dimensions.current);
    const width = Math.max(1, dimensions.current.x), height = Math.max(1, dimensions.current.y);
    const previous = { target: gl.getRenderTarget(), face: gl.getActiveCubeFace(), mip: gl.getActiveMipmapLevel(),
      autoClear: gl.autoClear, clearAlpha: gl.getClearAlpha(), scissorTest: gl.getScissorTest(),
      visibility: entries.map(entry => [entry.root, entry.root.visible]) };
    gl.getClearColor(resources.clear); gl.getViewport(resources.viewport); gl.getScissor(resources.scissor);
    let calls = 0, triangles = 0;
    try {
      gl.setRenderTarget(previous.target, previous.face, previous.mip);
      gl.setScissorTest(false); gl.setClearColor(0, 0); gl.autoClear = false; gl.clear(true, true, true);
      for (const entry of entries) entry.root.visible = false;
      // Blurred peripheral images compose first; the sharp center is last.
      products.sort((a, b) => Math.abs(b.showroom.offset) - Math.abs(a.showroom.offset));
      for (const entry of products) {
        const pose = entry.showroom, divisor = pose.blur > .1 ? 1.5 : 1;
        const w = Math.max(1, Math.round(width / divisor)), h = Math.max(1, Math.round(height / divisor));
        const target = divisor === 1 ? resources.target : resources.peripheral;
        if (target.width !== w || target.height !== h) target.setSize(w, h);
        gl.setRenderTarget(target); gl.setClearColor(0, 0); gl.clear(true, true, true);
        entry.root.visible = true; gl.render(scene, camera); entry.root.visible = false;
        calls += gl.info.render.calls; triangles += gl.info.render.triangles;
        resources.material.uniforms.texel.value.set(1 / w, 1 / h);
        resources.material.uniforms.image.value = target.texture;
        resources.material.uniforms.blur.value = pose.blur * width / Math.max(1, size.width) / divisor;
        resources.material.uniforms.opacity.value = pose.opacity;
        gl.setRenderTarget(previous.target, previous.face, previous.mip);
        gl.render(resources.overlay, resources.camera);
        calls += gl.info.render.calls;
      }
      if (import.meta.env.VITE_EXPERIENCE_TESTS === 'true') {
        const host = gl.domElement.closest('.s25-stage-canvas');
        if (host) { host.dataset.showroomDrawCalls = String(calls); host.dataset.showroomTriangles = String(triangles); host.dataset.showroomPasses = String(products.length); }
      }
    } finally {
      for (const [root, visible] of previous.visibility) root.visible = visible;
      gl.autoClear = previous.autoClear; gl.setRenderTarget(previous.target, previous.face, previous.mip);
      gl.setClearColor(resources.clear, previous.clearAlpha); gl.setViewport(resources.viewport);
      gl.setScissor(resources.scissor); gl.setScissorTest(previous.scissorTest);
    }
  }, 1);
  return null;
}
