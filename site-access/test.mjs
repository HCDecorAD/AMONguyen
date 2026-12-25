import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import app,{AccessState} from "./worker.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
class Store{
  m=new Map(); alarm=null;
  async get(k){return this.m.get(k)}
  async put(k,v){this.m.set(k,v)}
  async delete(k){this.m.delete(k)}
  async transaction(fn){return fn(this)}
  async getAlarm(){return this.alarm}
  async setAlarm(t){this.alarm=t}
  async list({prefix}){return new Map([...this.m].filter(([k])=>k.startsWith(prefix)))}
}
const storage=new Store(), state=new AccessState({storage});
const env={ACCESS:{idFromName:x=>x,get:()=>({fetch:(url,init)=>state.fetch(new Request(url,init))})},ASSETS:{fetch:req=>new Response("ASSET:"+new URL(req.url).pathname)}};
globalThis.fetch=async (url,opt)=>{
  assert.equal(url,"https://hc-shop-engine.huycuongonline.workers.dev/api/auth/me");
  const token=opt.headers.authorization.split(" ")[1];
  const role=["amo-manager","other-manager","wrong-store-amo"].includes(token)?"manager":token;
  const email=["amo-manager","wrong-store-amo"].includes(token)?"user:amo":"user:other";
  return new Response(JSON.stringify({kind:"member",role,email,store:{id:["wrongstore","wrong-store-amo"].includes(token)?"other":"store_amo"}}),{status:200});
};
const origin="https://amonguyen.com";
const req=(path,method="GET",body,headers={})=>app.fetch(new Request(origin+path,{method,headers:{accept:"text/html",origin,"cf-connecting-ip":"test-ip",...headers},...(body!==undefined?{body}:{})}),env);
const admin=(method="GET",data,role="owner")=>req("/_hc_access/admin",method,data===undefined?undefined:JSON.stringify(data),{authorization:"Bearer "+role,"content-type":"application/json"});
const unlock=(password)=>req("/_hc_access/unlock","POST",new URLSearchParams({password,next:"/shop.html?cat=shoe"}));
const password="Strong-Access123!";
assert.equal(await (await req("/")).text(),"ASSET:/index.html");
assert.equal((await req("/_hc_access/admin")).status,403);
assert.equal((await admin("GET",undefined,"staff")).status,403);
assert.equal((await admin("GET",undefined,"amo-manager")).status,200);
assert.equal((await admin("GET",undefined,"other-manager")).status,403);
assert.equal((await admin("GET",undefined,"wrong-store-amo")).status,403);
assert.equal((await admin("PATCH",{enabled:false},"amo-manager")).status,200);
assert.equal((await admin("PATCH",{enabled:false},"other-manager")).status,403);

assert.equal((await admin("GET",undefined,"wrongstore")).status,403);
assert.deepEqual(await (await admin()).json(),{enabled:false,configured:false});
assert.equal((await admin("PATCH",{enabled:true})).status,400);
assert.equal((await admin("PATCH",{enabled:true,password:"weak"})).status,400);
assert.deepEqual(await (await admin("PATCH",{enabled:true,password})).json(),{enabled:true,configured:true});
assert.equal((await req("/shop.html")).status,200);
assert.match(await (await req("/shop.html")).text(),/Mật khẩu truy cập/);
assert.equal((await req("/assets/img.png","GET",undefined,{accept:"image/png"})).status,401);
assert.equal(await (await req("/shop-admin.html")).text(),"ASSET:/shop-admin.html");
assert.equal(await (await req("/js/site-access-admin.js")).text(),"ASSET:/js/site-access-admin.js");
assert.equal((await req("/")).headers.get("referrer-policy"),"same-origin");
assert.equal((await req("/_hc_access/unlock")).status,303);
const privacyPost={origin:"null","sec-fetch-site":"same-origin","sec-fetch-mode":"navigate","sec-fetch-dest":"document"};
const foreignPost={...privacyPost,"sec-fetch-site":"cross-site"};
const unlockWith=(password,headers)=>req("/_hc_access/unlock","POST",new URLSearchParams({password,next:"/shop.html"}),headers);
assert.equal((await unlockWith(password,foreignPost)).status,403);
assert.equal((await unlockWith(password,{...privacyPost,origin:"https://evil.example"})).status,403);
assert.match(await (await unlockWith(password,{origin:"null"})).text(),/Không xác thực được nguồn/);
assert.equal((await unlockWith(password,privacyPost)).status,303);
assert.equal((await req("/_hc_access/admin","PATCH",JSON.stringify({enabled:false}),{...privacyPost,authorization:"Bearer owner","content-type":"application/json"})).status,403);
assert.equal((await unlock("wrong-password1")).status,401);
const authenticated=await unlock(password);
assert.equal(authenticated.status,303);
assert.equal(authenticated.headers.get("location"),"/shop.html?cat=shoe");
const cookie=authenticated.headers.get("set-cookie").split(";")[0];
assert.match(authenticated.headers.get("set-cookie"),/Secure; HttpOnly; SameSite=Lax/);
assert.equal(await (await req("/shop.html","GET",undefined,{cookie})).text(),"ASSET:/shop.html");
assert.equal((await req("/shop.html","GET",undefined,{cookie:"__Host-amo_access="+"0".repeat(64)})).headers.get("content-type"),"text/html; charset=utf-8");
assert.equal((await admin("PATCH",{enabled:true,password:"New-Access435678!"})).status,200);
assert.match(await (await req("/shop.html","GET",undefined,{cookie})).text(),/Mật khẩu truy cập/);
for(let n=0;n<5;n++)assert.equal((await unlock("wrong-password2")).status,401);
assert.equal((await unlock("wrong-password2")).status,429);
assert.equal((await req("/_hc_access/admin","PATCH",JSON.stringify({enabled:false}),{authorization:"Bearer owner",origin:"https://evil.example","content-type":"application/json"})).status,403);
assert.equal((await admin("PATCH",{enabled:false})).status,200);
assert.equal(await (await req("/shop.html")).text(),"ASSET:/shop.html");
assert.equal((await req("/site-access/worker.mjs")).status,404);
assert.equal((await req("/.git/config")).status,404);
console.log("PASS: assertions covering owner access, private state, login, cookie, direct resources, password rotation, rate limiting, CSRF, disable and recovery.");
