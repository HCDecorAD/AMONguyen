import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import app,{AccessState} from "./worker.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
class Store {
  m=new Map();alarm=null;
  async get(k){return this.m.get(k)} async put(k,v){this.m.set(k,v)} async delete(k){this.m.delete(k)}
  async transaction(fn){return fn(this)} async getAlarm(){return this.alarm} async setAlarm(t){this.alarm=t}
  async list({prefix}){return new Map([...this.m].filter(([k])=>k.startsWith(prefix)))}
}
const storage=new Store(), state=new AccessState({storage});
const env={ACCESS:{idFromName:x=>x,get:()=>({fetch:(url,init)=>state.fetch(new Request(url,init))})},
  SHOP_ENGINE:{fetch:async req=>{
    assert.equal(req.url,"https://hc-shop-engine.huycuongonline.workers.dev/api/auth/me");
    assert.equal(req.headers.get("x-store-id"),"store_amo");
    const tok=req.headers.get("authorization").split(" ")[1];
    if(tok==="invalid")return Response.json({error:"unauthorized"},{status:401});
    if(tok==="outage")return Response.json({error:"unavailable"},{status:503});
    if(tok==="super")return Response.json({kind:"super",role:"super",store:{id:"store_amo"}});
    return Response.json({kind:"member",role:tok==="owner"?"owner":"manager",email:tok==="amo"||tok==="wrongstore"?"user:amo":"user:other",store:{id:tok==="wrongstore"?"other":"store_amo"}});
  }}};
globalThis.fetch=()=>{throw new Error("Public Worker-to-Worker fetch is not allowed")};
const origin="https://amonguyen.com", pw="T3st!Ab9", newPw="NeW#45xZ";
const req=(path,method="POST",data,headers={})=>app.fetch(new Request("https://amo-site-access.huycuongonline.workers.dev/_hc_access/"+path,{method,headers:{origin,"content-type":"application/json","cf-connecting-ip":"test-ip",...headers},...(data!==undefined?{body:JSON.stringify(data)}:{})}),env);
const admin=(method="GET",data,tok="amo")=>req("admin",method,data,{authorization:"Bearer "+tok});
const check=(token="")=>req("check","POST",{token});
const unlock=password=>req("unlock","POST",{password});
assert.deepEqual(await (await check()).json(),{allowed:true});
assert.equal((await req("admin","GET")).status,403);
assert.equal((await admin("GET",undefined,"other")).status,403);
assert.equal((await admin("GET",undefined,"wrongstore")).status,403);
assert.equal((await admin("GET",undefined,"invalid")).status,403);
assert.equal((await admin("GET",undefined,"outage")).status,503);
assert.equal((await admin("GET",undefined,"owner")).status,200);
assert.equal((await admin("GET",undefined,"super")).status,200);
assert.deepEqual(await (await admin()).json(),{enabled:false,configured:false,sessionHours:12,sessionUnlimited:true});
assert.equal((await admin("PATCH",{enabled:true})).status,400);
assert.equal((await admin("PATCH",{enabled:true,password:"short7!"})).status,400);
assert.equal((await admin("PATCH",{enabled:true,password:"Longer123"})).status,400);
assert.deepEqual(await (await admin("PATCH",{enabled:true,password:pw})).json(),{enabled:true,configured:true,sessionHours:12,sessionUnlimited:true});
assert.deepEqual(await (await check()).json(),{allowed:false});
assert.equal((await unlock("Wrong123")).status,401);
const result=await (await unlock(pw)).json();
assert.match(result.token,/^[a-f0-9]{64}$/);
assert.deepEqual(await (await check(result.token)).json(),{allowed:true});
const actualNow=Date.now;
try{
  Date.now=()=>actualNow()+365*86400000;
  await state.alarm();
  assert.deepEqual(await (await check(result.token)).json(),{allowed:true});
}finally{Date.now=actualNow;}
assert.equal((await check("0".repeat(64))).status,200);
assert.deepEqual(await (await check("0".repeat(64))).json(),{allowed:false});
assert.equal((await admin("PATCH",{enabled:true,password:newPw})).status,200);
assert.deepEqual(await (await check(result.token)).json(),{allowed:false});
for(let i=0;i<5;i++)assert.equal((await unlock("BadPass1")).status,401);
assert.equal((await unlock("BadPass1")).status,429);
assert.equal((await req("check","OPTIONS",undefined,{"access-control-request-method":"POST"})).status,204);
assert.equal((await req("check","POST",{}, {origin:"https://evil.invalid"})).status,403);
assert.equal((await req("admin","PATCH",{enabled:false},{origin:"https://evil.invalid",authorization:"Bearer amo"})).status,403);
assert.equal((await admin("PATCH",{enabled:false})).status,200);
assert.deepEqual(await (await check()).json(),{allowed:true});
assert.equal((await admin("PATCH",{enabled:true})).status,200);
assert.deepEqual(await (await check(result.token)).json(),{allowed:false});
assert.equal((await admin("PATCH",{enabled:false})).status,200);
console.log("PASS: permission, configuration, unlock, token, rotation, rate limit, CORS, toggle.");
