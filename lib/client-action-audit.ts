type Attempt={outcome:'ui-blocked'|'network-unknown'|'attempted'|'ui-unavailable';operation:string;requestId?:string;route?:string;record?:string;httpStatus?:number;reasonCode?:string;submittedInput?:unknown;validationMessage?:string};
type Receipt=Attempt & {id:string;menu:string;clientAt:string;generation:number};
let generation=0;
const pending=new Map<string,{body:string;fallback:string;generation:number}>();
let sending=false;
export function clearClientAttempts(){generation++;pending.clear();}

// Bound the final JSON, including property names, escaping and multi-byte text.
// Keep the same receipt ID on fallback so server-side deduplication still applies.
function encodeReceipt(event:Receipt){
 const summary={...event,operation:event.operation.slice(0,120),record:event.record?.slice(0,160),
  route:event.route?.slice(0,160),requestId:event.requestId?.slice(0,80),reasonCode:event.reasonCode?.slice(0,80),
  validationMessage:event.validationMessage?.slice(0,400)};
 const fallback=JSON.stringify({...summary,submittedInput:{limited:true,reason:'receipt-size-limit'}});
 let body=fallback;
 try{
  const json=JSON.stringify(summary);
  if(json.length<=32000 && new TextEncoder().encode(json).byteLength<=32000)body=json;
 }catch{ /* Keep attribution and outcome even if the snapshot cannot be serialized. */ }
 return {body,fallback,generation:event.generation};
}

async function flush(){
 if(sending||typeof window==='undefined'||!navigator.onLine)return;
 sending=true;
 try{
  for(const [id,event] of pending){
   if(event.generation!==generation){pending.delete(id);continue;}
   const send=()=>globalThis.fetch('/api/action-audit',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:event.body,keepalive:true});
   try{
    let response=await send();
    if(event.generation!==generation)continue;
    if(response.status===413 && event.body!==event.fallback){
     event.body=event.fallback;
     response=await send();
    }
    if(event.generation!==generation)continue;
    if(response.ok||[401,403,413].includes(response.status))pending.delete(id);
    else break;
   }catch{if(event.generation===generation)break;}
  }
 }finally{sending=false;}
}
let listening=false;
export function recordClientAttempt(attempt:Attempt){
 if(typeof window==='undefined')return;
 if(!listening){window.addEventListener('online',()=>void flush());listening=true;}
 if(pending.size>=100)return;
 const id=crypto.randomUUID();
 const menu=document.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim().slice(0,120)||document.querySelector('main h1')?.textContent?.trim().slice(0,120)||'Website';
 pending.set(id,encodeReceipt({...attempt,id,menu,clientAt:new Date().toISOString(),generation}));
 void flush();
}
