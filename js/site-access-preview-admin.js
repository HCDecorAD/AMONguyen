/* Owner-only control panel for the same-origin server access gate. */
(function(){
  const endpoint="https://amo-site-access-preview.huycuongonline.workers.dev/_hc_access/admin";
  const get=id=>document.getElementById(id);
  const setStatus=(el,msg,ok=false)=>{el.textContent=msg;el.style.color=ok?"#6ee7a8":"#ffd479"};
  async function request(method, data){
    const r=await fetch(endpoint,{method,credentials:"omit",headers:{"authorization":"Bearer "+TOKEN,"content-type":"application/json"},cache:"no-store",...(data?{body:JSON.stringify(data)}:{})});
    const d=await r.json().catch(()=>null);
    if(!r.ok||!d||typeof d.enabled!=="boolean"||typeof d.configured!=="boolean")throw Error(d?.error||"Máy chủ khóa truy cập chưa được kết nối.");
    return d;
  }
  const permitted=()=>typeof canSiteAccess==="function"&&canSiteAccess()&&STORE==="store_amo";
  async function siteAccessView(){
    setnav("site_access","Bảo mật truy cập · Thử nghiệm");
    if(!permitted()){content.innerHTML='<div class="panel warn">Chỉ Chủ shop hoặc tài khoản AMO được cấp quyền mới được thay đổi bảo mật website.</div>';return}
    content.innerHTML='<div class="panel" id="saPanel" style="max-width:650px"><h3>Khóa truy cập website · Thử nghiệm</h3><p class="muted">Đang kiểm tra trạng thái máy chủ…</p></div>';
    const panel=get("saPanel");
    let state;
    try{state=await request("GET")}catch(e){if(!panel.isConnected)return;panel.innerHTML='<h3>Khóa truy cập website · Thử nghiệm</h3><p class="warn" id="saErr" role="alert"></p><button type="button" id="saRetry">Thử lại</button>';get("saErr").textContent=e.message;get("saRetry").onclick=siteAccessView;return}
    if(!panel.isConnected||!permitted())return;
    panel.innerHTML='<div class="actions"><h3>Khóa truy cập website · Thử nghiệm</h3><span id="saState" class="pill"></span></div><div class="warn">Chỉ điều khiển khóa trên bản thử nghiệm Cloudflare. Website chính amonguyen.com chưa bị khóa.</div><p class="muted sm">Khi bật, khách phải nhập mật khẩu trước khi vào bản thử nghiệm. Shop Admin vẫn sử dụng tài khoản quản trị riêng.</p><form id="saForm"><label class="rem"><input type="checkbox" id="saEnabled"> Yêu cầu mật khẩu trước khi vào website</label><label for="saPassword">Mật khẩu mới</label><div class="pw"><input id="saPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" placeholder="Từ 12 ký tự"><button type="button" class="eye" id="saShow">Hiện</button></div><label for="saAgain">Nhập lại mật khẩu</label><input id="saAgain" type="password" autocomplete="new-password" maxlength="128" placeholder="Nhập lại mật khẩu mới"><p class="muted sm" id="saHint"></p><button type="submit" class="primary" id="saSave">Lưu cấu hình</button> <button type="button" id="saReload">Làm mới</button><p id="saMsg" role="status" aria-live="polite"></p></form>';
    const enabled=get("saEnabled"),pw=get("saPassword"),again=get("saAgain"),save=get("saSave"),msg=get("saMsg");
    function render(){enabled.checked=state.enabled;get("saState").className="pill "+(state.enabled?"g":"y");get("saState").textContent=state.enabled?"Đang khóa":"Đang mở";get("saHint").textContent=state.configured?"Để trống mật khẩu nếu không muốn đổi. Khi đổi, phiên cũ hết hiệu lực.":"Chưa đặt mật khẩu. Hãy nhập mật khẩu mới trước khi bật khóa."}
    render();
    get("saShow").onclick=function(){pw.type=pw.type==="password"?"text":"password";again.type=pw.type;this.textContent=pw.type==="password"?"Hiện":"Ẩn"};
    get("saReload").onclick=siteAccessView;
    get("saForm").onsubmit=async function(e){
      e.preventDefault();if(!permitted())return setStatus(msg,"Bạn không có quyền.");
      const password=pw.value, repeated=again.value, next=enabled.checked;
      if(password!==repeated)return setStatus(msg,"Hai mật khẩu chưa khớp.");
      if((password&&password.length<12)||(next&&!state.configured&&!password))return setStatus(msg,"Nhập mật khẩu mới ít nhất 12 ký tự.");
      if(next!==state.enabled&&!confirm(next?"Bật khóa? Khách sẽ phải nhập mật khẩu.":"Tắt khóa? Mọi khách sẽ được truy cập."))return;
      save.disabled=true;setStatus(msg,"Đang lưu…");
      try{state=await request("PATCH",{enabled:next,...(password?{password}:{})});pw.value=again.value="";render();setStatus(msg,"Đã lưu và xác nhận trên máy chủ.",true)}
      catch(e){setStatus(msg,e.message)}finally{save.disabled=false}
    }
  }
  window.siteAccessView=siteAccessView;
})();
