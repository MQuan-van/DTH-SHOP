import {useLayoutEffect,useRef} from 'react';
import gsap from 'gsap';

export const ACCOUNT_MOTION=Object.freeze({open:.64,close:.54,contentIn:.30,contentOut:.14,switchOut:.09,switchIn:.22,detailOut:.10,detailIn:.22,popupIn:.20,popupOut:.14});

/** Persistent views, latest intent wins. Kill preserves current pixels; revert is unmount-only. */
export function useAccountMotion(root,section,reduced,fullWorkspace=false){
  const context=useRef(null),timeline=useRef(null),epoch=useRef(0),previous=useRef(section);
  const progress=useRef({value:section==='garage'?0:1}),destination=useRef(section==='garage'?0:1),sceneTween=useRef(null),contentDone=useRef(true),compact=useRef(typeof innerWidth === 'number' && innerWidth<=760);
  const yieldProgress=useRef({value:fullWorkspace?1:0}),yieldTarget=useRef(fullWorkspace?1:0),yieldTween=useRef(null);
  function paint(){const scene=root.current?.querySelector('.aa-scene-composition');if(!scene)return;const p=progress.current.value,q=yieldProgress.current.value;gsap.set(scene,{xPercent:24*p+8*q,yPercent:compact.current?0:-2*p,y:compact.current?-155*p:0,scale:1-(compact.current ? .58 : .38)*p-.06*q,opacity:compact.current?(1-p)*(1-q):1-q,force3D:true});scene.dataset.motionProgress=String(p);scene.dataset.motionYield=String(q);scene.dataset.motionUpdatedAt=String(performance.now());scene.dataset.motionTickerTime=String(gsap.ticker.time);}
  function finish(){if(contentDone.current&&Math.abs(progress.current.value-destination.current)<.00001&&Math.abs(yieldProgress.current.value-yieldTarget.current)<.00001&&root.current)root.current.dataset.motionState='settled';}
  useLayoutEffect(()=>{
    const host=root.current;
    if (!host) return;
    context.current=gsap.context(()=>{},host);
    host.querySelectorAll('[data-panel]').forEach(node=>{
      const open=node.dataset.panel===section;node.hidden=!open;node.inert=!open;node.setAttribute('aria-hidden',String(!open));node.dataset.presence=open?'open':'closed';
    });
    context.current.add(paint);
    const resize=()=>{compact.current=innerWidth<=760;paint();};window.addEventListener('resize',resize);
    host.dataset.motionState='settled';
    return()=>{epoch.current++;timeline.current?.kill();sceneTween.current?.kill();yieldTween.current?.kill();window.removeEventListener('resize',resize);context.current?.revert();};
  },[]);
  useLayoutEffect(()=>{
    const host=root.current; if (!host || !context.current) return;
    const token=++epoch.current,from=previous.current;previous.current=section;
    timeline.current?.kill();
    const nodes=[...host.querySelectorAll('[data-panel]')],incoming=nodes.find(node=>node.dataset.panel===section);
    if (!incoming) return;
    const target=section==='garage'?0:1;
    host.dataset.motionState=section==='garage'?'returning':from==='garage'?'opening':'switching';
    contentDone.current=false;
    context.current.add(()=>{
      const nextYield=fullWorkspace?1:0;
      if(nextYield!==yieldTarget.current||reduced){
        yieldTween.current?.kill();yieldTarget.current=nextYield;
        if(reduced){yieldProgress.current.value=nextYield;paint();}
        else yieldTween.current=gsap.to(yieldProgress.current,{value:nextYield,duration:.28,ease:'power2.out',onUpdate:paint,onComplete:finish});
      }
      if(reduced||target!==destination.current||(!sceneTween.current?.isActive()&&Math.abs(progress.current.value-target)>.00001)){
        sceneTween.current?.kill();destination.current=target;
        if(reduced){progress.current.value=target;paint();}
        else{const distance=Math.abs(target-progress.current.value),base=target?ACCOUNT_MOTION.open:ACCOUNT_MOTION.close;
          sceneTween.current=gsap.to(progress.current,{value:target,duration:distance<.00001?0:base*Math.max(.35,Math.sqrt(distance)),ease:'power2.out',onUpdate:paint,onComplete:finish});
        }
      }
      // Only one content surface paints at a time. A retarget starts with the
      // currently painted owner, never reveals an abandoned pending target.
      const painted=nodes.filter(node=>!node.hidden).sort((a,b)=>Number(gsap.getProperty(b,'opacity'))-Number(gsap.getProperty(a,'opacity')))[0];
      const switching=from!=='garage'&&section!=='garage';
      const handoff=reduced||!painted||painted===incoming?0:switching?ACCOUNT_MOTION.switchOut:ACCOUNT_MOTION.contentOut;
      const tl=gsap.timeline({onComplete:()=>{if(epoch.current===token){contentDone.current=true;finish();}}});timeline.current=tl;
      for(const node of nodes){
        if(node===incoming)continue;
        node.inert=true;node.setAttribute('aria-hidden','true');node.style.pointerEvents='none';
        if(node!==painted){node.hidden=true;node.dataset.presence='closed';continue;}
        node.dataset.presence='closing';
        tl.to(node,{opacity:0,y:node.dataset.panel==='garage'?0:-8,duration:handoff,ease:'power2.in',onComplete:()=>{
          if(epoch.current!==token||node.dataset.panel===previous.current)return;node.hidden=true;node.dataset.presence='closed';
        }},0);
      }
      const fresh=incoming.hidden;
      incoming.inert=true;incoming.setAttribute('aria-hidden','true');incoming.style.pointerEvents='none';incoming.dataset.presence='pending';
      if(fresh)gsap.set(incoming,{opacity:0,y:section==='garage'?0:14});
      tl.call(()=>{
        if(epoch.current!==token)return;
        incoming.hidden=false;incoming.inert=false;incoming.setAttribute('aria-hidden','false');incoming.style.pointerEvents=section==='garage'?'none':'auto';incoming.dataset.presence='opening';
      },null,handoff);
      tl.to(incoming,{opacity:1,y:0,duration:reduced?0:section==='garage'?.26:switching?ACCOUNT_MOTION.switchIn:ACCOUNT_MOTION.contentIn,ease:'power3.out',onComplete:()=>{
        if(epoch.current===token)incoming.dataset.presence='open';
      }},handoff);
    });
  },[section,reduced,fullWorkspace]);
}

