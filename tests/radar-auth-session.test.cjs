const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const vm=require('node:vm');
const key='bb-production-v4-session';
const old={access_token:'a0',refresh_token:'r0',expires_at:1};
const fresh={access_token:'a1',refresh_token:'r1',expires_at:Math.floor(Date.now()/1000)+3600};
function rig(){
 const map=new Map([[key,JSON.stringify(old)]]);
 const storage=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
 let chain=Promise.resolve(),refreshes=0,used=[];
 const locks={request:(name,fn)=>{const result=chain.then(fn);chain=result.catch(()=>{});return result}};
 const make=(hasLocks=true)=>{
  const localStorage=storage(map),sessionStorage=storage(new Map([[key,JSON.stringify(old)]]));
  const window={dispatchEvent(){}};const env={window,localStorage,sessionStorage,navigator:hasLocks?{locks}:{},document:{addEventListener(){}},Event:class{},Date,atob,fetch:async(url,o)=>{
   if(url.includes('grant_type=refresh_token')){
    refreshes++;await new Promise(r=>setTimeout(r,5));
    const token=JSON.parse(o.body).refresh_token;
    if(token==='r0'&&refreshes===1)return {ok:true,text:async()=>JSON.stringify(fresh)};
    return {ok:false,status:400,text:async()=>JSON.stringify({code:'refresh_token_already_used',message:'Invalid Refresh Token: Already Used'})};
   }
   used.push(o.headers.Authorization);return {ok:true,text:async()=>JSON.stringify({ok:true})};
  }};
  if(existsSync('docs/radar-auth-session.js'))vm.runInNewContext(readFileSync('docs/radar-auth-session.js','utf8'),env);
  vm.runInNewContext(readFileSync('docs/radar-meeting.js','utf8'),env);
  return {auth:window.RadarAuth,shared:window.BBAuthSession};
 };
 return {make, map, get refreshes(){return refreshes},used};
}
test('concurrent dashboard RPC requests refresh only once',async()=>{
 const r=rig(),a=r.make(false).auth;
 await Promise.all([a.request('radar_cycle_board'),a.request('radar_meeting_list')]);
 assert.equal(r.refreshes,1);assert.deepEqual(r.used,['Bearer a1','Bearer a1']);
});
test('shared tabs refresh once and ignore older per-tab storage',async()=>{
 const r=rig(),a=r.make().auth,b=r.make().auth;
 await Promise.all([a.request('radar_cycle_board'),b.request('radar_meeting_list')]);
 assert.equal(r.refreshes,1);assert.deepEqual(r.used,['Bearer a1','Bearer a1']);
});
test('already refreshed shared session beats stale tab and logout does not resurrect it',async()=>{
 const r=rig(),a=r.make().auth,b=r.make().auth;r.map.set(key,JSON.stringify(fresh));
 await b.request('radar_cycle_board');
 assert.equal(r.refreshes,0);assert.equal(r.used[0],'Bearer a1');
 a.logout();assert.equal(b.hasSession(),false);
 await assert.rejects(b.request('radar_cycle_board'),/로그인/);
});
test('a stale signed-in tab cannot issue a write using a different account session',async()=>{
 const r=rig(),a=r.make().auth;
 const jwt=(sub,session_id)=>'header.'+Buffer.from(JSON.stringify({sub,session_id})).toString('base64url')+'.signature';
 r.map.set(key,JSON.stringify({...fresh,access_token:jwt('admin','one')}));
 await a.request('radar_cycle_board');
 r.map.set(key,JSON.stringify({...fresh,access_token:jwt('other','two'),refresh_token:'other'}));
 await assert.rejects(a.request('radar_cycle_propose',{topic:'not sent'}),/로그인 상태가 변경/);
 assert.equal(r.used.length,1);
});
test('revoked refresh token clears stale session and presents login instead of retrying it',async()=>{
 const r=rig(),a=r.make().auth;
 r.map.set(key,JSON.stringify({...old,refresh_token:'revoked'}));
 await assert.rejects(a.request('radar_cycle_board'),/다시 로그인/);
 assert.equal(r.refreshes,1);assert.equal(a.hasSession(),false);
 await assert.rejects(a.request('radar_cycle_board'),/로그인/);
 assert.equal(r.refreshes,1);
});
test('V4 uses the same coordinator before authenticated requests',()=>{
 const code=readFileSync('docs/production/secure.html','utf8');
 assert.match(code,/<script src="\.\.\/radar-auth-session\.js\?v=[^"]+"><\/script>/);
 assert.match(code,/window\.BBAuthSession\.getValid\(async token=>sessionFrom/);
 assert.match(code,/session=window\.BBAuthSession\.read\(\)/);
});
