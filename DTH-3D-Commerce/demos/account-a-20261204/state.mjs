import {VEHICLES,ORDERS,BUILDS,MESSAGES} from './fixtures.mjs';

export const STORAGE_KEY='dth-account-a-demo-v1';
export const SCHEMA_VERSION=1;
const ids=new Set(VEHICLES.map(vehicle=>vehicle.id));
const profileFields=['displayName','email','phone'];
const copy=value=>structuredClone(value);
const cleanProfile=value=>Object.fromEntries(profileFields.map(field=>[field,String(value?.[field]??'').trim()]));

export function initialState(scenario='normal') {
  const empty=scenario==='empty';
  const profile={displayName:'Demo Rider',email:'rider@dth.example',phone:''};
  return {
    vehicles:VEHICLES,previewId:'yamaha-nvx-v3',shoppingId:'yamaha-nvx-v2',
    garage:{vehicleIds:empty?[]:['yamaha-nvx-v2','yamaha-nvx-v3'],defaultVehicleId:empty?'':'yamaha-nvx-v3',revision:0},
    profile,profileDraft:{...profile},profileErrors:{},profileStatus:'idle',pendingProfile:null,
    orders:empty?[]:ORDERS,builds:empty?[]:copy(BUILDS),
    chat:{messages:empty?[]:copy(MESSAGES),draft:'',status:'idle',error:'',pendingClientId:null,unread:empty?0:1},
    notice:'',
  };
}

export function validateProfile(draft={}) {
  const value=cleanProfile(draft),errors={};
  if (!value.displayName) errors.displayName='Enter your name.';
  else if(value.displayName.length>60) errors.displayName='Use 60 characters or fewer.';
  if (!value.email || value.email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) errors.email='Enter a valid email address.';
  if(value.phone && !/^\+?[\d ()-]{8,20}$/.test(value.phone)) errors.phone='Enter a valid phone number or leave it empty.';
  return errors;
}

export function reducer(state,action) {
  switch(action.type) {
    case 'preview':return ids.has(action.id)?{...state,previewId:action.id,notice:''}:state;
    case 'garage': {
      const {id}=action;
      if(action.action==='clear-default')return {...state,garage:{...state.garage,defaultVehicleId:'',revision:state.garage.revision+1},notice:'Default cleared in this demo.'};
      if(!ids.has(id))return state;
      if(action.action==='use')return {...state,shoppingId:id,notice:'Shopping vehicle updated in this demo.'};
      const garage=state.garage,has=garage.vehicleIds.includes(id);
      if(action.action==='save')return has?state:{...state,garage:{...garage,vehicleIds:[...garage.vehicleIds,id],revision:garage.revision+1},notice:'Vehicle saved in this demo.'};
      if(action.action==='remove')return !has?state:{...state,garage:{vehicleIds:garage.vehicleIds.filter(item=>item!==id),defaultVehicleId:garage.defaultVehicleId===id?'':garage.defaultVehicleId,revision:garage.revision+1},notice:'Vehicle removed from this demo garage.'};
      if(action.action==='default')return !has?{...state,notice:'Save this vehicle before making it your default.'}:garage.defaultVehicleId===id?state:{...state,garage:{...garage,defaultVehicleId:id,revision:garage.revision+1},notice:'Default vehicle updated in this demo.'};
      return state;
    }
    case 'profile-change':return profileFields.includes(action.field)?{...state,notice:'',profileDraft:{...state.profileDraft,[action.field]:String(action.value)},profileErrors:{...state.profileErrors,[action.field]:undefined},profileStatus:state.profileStatus==='saving'?'saving':'idle'}:state;
    case 'profile-save-start': {
      if(state.profileStatus==='saving')return state;
      const errors=validateProfile(state.profileDraft);
      if(Object.keys(errors).length)return {...state,notice:'',profileErrors:errors,profileStatus:'error'};
      return {...state,notice:'',profileStatus:'saving',profileErrors:{},pendingProfile:cleanProfile(state.profileDraft)};
    }
    case 'profile-saved': {
      if(state.profileStatus!=='saving'||!state.pendingProfile)return state;
      const profile=state.pendingProfile;
      const unchanged=JSON.stringify(cleanProfile(state.profileDraft))===JSON.stringify(profile);
      return {...state,profile,profileDraft:unchanged?{...profile}:state.profileDraft,profileStatus:'saved',pendingProfile:null,notice:'Profile saved only in this demo.'};
    }
    case 'profile-error':return state.profileStatus==='saving'?{...state,notice:'',profileStatus:'error',pendingProfile:null,profileErrors:{form:action.message||'Simulated save failure. Your draft is still here.'}}:state;
    case 'profile-cancel':return state.profileStatus==='saving'?state:{...state,profileDraft:{...state.profile},profileStatus:'idle',profileErrors:{},pendingProfile:null};
    case 'chat-draft':return {...state,chat:{...state.chat,draft:String(action.value).slice(0,2000)}};
    case 'chat-start': {
      const chat=state.chat,clientId=action.clientId||action.message?.clientId;
      if(chat.status==='sending'||!clientId)return state;
      const existing=chat.messages.find(message=>message.clientId===clientId);
      if(existing&&existing.status!=='failed')return state;
      const body=existing?.body||String(action.message?.body??chat.draft).trim();
      if(!body||body.length>2000)return state;
      const createdAt=action.createdAt||action.message?.createdAt;
      if(!createdAt||!Number.isFinite(Date.parse(createdAt)))return state;
      const message=existing?{...existing,status:'sending'}:{id:clientId,clientId,seq:Math.max(0,...chat.messages.map(item=>item.seq||0))+1,senderRole:'customer',body,createdAt,status:'sending',demoOnly:true};
      return {...state,notice:'',chat:{...chat,status:'sending',error:'',pendingClientId:clientId,draft:existing?chat.draft:'',messages:existing?chat.messages.map(item=>item.clientId===clientId?message:item):[...chat.messages,message]}};
    }
    case 'chat-finish': {
      const chat=state.chat;
      if(chat.status!=='sending'||action.clientId!==chat.pendingClientId)return state;
      return {...state,chat:{...chat,status:action.failed?'failed':'idle',error:action.failed?'Simulated send failure. Retry this message.':'',pendingClientId:null,messages:chat.messages.map(item=>item.clientId===action.clientId?{...item,status:action.failed?'failed':'sent'}:item)}};
    }
    case 'chat-read':return {...state,chat:{...state.chat,unread:0}};
    case 'notice':return {...state,notice:action.value||''};
    default:return state;
  }
}

