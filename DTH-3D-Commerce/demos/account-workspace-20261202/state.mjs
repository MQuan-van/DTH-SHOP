import {applyGarageCommand, garageFields} from '../../shared/garage.mjs';
import {VEHICLES, ORDERS, BUILDS, MESSAGES} from './fixtures.mjs';
export const SCENARIOS = ['normal','empty','loading','error','model-error'];
export function initialState(scenario = 'normal') {
  const empty = scenario === 'empty';
  return {
    vehicles: VEHICLES, previewId:'yamaha-nvx-v3', shoppingId:'yamaha-nvx-v2',
    garage:{vehicleIds: empty ? [] : ['yamaha-nvx-v2','yamaha-nvx-v3'],
      defaultVehicleId:empty ? '' : 'yamaha-nvx-v3',revision:0},
    profile:{displayName:'Rider',phone:'',email:'rider@dth.example',role:'customer'},
    profileDraft:{displayName:'Rider',phone:''},profileEditing:false,profileErrors:{},profileStatus:'idle',
    orders:empty ? [] : structuredClone(ORDERS),orderId:null,paymentOrderId:null,
    builds:empty ? [] : structuredClone(BUILDS),
    chat:{messages:empty ? [] : structuredClone(MESSAGES),draft:'',status:'idle',error:'',
      failedClientId:null,lastReadSeq:0,unread:empty?0:1},
    loadStatus:Object.fromEntries(['orders','payments','messages'].map(s => [s,
      scenario === 'error' ? 'error' : scenario === 'loading' ? 'loading' : 'ready'])),
    notice:'',handoff:null,
  };
}
export function validateProfile(draft) {
  const errors = {};
  if (!draft.displayName.trim()) errors.displayName = 'Enter a display name.';
  else if (draft.displayName.trim().length > 60) errors.displayName = 'Use 60 characters or fewer.';
  if (draft.phone.trim() && !/^\+?[\d ()-]{8,20}$/.test(draft.phone.trim())) errors.phone = 'Enter a valid phone number or leave it empty.';
  return errors;
}
export function reducer(state, action) {
  switch(action.type) {
    case 'preview': return {...state,previewId:action.id,notice:'',handoff:null};
    case 'garage': {
      if (action.action === 'use') return {...state,shoppingId:action.id,notice:`${state.vehicles.find(v=>v.id===action.id)?.label} selected for shopping.`};
      try {
        const garage = applyGarageCommand(garageFields(state.garage),
          {action:action.action,vehicleId:action.id,revision:state.garage.revision},state.vehicles.map(v=>v.id));
        const unchanged = garage.revision === state.garage.revision;
        return {...state,garage,notice:unchanged?'Already in your garage.':action.action==='remove'?'Version removed from this demo garage. Original model preserved.':'Garage updated in this demo.'};
      } catch(error) { return {...state,notice:error.message}; }
    }
    case 'profile-edit':return {...state,profileEditing:true,profileStatus:'idle',profileErrors:{}};
    case 'profile-change':return {...state,profileDraft:{...state.profileDraft,[action.field]:action.value},profileStatus:'idle',profileErrors:{...state.profileErrors,[action.field]:undefined}};
    case 'profile-save-start':return {...state,profileStatus:'saving',profileErrors:{}};
    case 'profile-errors':return {...state,profileErrors:action.errors,profileStatus:'error'};
    case 'profile-saved':return {...state,profile:{...state.profile,...action.draft},profileDraft:{...action.draft},profileEditing:false,profileStatus:'saved',notice:'Demo profile saved locally for this session.'};
    case 'profile-cancel':return {...state,profileDraft:{displayName:state.profile.displayName,phone:state.profile.phone},profileEditing:false,profileErrors:{},profileStatus:'idle'};
    case 'open-order':return {...state,orderId:action.id};
    case 'open-payment':return {...state,paymentOrderId:action.id};
    case 'chat-draft':return {...state,chat:{...state.chat,draft:action.value}};
    case 'chat-start': {
      if (state.chat.status === 'sending') return state;
      const existing = state.chat.messages.find(m=>m.clientId===action.message.clientId);
      return {...state,chat:{...state.chat,status:'sending',error:'',failedClientId:null,draft:action.preserveDraft?state.chat.draft:'',
        messages:existing?state.chat.messages.map(m=>m.clientId===existing.clientId?{...m,status:'sending'}:m):[...state.chat.messages,action.message]}};
    }
    case 'chat-finish':return {...state,chat:{...state.chat,status:action.failed?'failed':'idle',error:action.failed?'Simulated connection failure. Retry this message.':'',
      failedClientId:action.failed?action.clientId:null,
      messages:state.chat.messages.map(m=>m.clientId===action.clientId?{...m,status:action.failed?'failed':'sent'}:m)}};
    case 'chat-read':return {...state,chat:{...state.chat,unread:0,lastReadSeq:Math.max(0,...state.chat.messages.map(m=>m.seq||0))}};
    case 'load':return {...state,loadStatus:{...state.loadStatus,[action.section]:action.status}};
    case 'notice':return {...state,notice:action.value};
    case 'handoff':return {...state,handoff:action.value,notice:''};
    case 'rename-build':return {...state,builds:state.builds.map(b=>b.id===action.id?{...b,name:action.name.trim().slice(0,80)||b.name}:b),notice:'Demo build renamed.'};
    case 'remove-build':return {...state,builds:state.builds.filter(b=>b.id!==action.id),notice:'Demo build removed. No production data changed.'};
    default:return state;
  }
}
