import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {studioActionsAvailable25, studioLayoutTop25} from '../frontend/src/experience/spatial25/studioInteraction25.logic.mjs';
import {sampleStatementIntro25} from '../frontend/src/experience/spatial25/statement-intro25.logic.mjs';

test('statement and offscreen entrance keep Studio controls inaccessible',()=>{
  for(const p of [0,.1,.3,.58,.7,.84,.86,.9,.95])assert.equal(studioActionsAvailable25(sampleStatementIntro25(p)),false);
});
test('painted actions near native scroll end do not require exact p=1',()=>{
  for(const p of [.98,.99,2879/2880,1])assert.equal(studioActionsAvailable25(sampleStatementIntro25(p)),true);
});
test('reverse scroll restores the same bounded gate; invalid samples never enable it',()=>{
  assert.equal(studioActionsAvailable25(sampleStatementIntro25(.99)),true);
  assert.equal(studioActionsAvailable25(sampleStatementIntro25(.58)),false);
  for(const sample of [null,{}, {studio:NaN},{studio:.95,statement:{opacity:.3}},{studio:.95,statement:{}}])assert.equal(studioActionsAvailable25(sample),false);
});
test('scroll origin uses layout offsets, unaffected by route translation or scale',()=>{
  const body={offsetTop:0,offsetParent:null};
  const main={offsetTop:0,clientTop:0,offsetParent:body};
  const track={offsetTop:0,offsetParent:main,getBoundingClientRect(){throw Error('Transformed origin must not be used.');}};
  assert.equal(studioLayoutTop25(track),0);
  assert.equal(studioLayoutTop25({offsetTop:24,offsetParent:{offsetTop:60,clientTop:2,offsetParent:body}}),86);
  assert.throws(()=>studioLayoutTop25({offsetTop:NaN}),TypeError);
  const cycle={offsetTop:0};cycle.offsetParent=cycle;assert.throws(()=>studioLayoutTop25(cycle),TypeError);
});
test('DOM actions, camera and Inspect tools use one readiness policy',()=>{
  const read=file=>readFileSync(new URL('../frontend/src/experience/'+file,import.meta.url),'utf8');
  const view=read('spatial25/StudioSpatial25.jsx'),director=read('studio25Preview/GalleryMotionDirector25.jsx');
  assert.match(view,/visible=\{allowed && !blocked && !expanded && scroll\.interactive\}/);
  assert.match(view,/canInspect = .*scroll\.interactive/);
  assert.match(view,/enabled: allowed && scroll\.interactive/);
  assert.match(director,/!studioActionsAvailable25\(sample\)/);
  assert.match(director,/!studioActionsAvailable25\(sampleIntro\(\)\)/);
  assert.doesNotMatch(director,/sample(?:Intro\(\))?\.progress < 1/);
  assert.match(read('spatial25/gallery-motion25.css'),/data-gallery-interactive='false'/);
  assert.match(read('spatial25/showroom-integration25.css'),/data-gallery-interactive='true'/);
  assert.match(read('studio25Preview/SpatialStage25.jsx'),/resize=\{\{ offsetSize: true \}\}/);
});