// The caller supplies storage. No global localStorage access, API or side effects here.
export function serializeState(state) {
  return JSON.stringify({version:SCHEMA_VERSION,previewId:state.previewId,shoppingId:state.shoppingId,garage:state.garage,profile:state.profile,profileDraft:state.profileDraft,chat:{messages:state.chat.messages.filter(item=>item.status!=='sending'),draft:state.chat.draft}});
}

export function restoreState(raw,scenario='normal') {
  const fallback=initialState(scenario);
  if(!raw||scenario==='empty')return fallback;
  try {
    const value=JSON.parse(raw);
    if(value.version!==SCHEMA_VERSION||!ids.has(value.previewId)||!ids.has(value.shoppingId)||!value.garage||!Array.isArray(value.garage.vehicleIds)||value.garage.vehicleIds.some(id=>!ids.has(id))||new Set(value.garage.vehicleIds).size!==value.garage.vehicleIds.length)return fallback;
    if(value.garage.defaultVehicleId&&!value.garage.vehicleIds.includes(value.garage.defaultVehicleId))return fallback;
    if(Object.keys(validateProfile(value.profile)).length)return fallback;
    if(!profileFields.every(field=>typeof value.profileDraft?.[field]==='string'&&value.profileDraft[field].length<=2000))return fallback;
    if(!Array.isArray(value.chat?.messages)||value.chat.messages.length>1000||typeof value.chat.draft!=='string'||value.chat.draft.length>2000)return fallback;
    const clientIds=new Set();
    for(const item of value.chat.messages) {
      if(!item||typeof item.clientId!=='string'||!item.clientId||clientIds.has(item.clientId)||typeof item.body!=='string'||!item.body.trim()||item.body.length>2000||!['customer','admin'].includes(item.senderRole)||!['sent','failed'].includes(item.status)||!Number.isFinite(Date.parse(item.createdAt)))return fallback;
      clientIds.add(item.clientId);
    }
    return {...fallback,previewId:value.previewId,shoppingId:value.shoppingId,garage:{vehicleIds:[...value.garage.vehicleIds],defaultVehicleId:value.garage.defaultVehicleId||'',revision:Number.isSafeInteger(value.garage.revision)&&value.garage.revision>=0?value.garage.revision:0},profile:cleanProfile(value.profile),profileDraft:{...value.profileDraft},chat:{...fallback.chat,messages:copy(value.chat.messages),draft:value.chat.draft,unread:0}};
  }catch{return fallback;}
}
