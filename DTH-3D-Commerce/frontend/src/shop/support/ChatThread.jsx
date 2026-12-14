import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { studioRequest, studioUrl } from '../api';
import { useStore } from '../useStore';
import { useSupport } from './SupportProvider';
import { createChatDraftController } from './inbox.logic.mjs';
import './support.css';
const time=value=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'}).format(new Date(value));
const encodeFile=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('Could not read this image.'));reader.onload=()=>resolve({mime:file.type,base64:String(reader.result).split(',')[1]});reader.readAsDataURL(file);});
function ImageViewer({src,onClose}) {
  const ref=useRef(null);
  useEffect(()=>{const el=ref.current,previous=document.activeElement;el.showModal();return()=>{if(el.open)el.close();previous?.isConnected&&previous.focus();};},[]);
  return <dialog className="dth-chat-lightbox" ref={ref} aria-label="Support image" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===ref.current)onClose();}}><button type="button" onClick={onClose} autoFocus>Close image ×</button><img src={src} alt="Image shared in this support conversation"/></dialog>;
}
export default function ChatThread(props) {
  const store=useStore(),owner=`${store.user?.id||''}:${store.user?.role||''}:${store.getIdentityEpoch?.()??''}`;
  const privateDrafts=useMemo(()=>createChatDraftController(owner),[owner]);
  useEffect(()=>{privateDrafts.activate();return()=>privateDrafts.dispose();},[privateDrafts]);
  const drafts=props.draftController?.owner===owner?props.draftController:privateDrafts;
  return <ChatThreadSession key={`${owner}:${props.conversationId}`} {...props} draftController={drafts}/>;
}
function ChatThreadSession({conversationId,onMeta,composerTools=null,active=true,plainActions=false,draftController}) {
  const store=useStore(),support=useSupport();
  const [messages,setMessages]=useState([]),[meta,setMeta]=useState(null),[loading,setLoading]=useState(true),[requestError,setError]=useState('');
  const draftState=useSyncExternalStore(callback=>draftController.subscribe(conversationId,callback),()=>draftController.read(conversationId));
  const {text,file,pending}=draftState,error=draftState.error||requestError,sending=pending?.state==='sending';
  const setText=value=>draftController.update(conversationId,{text:value}),setFile=value=>draftController.update(conversationId,{file:value});
  const [preview,setPreview]=useState('');
  const [typing,setTyping]=useState(false),[older,setOlder]=useState(false),[loadingOlder,setLoadingOlder]=useState(false),[unseen,setUnseen]=useState(false),[large,setLarge]=useState('');
  const box=useRef(null),input=useRef(null),last=useRef(0),alive=useRef(true),requesting=useRef(false),again=useRef(false),follow=useRef(true),initialized=useRef(false),read=useRef(0),sendLock=useRef(false),typingClock=useRef(0),typingTimer=useRef(null),metaRef=useRef(onMeta);
  metaRef.current=onMeta;
  const activeRef=useRef(active);activeRef.current=active;
  const base=`/chat/conversations/${conversationId}`,role=store.user?.role;
  const epoch=useRef(store.getIdentityEpoch?.()).current,ownerValid=()=>draftController.isActive()&&epoch===store.getIdentityEpoch?.();
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;clearTimeout(typingTimer.current);};},[]);
  useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
  const markRead=useCallback(()=>{
    if(!alive.current||!activeRef.current||!draftController.isActive()||epoch!==store.getIdentityEpoch?.()||document.hidden||!document.hasFocus()||!follow.current||!last.current||last.current<=read.current)return;
    const value=last.current;read.current=value;
    studioRequest(`${base}/read`,{method:'POST',body:JSON.stringify({seq:value})}).catch(()=>{if(read.current===value)read.current=0;});
  },[base,draftController,epoch,store.getIdentityEpoch]);
  const reload=useCallback(async()=>{
    if(!activeRef.current||!alive.current||!draftController.isActive()||epoch!==store.getIdentityEpoch?.())return;
    if(requesting.current){again.current=true;return;}
    requesting.current=true;
    try{
      do{
        again.current=false;
        let more=true;
        while(more && alive.current && activeRef.current){
          const first=!initialized.current;
          const result=await studioRequest(`${base}/messages${first?'':`?after=${last.current}`}`);
          if(!alive.current||!activeRef.current||!draftController.isActive()||epoch!==store.getIdentityEpoch?.())return;
          initialized.current=true;setMeta(result.conversation);metaRef.current?.(result.conversation);
          if(first)setOlder(result.hasMore);
          if(result.data.length){
            last.current=Math.max(last.current,...result.data.map(m=>m.seq));
            setMessages(previous=>[...new Map([...previous,...result.data].map(m=>[m.id,m])).values()].sort((a,b)=>a.seq-b.seq));
            if(!follow.current)setUnseen(true);
          }
          more=!first && result.hasMore;
        }
      }while(again.current&&alive.current&&activeRef.current);
      if(alive.current){setError('');setLoading(false);}
    }catch(e){if(alive.current&&draftController.isActive()&&epoch===store.getIdentityEpoch?.()){setError(e.message);setLoading(false);if(e.status===401)store.setUser(null);}}
    finally{requesting.current=false;}
  },[base,store.setUser,store.getIdentityEpoch,draftController,epoch]);
  useEffect(()=>{if(!active)return;void reload();return support.subscribe((kind,data)=>{
    if(data.conversationId!==conversationId)return;
    if(kind==='change')void reload();
    if(kind==='typing'&&data.role!==role){setTyping(!!data.active);clearTimeout(typingTimer.current);typingTimer.current=setTimeout(()=>setTyping(false),4500);}
  });},[active,conversationId,role,reload,support.subscribe]);
  useEffect(()=>{if(active&&support.status==='live')void reload();},[active,support.status,support.revision,reload]);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{if(follow.current&&box.current){box.current.scrollTop=box.current.scrollHeight;setUnseen(false);}markRead();});
    return()=>cancelAnimationFrame(frame);
  },[messages,pending,markRead]);
  useEffect(()=>{const focus=()=>{if(activeRef.current&&!document.hidden){void reload();markRead();}};window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);return()=>{window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};},[reload,markRead]);
  useEffect(()=>{if(active){void reload();markRead();}},[active,reload,markRead]);
  const delivered=!!pending&&messages.some(m=>m.clientId===pending.clientId&&m.senderRole===role);
  // A stream update can arrive before the POST acknowledgement, or after that acknowledgement was lost.
  useEffect(()=>{if(delivered){draftController.update(conversationId,{pending:null,text:'',file:null,lastDraft:null,error:''});setError('');if(input.current)input.current.value='';}},[delivered,conversationId,draftController]);
  function type(value){if(!activeRef.current||!ownerValid())return;setText(value);if(Date.now()-typingClock.current>1800){typingClock.current=Date.now();studioRequest(`${base}/typing`,{method:'POST',body:JSON.stringify({active:!!value})}).catch(()=>{});}}
  function pick(next){if(!next||!activeRef.current||!ownerValid())return;if(!['image/png','image/jpeg','image/webp'].includes(next.type)||next.size>5*1024*1024){draftController.update(conversationId,{error:'Choose a JPEG, PNG or WebP up to 5 MiB.'});return;}draftController.update(conversationId,{file:next,error:''});setError('');}
  async function send(retry=false){
    const current=draftController.read(conversationId);
    if(!activeRef.current||!ownerValid()||sendLock.current||current.pending?.state==='sending'||(!retry&&!current.text.trim()&&!current.file)||(retry&&!current.pending))return;
    sendLock.current=true;setError('');follow.current=true;
    const previous=current.lastDraft;
    let draft=retry?current.pending:previous&&previous.text===current.text.trim()&&previous.file===current.file?previous:{clientId:crypto.randomUUID(),text:current.text.trim(),file:current.file};
    draftController.update(conversationId,{lastDraft:draft,pending:{...draft,state:'sending'},error:''});
    try{
      const image=draft.image|| (draft.file?await encodeFile(draft.file):null);draft={...draft,image};
      if(!ownerValid())return;
      draftController.update(conversationId,{lastDraft:draft,pending:{...draft,state:'sending'}});
      const result=await studioRequest(`${base}/messages`,{method:'POST',body:JSON.stringify({clientId:draft.clientId,text:draft.text,image})});
      if(!ownerValid())return;
      draftController.update(conversationId,{lastDraft:null,pending:null,text:'',file:null,error:''});
      if(alive.current){if(input.current)input.current.value='';if(result.conversation){setMeta(result.conversation);metaRef.current?.(result.conversation);}void reload();}
      support.refresh();
    }catch(e){if(ownerValid())draftController.update(conversationId,{lastDraft:draft,pending:{...draft,state:'failed'},error:e.message||'Message was not sent. Retry or edit the draft.'});}
    finally{sendLock.current=false;}
  }
  async function history(){
    if(!activeRef.current||!ownerValid()||!messages.length||loadingOlder)return;setLoadingOlder(true);
    const height=box.current?.scrollHeight||0,top=box.current?.scrollTop||0;follow.current=false;
    try{const result=await studioRequest(`${base}/messages?before=${messages[0].seq}`);if(!alive.current||!ownerValid())return;setOlder(result.hasMore);setMessages(prev=>[...new Map([...result.data,...prev].map(m=>[m.id,m])).values()].sort((a,b)=>a.seq-b.seq));requestAnimationFrame(()=>{if(box.current&&alive.current)box.current.scrollTop=top+box.current.scrollHeight-height;});}
    catch(e){if(alive.current)setError(e.message);}finally{if(alive.current)setLoadingOlder(false);}
  }
  const otherRead=role==='admin'?meta?.customerReadSeq:meta?.staffReadSeq;
  return <section className="dth-chat" aria-label="Support conversation" onFocusCapture={markRead} inert={!active}>
    <div className="dth-chat-connection" role="status"><i data-live={support.status==='live'}/>{support.status==='live'?'Live connection':support.status==='connecting'?'Connecting…':'Reconnecting — messages may be delayed'}</div>
    <div className="dth-chat-messages" ref={box} onScroll={()=>{const el=box.current;follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<70;if(follow.current){setUnseen(false);markRead();}}} role="log" aria-label="Messages" aria-live="polite" aria-relevant="additions">
      {older&&<button className="dth-chat-history" onClick={history} disabled={loadingOlder}>{loadingOlder?'Loading…':'Earlier messages'}</button>}
      {loading?<p className="dth-chat-empty">Loading conversation…</p>:!messages.length&&!pending?<div className="dth-chat-empty"><span className="dth-chat-empty-icon">↗</span><h3>Let’s find the right part.</h3><p>Ask a question or share a photo. Our support team can reply here.</p></div>:null}
      {messages.map(m=><article key={m.id} className="dth-chat-message" data-own={m.senderRole===role}><div className="dth-chat-bubble">{m.image&&<button className="dth-chat-image" onClick={()=>setLarge(studioUrl(m.image.path))} aria-label="Enlarge shared image"><img src={studioUrl(m.image.path)} alt="Shared support image" width={m.image.width} height={m.image.height} loading="lazy"/></button>}{m.text&&<p>{m.text}</p>}</div><small>{m.senderRole===role?'You':m.senderRole==='admin'?'DTH support':'Customer'} · {time(m.createdAt)}{m.senderRole===role?m.seq<=otherRead?' · Seen':' · Sent':''}</small></article>)}
      {pending&&!delivered&&<article className="dth-chat-message" data-own="true"><div className="dth-chat-bubble" data-pending="true">{pending.file&&<span>Image attachment</span>}{pending.text&&<p>{pending.text}</p>}</div><small>{pending.state==='failed'?'Not sent':'Sending…'}</small>{pending.state==='failed'&&<div className="dth-chat-retry"><button onClick={()=>send(true)} disabled={sending}>Retry message</button><button onClick={()=>{draftController.update(conversationId,{pending:null,error:''});setError('');}}>Edit draft</button></div>}</article>}
    </div>
    {unseen&&<button className="dth-chat-new" onClick={()=>{follow.current=true;box.current.scrollTop=box.current.scrollHeight;setUnseen(false);markRead();}}>New messages{!plainActions&&' ↓'}</button>}
    <div className="dth-chat-typing" data-typing={typing} role="status">{typing?<><span>•••</span> {role==='admin'?'Customer':'Support'} is typing…</>:null}</div>
    {error&&<p className="dth-chat-error" role="alert">{error} {loading===false&&!messages.length&&<button onClick={reload}>Try again</button>}</p>}
    <form className="dth-chat-composer" onSubmit={e=>{e.preventDefault();void send();}}>
      {/* Admin Pro 18.0B: templates only edit the draft; send/auth/retry stay unchanged. */}
      {typeof composerTools==='function' && composerTools({draft:text,disabled:sending||!!pending,onInsert:value=>{if(!sending&&!pending&&typeof value==='string'&&value.length<=3000)type(value);}})}
      {preview&&<div className="dth-chat-attachment"><img src={preview} alt="Selected image preview"/><span>Image ready to send</span><button type="button" aria-label="Remove selected image" disabled={sending||!!pending} onClick={()=>{setFile(null);input.current.value='';}}>×</button></div>}
      <label className="dth-chat-sr" htmlFor={`message-${conversationId}`}>Message</label><textarea id={`message-${conversationId}`} placeholder="Write a message…" value={text} maxLength={3000} disabled={sending||!!pending} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/>
      <div className="dth-chat-actions"><input ref={input} className="dth-chat-file" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Attach image" onChange={e=>pick(e.target.files?.[0])} disabled={sending||!!pending}/><button type="button" className="dth-chat-attach" onClick={()=>input.current.click()} disabled={sending||!!pending}>{plainActions?'Attach image':'＋ Image'}</button><small>JPEG · PNG · WebP · 5 MiB</small><button className="dth-chat-send" type="submit" disabled={sending||!!pending||(!text.trim()&&!file)}>{sending?'Sending…':'Send'}{!plainActions&&' ↗'}</button></div>
    </form>
    {large&&<ImageViewer src={large} onClose={()=>setLarge('')}/>}
  </section>;
}