/** List/detail is a separate spatial relationship, not another Garage transition. */
export function useOrderMotion(root,orderId,active,reduced,origin){
  const context=useRef(null),timeline=useRef(null),epoch=useRef(0),last=useRef(null);
  useLayoutEffect(()=>{context.current=gsap.context(()=>{},root.current);return()=>{epoch.current++;timeline.current?.kill();context.current?.revert();};},[]);
  useLayoutEffect(()=>{
    const list=root.current.querySelector('.aa-order-list'),detail=root.current.querySelector('.aa-receipt');
    if(!list||!detail)return;
    const token=++epoch.current,changed=last.current!==orderId;last.current=orderId;timeline.current?.kill();
    const incoming=orderId?detail:list,outgoing=orderId?list:detail;
    context.current.add(()=>{
      const fresh=incoming.hidden;
      incoming.inert=true;incoming.setAttribute('aria-hidden','true');incoming.style.pointerEvents='none';
      outgoing.inert=true;outgoing.setAttribute('aria-hidden','true');outgoing.style.pointerEvents='none';
      const moving=active&&changed&&!reduced;
      const handoff=moving&&!outgoing.hidden?ACCOUNT_MOTION.detailOut:0;
      if(fresh)gsap.set(incoming,{opacity:moving?0:1,x:moving?(orderId?18:-10):0,y:0});
      const tl=gsap.timeline();timeline.current=tl;
      tl.to(outgoing,{opacity:0,x:moving?(orderId?-12:16):0,duration:handoff,ease:'power2.in',onComplete:()=>{if(epoch.current===token)outgoing.hidden=true;}},0);
      const title=detail.querySelector('h2');
      tl.call(()=>{
        if(epoch.current!==token)return;
        incoming.hidden=false;incoming.inert=!active;incoming.setAttribute('aria-hidden',String(!active));incoming.style.pointerEvents=active?'auto':'none';
        if(!orderId&&origin.current?.scrollElement?.isConnected)origin.current.scrollElement.scrollTop=origin.current.scrollTop;
        if(orderId&&moving&&title){const distance=Math.max(-60,Math.min(60,(origin.current?.top||title.getBoundingClientRect().top)-title.getBoundingClientRect().top));gsap.set(title,{y:distance});}
      },null,handoff);
      tl.to(incoming,{opacity:1,x:0,duration:moving?ACCOUNT_MOTION.detailIn:0,ease:'power3.out',onComplete:()=>{
        if(epoch.current!==token||!active||!changed)return;
        if(orderId)detail.querySelector('h2')?.focus({preventScroll:true});
        else if(origin.current?.element?.isConnected){if(origin.current.scrollElement?.isConnected)origin.current.scrollElement.scrollTop=origin.current.scrollTop;origin.current.element.focus({preventScroll:true});}
      }},handoff);
      if(orderId&&moving&&title){
        tl.to(title,{y:0,duration:ACCOUNT_MOTION.detailIn,ease:'power3.out'},handoff);
      }
    });
  },[orderId,active,reduced]);
}

export function usePopupMotion(root,open,reduced,trigger){
  const context=useRef(null),tween=useRef(null),epoch=useRef(0);
  useLayoutEffect(()=>{context.current=gsap.context(()=>{},root.current);return()=>{epoch.current++;tween.current?.kill();context.current?.revert();};},[]);
  useLayoutEffect(()=>{
    const node=root.current.querySelector('.aa-live-options');if(!node)return;
    const token=++epoch.current;tween.current?.kill();
    context.current.add(()=>{
      if(open){const fresh=node.hidden;node.hidden=false;node.inert=false;node.setAttribute('aria-hidden','false');if(fresh)gsap.set(node,{opacity:0,y:-8});
        tween.current=gsap.to(node,{opacity:1,y:0,duration:reduced?0:ACCOUNT_MOTION.popupIn,ease:'power3.out',onComplete:()=>{if(epoch.current===token)node.querySelector('button')?.focus({preventScroll:true});}});
      }else{node.inert=true;node.setAttribute('aria-hidden','true');
        if(node.contains(document.activeElement))trigger.current?.focus({preventScroll:true});
        tween.current=gsap.to(node,{opacity:0,y:-6,duration:reduced?0:ACCOUNT_MOTION.popupOut,ease:'power2.in',onComplete:()=>{if(epoch.current===token)node.hidden=true;}});
      }
    });
  },[open,reduced]);
}
