/* AMO production access API for the public GitHub Pages storefront.
 * This is a browser visibility gate, not an origin-level access control. */
const ENGINE = "https://hc-shop-engine.huycuongonline.workers.dev";
const STORE = "store_amo";
const ORIGINS = new Set(["https://amonguyen.com","https://www.amonguyen.com"]);
const encoder = new TextEncoder();
const hex = a => [...new Uint8Array(a)].map(x => x.toString(16).padStart(2,"0")).join("");
const random = n => {const b=new Uint8Array(n); crypto.getRandomValues(b); return hex(b)};
const digest = async s => hex(await crypto.subtle.digest("SHA-256",encoder.encode(s)));
const pwHash = async (p,salt) => {
  const k=await crypto.subtle.importKey("raw",encoder.encode(p),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:encoder.encode(salt),iterations:100000},k,256));
};
const equal = (a,b) => {
  let d=a.length^b.length; for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0); return d===0;
};

const configDefault={enabled:false,hash:"",salt:"",epoch:"initial"};
// sessionHours is retained only for old cached admin clients; new sessions never expire by time.
const safeState=c=>({enabled:c.enabled===true,configured:!!c.hash,sessionHours:12,sessionUnlimited:true});
const goodPassword=p=>typeof p==="string"&&p.length===8;
// Continue accepting an existing longer password until the owner replaces it.
const validUnlockPassword=p=>typeof p==="string"&&p.length>=8&&p.length<=128&&encoder.encode(p).length<=512;
const noCache={"cache-control":"no-store, private","x-content-type-options":"nosniff"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...noCache,"content-type":"application/json; charset=utf-8"}});
const error=(message,status=400)=>json({error:message},status);
async function smallJson(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers.get("content-type")||""))throw Error("Dữ liệu không hợp lệ.");
  if(!req.body)throw Error("Thiếu dữ liệu.");
  const reader=req.body.getReader();const chunks=[];let len=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;len+=value.byteLength;if(len>4096){await reader.cancel();throw Error("Yêu cầu quá lớn.");}chunks.push(value)}}finally{reader.releaseLock()}
  const bytes=new Uint8Array(len);let pos=0;for(const x of chunks){bytes.set(x,pos);pos+=x.length}return JSON.parse(new TextDecoder().decode(bytes));
}
async function call(env,path,data){
  const s=env.ACCESS.get(env.ACCESS.idFromName("amo-live"));
  const r=await s.fetch("https://internal"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
  return r;
}
function cors(r,origin){
  const h=new Headers(r.headers);h.set("Access-Control-Allow-Origin",origin);h.set("Vary","Origin");return new Response(r.body,{status:r.status,headers:h})
}
async function owner(req,env) {
  const auth=req.headers.get("authorization")||"";
  if(!/^Bearer \S+$/.test(auth))return false;
  // Same-account workers.dev public fetch can fail with Cloudflare 1042.
  // Use an internal service binding; still validate the real bearer at Shop Engine.
  const r=await env.SHOP_ENGINE.fetch(new Request(ENGINE+"/api/auth/me",{headers:{authorization:auth,"x-store-id":STORE},redirect:"error"}));
  if(r.status===401||r.status===403)return false;
  if(!r.ok)throw new Error("Shop Engine unavailable");
  const m=await r.json();
  return m.kind==="super"||(m.kind==="member"&&m.store?.id===STORE&&(m.role==="owner"||(m.role==="manager"&&String(m.email||"").toLowerCase()==="user:amo")));
}
export default {async fetch(req,env){
  const origin=req.headers.get("origin")||"", path=new URL(req.url).pathname;
  if(!ORIGINS.has(origin))return error("Nguồn yêu cầu không hợp lệ.",403);
  const allowed={"/_hc_access/check":["POST"],"/_hc_access/unlock":["POST"],"/_hc_access/admin":["GET","PATCH"]};
  if(!Object.hasOwn(allowed,path))return cors(error("Không tìm thấy.",404),origin);
  if(req.method==="OPTIONS"){
    const method=req.headers.get("access-control-request-method")||"";
    if(!allowed[path].includes(method))return cors(error("Phương thức không hỗ trợ.",405),origin);
    return cors(new Response(null,{status:204,headers:{...noCache,"Access-Control-Allow-Methods":allowed[path].join(", "),"Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Max-Age":"600"}}),origin);
  }
  if(!allowed[path].includes(req.method))return cors(error("Phương thức không hỗ trợ.",405),origin);
  try{
    let r;
    if(path==="/_hc_access/admin"){
      if(!await owner(req,env))return cors(error("Chỉ Chủ shop hoặc tài khoản AMO được cấp quyền.",403),origin);
      if(req.method==="GET")r=await call(env,"/state",{});
      else{
        const d=await smallJson(req);
        if(typeof d.enabled!=="boolean")return cors(error("Cấu hình không hợp lệ."),origin);
        if(d.password!==undefined&&!goodPassword(d.password))return cors(error("Mật khẩu phải đúng 8 ký tự."),origin);
        r=await call(env,"/configure",{enabled:d.enabled,password:d.password});
      }
    }else if(path==="/_hc_access/check"){
      const d=await smallJson(req);r=await call(env,"/check",{token:typeof d.token==="string"?d.token:""});
    }else{
      const d=await smallJson(req);
      if(!validUnlockPassword(d.password))return cors(error("Mật khẩu không đúng.",401),origin);
      r=await call(env,"/unlock",{password:d.password,ip:req.headers.get("cf-connecting-ip")||"unknown"});
      if(r.ok){const result=await r.json();r=result.ok?json({ok:true,token:result.session||null}):error(result.limited?"Quá nhiều lần thử. Vui lòng thử lại sau 15 phút.":"Mật khẩu không đúng.",result.limited?429:401)}
    }
    return cors(r,origin);
  }catch(e){return cors(error("Không thể xử lý yêu cầu. Vui lòng thử lại.",503),origin)}
}};
export class AccessState{
  constructor(state){this.storage=state.storage}
  async cfg(){return await this.storage.get("config")||configDefault}
  async alarm(){
    const now=Date.now(), c=await this.cfg();
    for(const [key,val] of await this.storage.list({prefix:"sess:"}))if(val.epoch!==c.epoch||(typeof val.expires==="number"&&val.expires<=now))await this.storage.delete(key);
    for(const [key,val] of await this.storage.list({prefix:"rate:"}))if(val.until<=now)await this.storage.delete(key);
    await this.storage.setAlarm(now+86400000);
  }
  async fetch(req){
    const path=new URL(req.url).pathname;
    const body=await req.json();
    if(path==="/state")return json(safeState(await this.cfg()));
    if(path==="/configure"){
      if(typeof body.enabled!=="boolean"||(body.password!==undefined&&!goodPassword(body.password)))return error("Cấu hình không hợp lệ.");
      const salt=body.password===undefined?null:random(16);
      const hash=salt?await pwHash(body.password,salt):null;
      return this.storage.transaction(async tx=>{
        const old=await tx.get("config")||configDefault;
        if(body.enabled&&!hash&&!old.hash)return error("Cần đặt mật khẩu trước khi bật khóa.");
        const changed=body.enabled!==old.enabled||hash!==null;
        const c={enabled:body.enabled,salt:salt||old.salt,hash:hash||old.hash,epoch:changed?random(16):old.epoch};
        await tx.put("config",c);return json(safeState(c));
      })
    }
    if(path==="/check"){
      const c=await this.cfg();
      if(!c.enabled)return json({allowed:true});
      if(!/^[a-f0-9]{64}$/.test(body.token||""))return json({allowed:false});
      const sess=await this.storage.get("sess:"+await digest(body.token));
      // Legacy sessions retain the TTL issued before this update; new sessions have no clock expiry.
      return json({allowed:!!sess&&sess.epoch===c.epoch&&(sess.expires==null||sess.expires>Date.now())});
    }
    if(path==="/unlock"){
      const c=await this.cfg();if(!c.enabled)return json({ok:true});
      const ip=await digest(String(body.ip||"unknown"));
      const key="rate:"+ip, now=Date.now();
      const limited=await this.storage.transaction(async tx=>{
        const prior=await tx.get(key);const a=prior&&prior.until>now?prior:{n:0,until:now+900000};
        if(a.n>=5)return true;a.n++;await tx.put(key,a);return false;
      });
      if(!await this.storage.getAlarm())await this.storage.setAlarm(Date.now()+86400000);
      if(limited)return json({ok:false,limited:true});
      if(!validUnlockPassword(body.password)||!equal(await pwHash(body.password,c.salt),c.hash))return json({ok:false});
      const token=random(32);
      await this.storage.put("sess:"+await digest(token),{epoch:c.epoch});
      await this.storage.delete(key);
      if(!await this.storage.getAlarm())await this.storage.setAlarm(Date.now()+86400000);
      return json({ok:true,session:token});
    }
    return error("Not found",404);
  }
}
