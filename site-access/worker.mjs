/* AMO storefront access gate. Requires Workers Assets + Durable Object. */
const COOKIE = "__Host-amo_access";
const SESSION_SECS = 12 * 60 * 60;
const ENGINE = "https://hc-shop-engine.huycuongonline.workers.dev";
const STORE = "store_amo";
const ADMIN_ASSETS = new Set([
  "/shop-admin.html", "/js/hc-blocks.js", "/js/site-editor.js",
  "/js/site-access-admin.js"
]);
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
const configDefault = {enabled:false,hash:"",salt:"",epoch:"initial"};
const safeState = c => ({enabled:c.enabled===true,configured:!!c.hash});
const goodPassword = p => typeof p==="string"&&p.length>=12&&p.length<=128&&encoder.encode(p).length<=512;
const noCache = {"cache-control":"no-store, private","x-content-type-options":"nosniff"};
const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{...noCache,"content-type":"application/json; charset=utf-8"}});
const error = (message,status=400) => json({error:message},status);
const safeReturn = s => typeof s==="string"&&s.startsWith("/")&&!s.startsWith("//")&&!s.includes("\\")&&!/[\r\n]/.test(s)&&!s.startsWith("/_hc_access")?s:"/";
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function page(next,message="",status=200) {
  const html='<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>AMO NGUYỄN | Truy cập website</title><style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#0d0c0a;color:#efe6cf;font:16px system-ui,sans-serif;padding:20px}.card{width:min(100%,420px);border:1px solid #67532e;padding:32px;border-radius:18px;background:#17140e;box-shadow:0 24px 60px #0008}h1{color:#e4bd63;letter-spacing:.09em;font-size:25px;margin:8px 0;text-align:center}p{color:#c1b69f;text-align:center;line-height:1.5}label{display:block;font-size:13px;margin:24px 0 7px}input,button{width:100%;font:inherit;padding:13px;border-radius:8px}input{background:#0d0c0a;color:#fff;border:1px solid #80672f}button{margin-top:16px;background:#d5a83f;border:0;color:#17140e;font-weight:700;cursor:pointer}.msg{color:#ffcd8f}a{color:#9f9074;font-size:12px;text-decoration:none}.foot{text-align:center;margin-top:22px}</style></head><body><main class="card"><h1>AMO NGUYỄN</h1><p>Vui lòng nhập mật khẩu để truy cập website.</p>'+(message?'<p class="msg" role="alert">'+esc(message)+'</p>':'')+'<form method="post" action="/_hc_access/unlock"><input type="hidden" name="next" value="'+esc(safeReturn(next))+'"><label for="pw">Mật khẩu truy cập</label><input id="pw" name="password" type="password" autocomplete="current-password" maxlength="128" required autofocus><button type="submit">TRUY CẬP WEBSITE</button></form><div class="foot"><a href="/shop-admin.html">Quản trị cửa hàng</a></div></main></body></html>';
  return new Response(html,{status,headers:{...noCache,"content-type":"text/html; charset=utf-8","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","referrer-policy":"same-origin"}});
}
function tokenFrom(req) {const m=(req.headers.get("cookie")||"").match(/(?:^|;\s*)__Host-amo_access=([a-f0-9]{64})(?:;|$)/);return m?m[1]:"";}
function setCookie(token) {return COOKIE+"="+token+"; Path=/; Max-Age="+SESSION_SECS+"; Secure; HttpOnly; SameSite=Lax";}
async function owner(req, fetcher=fetch) {
  const auth=req.headers.get("authorization")||"";
  if(!/^Bearer \S+$/.test(auth))return false;
  try{
    const r=await fetcher(ENGINE+"/api/auth/me",{headers:{authorization:auth,"x-store-id":STORE},redirect:"error"});
    if(!r.ok)return false;
    const m=await r.json();
    return m.kind==="super"||(m.kind==="member"&&m.store?.id===STORE&&(m.role==="owner"||(m.role==="manager"&&String(m.email||"").toLowerCase()==="user:amo")));
  }catch{return false}
}
function sameOrigin(req) {return req.headers.get("origin")===new URL(req.url).origin}
// Privacy settings can suppress Origin on browser form navigation. Accept only
// explicit same-origin document navigations; keep admin mutations strict.
function visitorFormOrigin(req) {
  if(sameOrigin(req))return true;
  const origin=req.headers.get("origin");
  return (origin===null||origin==="null")&&req.headers.get("sec-fetch-site")==="same-origin"&&
    req.headers.get("sec-fetch-mode")==="navigate"&&req.headers.get("sec-fetch-dest")==="document";
}
async function smallJson(req) {const raw=await req.text(); if(raw.length>4096)throw Error("Yêu cầu quá lớn."); return JSON.parse(raw)}
function privatePath(p) {return p.startsWith("/site-access/")||p.startsWith("/.git")||p.startsWith("/.github")||p==="/site-access"||p==="/README.md"}
function stub(env) {return env.ACCESS.get(env.ACCESS.idFromName("amo"));}
async function call(s,path,data) {const r=await s.fetch("https://internal"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});if(!r.ok){const d=await r.json();throw Error(d.error||"Lỗi quyền truy cập.");}return r.json()}
export default {
  async fetch(req,env) {
    const u=new URL(req.url),p=u.pathname;
    // Private configuration and source files are never website assets.
    if(privatePath(p))return new Response("Not found",{status:404,headers:noCache});
    const s=stub(env);
    if(p==="/_hc_access/admin"){
      if(!["GET","PATCH"].includes(req.method))return error("Phương thức không hỗ trợ.",405);
      if(!await owner(req))return error("Chỉ Chủ shop hoặc tài khoản AMO được cấp quyền.",403);
      if(req.method==="GET")return json(await call(s,"/state",{}));
      if(!sameOrigin(req))return error("Nguồn yêu cầu không hợp lệ.",403);
      try{const data=await smallJson(req); if(typeof data.enabled!=="boolean")return error("Thiếu trạng thái."); if(data.password!==undefined&&!goodPassword(data.password))return error("Mật khẩu phải từ 12–128 ký tự.");
        return json(await call(s,"/configure",{enabled:data.enabled,password:data.password}));
      }catch(e){return error(e.message)}
    }
    if(p==="/_hc_access/unlock"){
      if(req.method==="GET")return new Response(null,{status:303,headers:{...noCache,location:"/"}});
      if(req.method!=="POST")return new Response("Method not allowed",{status:405,headers:noCache});
      if(!visitorFormOrigin(req))return page("/","Không xác thực được nguồn truy cập. Vui lòng nhập lại mật khẩu tại trang này.",403);
      try{
        const raw=await req.text();if(raw.length>4096)return page("/","Yêu cầu không hợp lệ.",400);
        const input=new URLSearchParams(raw),next=safeReturn(input.get("next")),password=input.get("password");
        const result=await call(s,"/unlock",{password,ip:req.headers.get("cf-connecting-ip")||"unknown"});
        if(!result.ok)return page(next,result.limited?"Quá nhiều lần thử. Vui lòng thử lại sau 15 phút.":"Mật khẩu không đúng.",result.limited?429:401);
        const headers={...noCache,location:next}; if(result.session)headers["set-cookie"]=setCookie(result.session);
        return new Response(null,{status:303,headers});
      }catch{return page("/","Không thể xác thực lúc này. Vui lòng thử lại.",503)}
    }
    if(p.startsWith("/_hc_access/"))return new Response("Not found",{status:404,headers:noCache});
    // Admin stays available for recovery; its own authenticated API remains protected.
    if(ADMIN_ASSETS.has(p))return env.ASSETS.fetch(req);
    let status;
    try{status=await call(s,"/check",{token:tokenFrom(req)})}catch{return page(p+u.search,"Tạm thời không kiểm tra được quyền truy cập.",503)}
    if(!status.allowed){if(req.method==="GET"&&((req.headers.get("sec-fetch-dest")||"")==="document"||(req.headers.get("accept")||"").includes("text/html")))return page(p+u.search);return new Response("Cần đăng nhập",{status:401,headers:noCache})}
    let assetReq=req;
    if(p.endsWith("/")){const a=new URL(req.url);a.pathname=p+"index.html";assetReq=new Request(a,req)}
    const rsp=await env.ASSETS.fetch(assetReq);
    const h=new Headers(rsp.headers);h.set("cache-control","no-store, private");h.set("vary","Cookie");return new Response(rsp.body,{status:rsp.status,statusText:rsp.statusText,headers:h});
  }
};
export class AccessState{
  constructor(state){this.storage=state.storage}
  async cfg(){return await this.storage.get("config")||configDefault}
  async alarm(){
    const now=Date.now();
    for(const [key,val] of await this.storage.list({prefix:"sess:"}))if(val.expires<=now)await this.storage.delete(key);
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
        const c={...old,enabled:body.enabled,salt:salt||old.salt,hash:hash||old.hash,epoch:changed?random(16):old.epoch};
        await tx.put("config",c);return json(safeState(c));
      })
    }
    if(path==="/check"){
      const c=await this.cfg();
      if(!c.enabled)return json({allowed:true});
      if(!/^[a-f0-9]{64}$/.test(body.token||""))return json({allowed:false});
      const sess=await this.storage.get("sess:"+await digest(body.token));
      return json({allowed:!!sess&&sess.epoch===c.epoch&&sess.expires>Date.now()});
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
      if(!goodPassword(body.password)||!equal(await pwHash(body.password,c.salt),c.hash))return json({ok:false});
      const token=random(32);
      await this.storage.put("sess:"+await digest(token),{epoch:c.epoch,expires:now+SESSION_SECS*1000});
      await this.storage.delete(key);
      if(!await this.storage.getAlarm())await this.storage.setAlarm(Date.now()+86400000);
      return json({ok:true,session:token});
    }
    return error("Not found",404);
  }
}
