/* One session source and refresh coordinator for Radar and V4 (same origin). */
(()=>{'use strict';
 const KEY='bb-production-v4-session',LOCK=KEY+':refresh';
 let memory=null,inFlight=null,boundIdentity=null;
 function parse(raw){try{return JSON.parse(raw||'null')}catch(_){return null}}
 function read(){
  // Local storage is shared across tabs/iframes. Never prefer a stale tab copy.
  try{return parse(localStorage.getItem(KEY))}catch(_){}
  try{return parse(sessionStorage.getItem(KEY))}catch(_){return memory}
 }
 function identity(s){
  // Identity is used only to prevent stale-page actions, never for authorization.
  try{
   const payload=JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
   return payload.session_id||payload.sub||null;
  }catch(_){return null}
 }
 function changed(){const e=Error('로그인 상태가 변경되었습니다. 화면을 새로고침하거나 다시 로그인하세요.');e.code='BB_SESSION_CHANGED';return e}
 function bind(s){const id=identity(s);if(id&&boundIdentity&&id!==boundIdentity)throw changed();if(id)boundIdentity=id}
 function write(session){
  memory=session;boundIdentity=session?identity(session):null;
  try{
   if(session)localStorage.setItem(KEY,JSON.stringify(session));else localStorage.removeItem(KEY);
   try{sessionStorage.removeItem(KEY)}catch(_){}
  }catch(_){
   try{if(session)sessionStorage.setItem(KEY,JSON.stringify(session));else sessionStorage.removeItem(KEY)}catch(_){}
  }
 }
 function valid(s){return !!s?.access_token&&Number(s.expires_at)>Date.now()/1000+45}
 function needLogin(){return Error('로그인 세션이 만료되었습니다. 다시 로그인하세요.')}
 function same(a,b){return !!a&&!!b&&a.access_token===b.access_token&&a.refresh_token===b.refresh_token}
 async function renew(refresh){
  const current=read();
  if(!current?.access_token)throw needLogin();
  bind(current);
  if(valid(current))return current;
  if(!current.refresh_token){write(null);throw needLogin()}
  try{
   const next=await refresh(current.refresh_token);
   // Do not revive a logged-out account or overwrite a more recent login.
   if(!same(read(),current))throw changed();
   if(!next?.access_token||!next.refresh_token)throw needLogin();
   write(next);return next;
  }catch(err){
   const latest=read();
   if(!same(latest,current))throw err;
   if(err?.code==='refresh_token_already_used'||err?.code==='refresh_token_not_found'||/invalid refresh token|refresh token.*(?:already used|not found|revoked)/i.test(String(err?.message||err))){
    write(null);throw needLogin();
   }
   throw err;
  }
 }
 async function getValid(refresh){
  const initial=read();
  if(!initial?.access_token)throw needLogin();
  bind(initial);
  if(valid(initial))return initial;
  if(!inFlight){
   const lock=typeof navigator!=='undefined'&&navigator.locks;
   // Origin-wide lock works across the hub, V4 and embedded tabs.
   const task=lock?.request?lock.request(LOCK,()=>renew(refresh)):renew(refresh);
   inFlight=Promise.resolve(task).finally(()=>{inFlight=null});
  }
  return inFlight;
 }
 window.BBAuthSession={read,write,getValid};
})();
