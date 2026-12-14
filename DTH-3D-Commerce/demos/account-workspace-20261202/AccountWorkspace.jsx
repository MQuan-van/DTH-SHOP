import React, {useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState} from 'react';
import {gsap} from 'gsap';
import VehicleScene from './VehicleScene.jsx';
import WorkspacePanels from './WorkspacePanels.jsx';
import {SECTIONS} from './fixtures.mjs';
import {initialState,reducer,SCENARIOS,validateProfile} from './state.mjs';
import './account-workspace.css';

function Icon({name,...props}) {
  const paths={
    garage:<><path d="m3 9 9-6 9 6v12H3Z"/><path d="M7 21V11h10v10M7 15h10"/></>,
    profile:<><circle cx="12" cy="7" r="3.5"/><path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2"/></>,
    orders:<><path d="M5 7h14l1 14H4L5 7Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></>,
    payments:<><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3"/></>,
    messages:<><path d="M21 11a8 8 0 0 1-8 8H6l-4 3V11a9 9 0 0 1 19 0Z"/><path d="M7 9h10M7 13h6"/></>,
    menu:<path d="M4 7h16M4 12h16M4 17h16"/>,close:<path d="m6 6 12 12M6 18 18 6"/>,
    inspect:<><ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-32 12 12)"/><circle cx="12" cy="12" r="3"/></>,
    reset:<><path d="M4 8a8 8 0 1 1-1 7M4 3v5h5"/></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>{paths[name]||paths.garage}</svg>;
}
function useMedia(query) {
  const [matches,set]=useState(()=>window.matchMedia(query).matches);
  useEffect(()=>{const media=window.matchMedia(query);const change=()=>set(media.matches);change();media.addEventListener('change',change);return()=>media.removeEventListener('change',change);},[query]);
  return matches;
}
const panelTitles={garage:'Your garage',profile:'Your profile',orders:'Orders',payments:'Payments',messages:'Messages',builds:'Saved builds'};
const isField=target=>target instanceof HTMLElement && Boolean(target.closest('input,textarea,select,[contenteditable=true]'));

export default function AccountWorkspace() {
  const scenario=SCENARIOS.includes(new URLSearchParams(location.search).get('scenario'))?new URLSearchParams(location.search).get('scenario'):'normal';
  const [state,dispatch]=useReducer(reducer,scenario,initialState);
  const [section,setSection]=useState(null),[menu,setMenu]=useState(null),[inspect,setInspect]=useState(false);
  const [typing,setTyping]=useState(false),[confirm,setConfirm]=useState(null),[forcedError,setForcedError]=useState(scenario==='model-error');
  const [hidden,setHidden]=useState(document.hidden);
  const [sceneStatus,setSceneStatus]=useState({phase:'loading',vehicleId:state.previewId}),[displayedId,setDisplayedId]=useState(state.previewId);
  const reduced=useMedia('(prefers-reduced-motion: reduce)'),mobile=useMedia('(max-width: 760px)');
  const root=useRef(null),scene=useRef(null),sceneBox=useRef(null),panel=useRef(null),panelBody=useRef(null),menuDialog=useRef(null);
  const motion=useRef(null),closing=useRef(false),confirmTrigger=useRef(null);
  const stateRef=useRef(state),requestedId=useRef(state.previewId),timers=useRef(new Set()),alive=useRef(true),busy=useRef({profile:false,chat:false});
  const failures=useRef({profile:scenario==='error',chat:scenario==='error'}),lastTrigger=useRef(null),returnMenuFocus=useRef(null),opened=useRef(false);
  stateRef.current=state;requestedId.current=state.previewId;
  const vehicle=state.vehicles.find(v=>v.id===state.previewId);
  const shown=state.vehicles.find(v=>v.id===displayedId)||vehicle;
  const actualReady=sceneStatus.phase==='ready'&&sceneStatus.vehicleId===state.previewId&&Boolean(vehicle.spec.file);
  const missing=!vehicle.spec.file,failed=sceneStatus.phase==='error';
  const later=(fn,ms=650)=>{const timer=setTimeout(()=>{timers.current.delete(timer);if(alive.current)fn();},ms);timers.current.add(timer);return timer;};
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;timers.current.forEach(clearTimeout);timers.current.clear();};},[]);
  useEffect(()=>{const update=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
  useEffect(()=>{if(typing||reduced||menu||hidden){root.current?.style.setProperty('--gd2-pointer-x','0px');root.current?.style.setProperty('--gd2-pointer-y','0px');}},[typing,reduced,menu,hidden]);
  useEffect(()=>{if(scenario!=='loading')return;const timer=later(()=>['orders','payments','messages'].forEach(s=>dispatch({type:'load',section:s,status:'ready'})),2400);return()=>{clearTimeout(timer);timers.current.delete(timer);};},[scenario]);
  const openSection=useCallback(next=>{
    const trigger=document.activeElement;
    if(trigger instanceof HTMLElement&&!trigger.closest('[data-workspace-panel],dialog'))lastTrigger.current=trigger;
    closing.current=false;gsap.killTweensOf(panel.current);
    if(panel.current)motion.current?.add(()=>gsap.to(panel.current,{opacity:1,x:0,duration:window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:.2,ease:'power2.out',overwrite:true}));
    setInspect(false);setConfirm(null);setSection(next);
    if(next==='messages')dispatch({type:'chat-read'});
  },[]);
  const closePanel=useCallback(()=>{
    if(closing.current)return;closing.current=true;
    const finish=()=>{
      if(!alive.current||!closing.current)return;
      closing.current=false;setConfirm(null);setSection(null);setTyping(false);
      requestAnimationFrame(()=>{const target=lastTrigger.current;const visible=target?.isConnected&&target.getClientRects().length>0;
        if(visible)target.focus({preventScroll:true});else root.current?.querySelector(mobile?'.gd2-mobile-account':'[data-nav="garage"]')?.focus({preventScroll:true});});
    };
    if(reduced||!panel.current)finish();
    else motion.current?.add(()=>gsap.to(panel.current,{opacity:0,x:18,duration:.18,ease:'power1.in',overwrite:true,onComplete:finish}));
  },[mobile,reduced]);
  function dismissConfirm(){setConfirm(null);requestAnimationFrame(()=>{const target=confirmTrigger.current;if(target?.isConnected)target.focus();else panel.current?.querySelector('[data-panel-close]')?.focus({preventScroll:true});});}
  useEffect(()=>{
    const onKey=event=>{
      if(event.key!=='Escape'||menu)return;
      if(confirm){dismissConfirm();return;}
      if(inspect){setInspect(false);scene.current?.reset();return;}
      if(section)closePanel();
    };
    window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
  },[section,inspect,confirm,menu,closePanel]);
  useEffect(()=>{
    const dialog=menuDialog.current;
    if(menu){returnMenuFocus.current=document.activeElement;dialog.showModal();}
    else if(dialog.open){dialog.close();returnMenuFocus.current?.focus({preventScroll:true});}
  },[menu]);
  useEffect(()=>{if(!section)return;const timer=setTimeout(()=>{panel.current?.querySelector('[data-panel-close]')?.focus({preventScroll:true});},reduced?0:180);return()=>clearTimeout(timer);},[section,reduced]);
  useEffect(()=>{if(confirm){panelBody.current?.scrollTo({top:0,behavior:'instant'});panel.current?.querySelector('.gd2-confirm button')?.focus({preventScroll:true});}},[confirm]);
  useLayoutEffect(()=>{motion.current=gsap.context(()=>{},root);return()=>{motion.current?.revert();motion.current=null;};},[]);
  useLayoutEffect(()=>{
    if(!root.current||!motion.current)return;
    motion.current.add(()=>{
      if(section&&panel.current)gsap.fromTo(panel.current,{opacity:opened.current?.6:0,x:opened.current?8:24},{opacity:1,x:0,duration:reduced?0:.3,ease:'power2.out'});
    });
    const fit=()=>motion.current?.add(()=>{
      const right=section&&!mobile?(panel.current?.offsetWidth||0)+40:mobile?0:24;
      gsap.to(sceneBox.current,{right,left:mobile?0:156,duration:reduced?0:.36,ease:'power2.inOut',overwrite:true});
    });
    fit();window.addEventListener('resize',fit);
    opened.current=Boolean(section);
    if(panelBody.current)panelBody.current.scrollTop=0;
    return()=>window.removeEventListener('resize',fit);
  },[Boolean(section),mobile,reduced]);
  useLayoutEffect(()=>{
    if(!section||!panelBody.current)return;
    panelBody.current.scrollTop=0;
    const ctx=gsap.context(()=>gsap.fromTo(panelBody.current,{opacity:.45,y:8},{opacity:1,y:0,duration:reduced?0:.2,ease:'power1.out'}),root);
    return()=>ctx.revert();
  },[section,state.orderId,state.paymentOrderId,reduced]);
  const onStatus=useCallback(value=>{
    if(value.vehicleId!==requestedId.current)return;
    setSceneStatus(value);if(value.phase==='ready')setDisplayedId(value.vehicleId);
  },[]);
  const actions={
    setSection:openSection,
    previewVehicle:id=>{setInspect(false);setForcedError(false);dispatch({type:'preview',id});setSceneStatus({phase:stateRef.current.vehicles.find(v=>v.id===id)?.spec.file?'loading':'missing',vehicleId:id});},
    garage:(action,id)=>dispatch({type:'garage',action,id:action==='clear-default'?'':id}),
    startBuild:(id=stateRef.current.previewId)=>{dispatch({type:'garage',action:'use',id});dispatch({type:'handoff',value:{kind:'new',vehicleId:id}});openSection('builds');},
    openBuild:id=>{const build=stateRef.current.builds.find(b=>b.id===id);if(!build)return;dispatch({type:'garage',action:'use',id:build.vehicleId});dispatch({type:'handoff',value:{kind:'saved',vehicleId:build.vehicleId,buildId:id,name:build.name}});},
    editProfile:()=>dispatch({type:'profile-edit'}),changeProfile:(field,value)=>dispatch({type:'profile-change',field,value}),
    saveProfile:()=>{
      if(busy.current.profile)return;
      const draft={displayName:stateRef.current.profileDraft.displayName.trim(),phone:stateRef.current.profileDraft.phone.trim()};
      const errors=validateProfile(draft);if(Object.keys(errors).length){dispatch({type:'profile-errors',errors});return;}
      busy.current.profile=true;dispatch({type:'profile-save-start'});
      later(()=>{busy.current.profile=false;if(failures.current.profile){failures.current.profile=false;dispatch({type:'profile-errors',errors:{form:'Simulated connection failure. Your draft is safe; try Save changes again.'}});}else dispatch({type:'profile-saved',draft});});
    },
    cancelProfile:()=>{if(!busy.current.profile)dispatch({type:'profile-cancel'});},
    openOrder:id=>dispatch({type:'open-order',id}),openPayment:id=>dispatch({type:'open-payment',id}),
    changeMessage:value=>dispatch({type:'chat-draft',value}),
    sendMessage:()=>{
      if(busy.current.chat)return;const body=stateRef.current.chat.draft.trim();
      if(!body){dispatch({type:'notice',value:'Write a message before sending.'});return;}
      const clientId=crypto.randomUUID();send({id:clientId,clientId,seq:Math.max(0,...stateRef.current.chat.messages.map(m=>m.seq))+1,senderRole:'customer',body,createdAt:new Date().toISOString(),status:'sending',demoOnly:true},false);
    },
    retryMessage:clientId=>{const chat=stateRef.current.chat;const id=typeof clientId==='string'?clientId:chat.failedClientId;const message=chat.messages.find(m=>m.clientId===id&&m.status==='failed');if(message)send(message,true);},
    retrySection:target=>{dispatch({type:'load',section:target,status:'loading'});later(()=>dispatch({type:'load',section:target,status:'ready'}));},
    confirmRemoveVehicle:id=>{confirmTrigger.current=document.activeElement;setConfirm({kind:'vehicle',id,label:stateRef.current.vehicles.find(v=>v.id===id)?.label});},
    renameBuild:(id,name)=>dispatch({type:'rename-build',id,name}),
    removeBuild:id=>{confirmTrigger.current=document.activeElement;setConfirm({kind:'build',id,label:stateRef.current.builds.find(b=>b.id===id)?.name});},
  };
  function send(message,retry){
    if(busy.current.chat)return;busy.current.chat=true;
    dispatch({type:'chat-start',message:{...message,status:'sending'},preserveDraft:retry});
    later(()=>{busy.current.chat=false;const failed=failures.current.chat&&!retry;failures.current.chat=false;dispatch({type:'chat-finish',clientId:message.clientId,failed});});
  }
  const confirmRemoval=()=>{if(confirm.kind==='vehicle')dispatch({type:'garage',action:'remove',id:confirm.id});else dispatch({type:'remove-build',id:confirm.id});dismissConfirm();};
  const openMenu=kind=>setMenu(kind);
  const switchFromMenu=id=>{setMenu(null);openSection(id);};
  const debug={...state,activePanel:section,inspect,typing,scenario,scene:sceneStatus,displayedId};
  return <div ref={root} className={`gd2-workspace${section?' gd2-workspace--panel':''}${inspect?' gd2-workspace--inspect':''}`} data-demo-state={JSON.stringify(debug)} data-active-panel={section||''} data-ambient-paused={typing||reduced||Boolean(menu)||hidden}
    onPointerMove={event=>{if(typing||reduced||menu||hidden||event.pointerType==='touch')return;const box=root.current.getBoundingClientRect();root.current.style.setProperty('--gd2-pointer-x',`${((event.clientX-box.left)/box.width-.5)*28}px`);root.current.style.setProperty('--gd2-pointer-y',`${((event.clientY-box.top)/box.height-.5)*18}px`);}}
    onPointerLeave={()=>{root.current.style.setProperty('--gd2-pointer-x','0px');root.current.style.setProperty('--gd2-pointer-y','0px');}}
    onFocusCapture={event=>setTyping(isField(event.target))} onBlurCapture={()=>requestAnimationFrame(()=>setTyping(isField(document.activeElement)))}>
    <a className="gd2-skip" href="#gd2-main">Skip to garage</a>
    <header className="gd2-header"><a className="gd2-brand" href="/" aria-label="DTH Private Garage design preview"><span className="gd2-brand-mark" aria-hidden="true">///</span><strong>DTH</strong><span className="gd2-brand-divider"/><span>Private Garage</span></a>
      <div className="gd2-header-actions"><button type="button" className="gd2-mobile-account gd2-plain-button" aria-haspopup="dialog" onClick={()=>openMenu('account')}><Icon name="profile"/>Account</button><span className="gd2-member"><span className="gd2-avatar" aria-hidden="true">R</span><span>{state.profile.displayName}<small>Design preview</small></span></span><button type="button" className="gd2-menu-button gd2-plain-button" onClick={()=>openMenu('site')} aria-haspopup="dialog"><span>Menu</span><Icon name="menu"/></button></div>
    </header>
    <main id="gd2-main" className="gd2-main" tabIndex={-1}>
      <nav className="gd2-rail" aria-label="Account sections"><span className="gd2-rail-caption">Your space</span>{SECTIONS.map(([id,title])=><button key={id} type="button" data-nav={id} aria-controls="gd2-panel" aria-expanded={section===id||(section==='builds'&&id==='garage')} aria-current={section===id?'page':undefined} onClick={()=>openSection(id)}><Icon name={id}/><span>{title}</span>{id==='messages'&&state.chat.unread>0&&<span className="gd2-unread">{state.chat.unread}</span>}</button>)}<span className="gd2-rail-bottom">Built around<br/>your next ride.</span></nav>
      <div className="gd2-backdrop" aria-hidden="true"><span>GARAGE</span><i/></div>
      <div className="gd2-hero-copy"><span className="gd2-eyebrow">THE PRIVATE COLLECTION</span><h1>A space for<br/>your next idea.</h1></div>
      <div ref={sceneBox} className="gd2-scene-box" aria-label={`${missing||failed?vehicle.label:shown.label} 3D vehicle`} style={{visibility:missing||failed?'hidden':'visible'}}>
        <VehicleScene ref={scene} vehicle={vehicle} active={!menu&&!(mobile&&section)} blocked={Boolean(menu)||Boolean(confirm)} typing={typing} inspect={inspect} reduced={reduced} composition={section?'panel':'hero'} onStatus={onStatus} forceError={forcedError}/>
      </div>
      {!actualReady&&<div className={`gd2-scene-state${section?' gd2-scene-state--compact':''}`} role={failed?'alert':'status'}>
        {!missing&&!failed&&<span className="gd2-loader" aria-hidden="true"/>}
        <h2>{missing?'A place for NVX V1.':failed?'The ride is still yours.':`Preparing ${vehicle.label}`}</h2>
        <p>{missing?'The correct V1 model has not been supplied. Save or use this version without a 3D preview.':failed?sceneStatus.message:'Loading the original vehicle model. Your account tools are ready.'}</p>
        {failed&&<button type="button" className="gd2-secondary" onClick={()=>{setForcedError(false);setSceneStatus({phase:'loading',vehicleId:vehicle.id});scene.current?.retry();}}>Retry 3D</button>}
      </div>}
      <div className="gd2-vehicle-caption"><span className="gd2-eyebrow">{vehicle.make} / {missing?'MODEL NOT SUPPLIED':actualReady?'ORIGINAL 3D MODEL':failed?'PREVIEW UNAVAILABLE':'LOADING VEHICLE'}</span><h2>{actualReady?vehicle.label:!missing&&!failed?shown.label:vehicle.label}<span className="gd2-caption-dot"/></h2><p>{state.garage.vehicleIds.includes(vehicle.id)?'In your garage':'Not saved'}{state.garage.defaultVehicleId===vehicle.id?' · Your default':''}</p>
        <div className="gd2-hero-actions"><button type="button" className="gd2-primary" onClick={()=>actions.startBuild(vehicle.id)}>Start a build</button><button type="button" className="gd2-secondary" onClick={()=>openSection('garage')}>Change vehicle</button><button type="button" className="gd2-secondary" disabled={!actualReady} onClick={()=>{setSection(null);setInspect(true);}}><Icon name="inspect"/>Inspect</button></div>
      </div>
      {inspect&&<div className="gd2-inspect-tools" aria-label="3D inspection controls"><span>Drag to orbit · use + / − to zoom</span><button type="button" aria-label="Rotate left" onClick={()=>scene.current?.rotate(-1)}>↶</button><button type="button" aria-label="Rotate right" onClick={()=>scene.current?.rotate(1)}>↷</button><button type="button" aria-label="Zoom in" onClick={()=>scene.current?.zoom(1)}>+</button><button type="button" aria-label="Zoom out" onClick={()=>scene.current?.zoom(-1)}>−</button><button type="button" onClick={()=>scene.current?.reset()}><Icon name="reset"/>Reset view</button><button type="button" onClick={()=>{setInspect(false);scene.current?.reset();}}>Done</button></div>}
      {section&&<section ref={panel} id="gd2-panel" className="gd2-panel" role="region" aria-labelledby="gd2-panel-title" data-workspace-panel data-section={section}>
        <header className="gd2-panel-header"><div><span className="gd2-eyebrow">PRIVATE GARAGE</span><h2 id="gd2-panel-title">{panelTitles[section]}</h2></div><button type="button" data-panel-close className="gd2-icon-button" aria-label={`Close ${panelTitles[section]}`} onClick={closePanel}><Icon name="close"/></button></header>
        <div ref={panelBody} className="gd2-panel-body" tabIndex={0} aria-label={`${panelTitles[section]} content`}>
          {confirm&&<div className="gd2-confirm" role="alert"><h3>Remove {confirm.label}?</h3><p>{confirm.kind==='vehicle'?`This removes the saved version in this demo.${state.garage.defaultVehicleId===confirm.id?' Your saved default will be cleared.':''} The original GLB and shopping choice stay intact.`:'This only removes the example saved build from this preview.'}</p><div><button type="button" className="gd2-secondary" onClick={dismissConfirm}>Keep it</button><button type="button" className="gd2-danger" onClick={confirmRemoval}>Confirm remove</button></div></div>}
          {state.notice&&<p className="gd2-notice" role="status">{state.notice}</p>}
          {section==='builds'&&state.handoff&&<div className="gd2-handoff" role="status"><strong>{state.handoff.kind==='saved'?`Open “${state.handoff.name}”`:'New build prepared'}</strong><p>{state.vehicles.find(v=>v.id===state.handoff.vehicleId)?.label}{state.handoff.buildId?` · ${state.handoff.buildId}`:''}</p><small>Demo handoff only. The live Build route is unchanged; no build is created here.</small><button type="button" className="gd2-secondary" onClick={()=>dispatch({type:'handoff',value:null})}>Dismiss</button></div>}
          <WorkspacePanels section={section} state={state} dispatch={dispatch} actions={actions} onRequestClose={closePanel}/>
        </div>
      </section>}
    </main>
    <footer className="gd2-demo-footer"><span><b>Interactive design preview</b><span> · Real NVX models, isolated example data. Changes reset on reload.</span></span><label>Test state<select aria-label="Test state" value={scenario} onChange={event=>{location.search=event.target.value==='normal'?'':`?scenario=${event.target.value}`;}}>{SCENARIOS.map(s=><option key={s} value={s}>{s==='normal'?'Normal':s.replace('-',' ')}</option>)}</select></label></footer>
    <dialog ref={menuDialog} className="gd2-menu-dialog" aria-labelledby="gd2-menu-title" onKeyDown={event=>{if(event.key!=='Tab')return;const items=[...event.currentTarget.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(item=>item.getClientRects().length);const first=items[0],last=items.at(-1);if(!first){event.preventDefault();return;}if(event.shiftKey&&(document.activeElement===first||!event.currentTarget.contains(document.activeElement))){event.preventDefault();last.focus();}else if(!event.shiftKey&&(document.activeElement===last||!event.currentTarget.contains(document.activeElement))){event.preventDefault();first.focus();}}} onCancel={event=>{event.preventDefault();setMenu(null);}} onClick={event=>{if(event.target===event.currentTarget)setMenu(null);}}><div className="gd2-menu-sheet"><header><h2 id="gd2-menu-title">{menu==='account'?'Account':'Explore DTH'}</h2><button type="button" className="gd2-icon-button" aria-label="Close menu" onClick={()=>setMenu(null)}><Icon name="close"/></button></header>{menu==='account'?<nav aria-label="Account mobile sections">{SECTIONS.map(([id,title])=><button key={id} type="button" onClick={()=>switchFromMenu(id)}><Icon name={id}/>{title}</button>)}</nav>:<><nav aria-label="DTH site">{[['Studio','/'],['Build','/shop?mode=build'],['Shop','/shop'],['Story','/story'],['Current account','/account']].map(([title,path])=><a key={title} href={`http://127.0.0.1:5173${path}`} target="_blank" rel="noreferrer">{title}<small>Open current app</small></a>)}</nav><p>Links open the existing application. This demo does not sign you in or change your account.</p></>}</div></dialog>
  </div>;
}
