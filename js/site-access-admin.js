/* AMO website access settings, authorized owner/AMO manager only. */
(function(){
  const endpoint="https://amo-site-access.huycuongonline.workers.dev/_hc_access/admin";
  const get=id=>document.getElementById(id);
  const setStatus=(el,msg,ok=false)=>{el.textContent=msg;el.style.color=ok?"#6ee7a8":"#ffd479"};
  async function request(method, data){
    const r=await fetch(endpoint,{method,credentials:"omit",headers:{"authorization":"Bearer "+TOKEN,"content-type":"application/json"},cache:"no-store",...(data?{body:JSON.stringify(data)}:{})});
    const d=await r.json().catch(()=>null);
    if(!r.ok||!d||typeof d.enabled!=="boolean"||typeof d.configured!=="boolean"||![1,4,12,24,72].includes(d.sessionHours))throw Error(d?.error||"Máy chủ khóa truy cập chưa được kết nối.");
    return d;
  }
  const permitted=()=>typeof canSiteAccess==="function"&&canSiteAccess()&&STORE==="store_amo";
  async function siteAccessView(mount){
    if(!mount)setnav("site_access","Bảo mật truy cập");
    const host=mount||content;
    if(!permitted()){host.innerHTML='<div class="panel warn">Chỉ Chủ shop hoặc tài khoản AMO được cấp quyền mới được thay đổi bảo mật website.</div>';return}
    host.innerHTML='<div class="panel" id="saPanel" style="max-width:650px"><h3>Mật khẩu truy cập website</h3><p class="muted">Đang kiểm tra trạng thái máy chủ…</p></div>';
    const panel=get("saPanel");
    let state;
    try{state=await request("GET")}catch(e){if(!panel.isConnected)return;panel.innerHTML='<h3>Mật khẩu truy cập website</h3><p class="warn" id="saErr" role="alert"></p><button type="button" id="saRetry">Thử lại</button>';get("saErr").textContent=e.message;get("saRetry").onclick=()=>siteAccessView(mount);return}
    if(!panel.isConnected||!permitted())return;
    panel.innerHTML='<div class="actions"><h3>Mật khẩu truy cập website</h3><span id="saState" class="pill"></span></div><p class="muted sm">Khi bật, khách phải nhập mật khẩu trên amonguyen.com. Shop Admin vẫn sử dụng mật khẩu đăng nhập riêng.</p><p class="muted sm">Lớp khóa hiển thị trên trình duyệt; không chặn truy cập trực tiếp vào mã nguồn hoặc đường dẫn tệp công khai.</p><form id="saForm"><label class="rem"><input type="checkbox" id="saEnabled"> Yêu cầu mật khẩu trước khi vào website</label><label for="saPassword">Mật khẩu mới</label><div class="pw"><input id="saPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" placeholder="Từ 12 ký tự"><button type="button" class="eye" id="saShow">Hiện</button></div><label for="saAgain">Nhập lại mật khẩu</label><input id="saAgain" type="password" autocomplete="new-password" maxlength="128" placeholder="Nhập lại mật khẩu mới"><label for="saHours">Thời hạn truy cập</label><select id="saHours"><option value="1">1 giờ</option><option value="4">4 giờ</option><option value="12">12 giờ</option><option value="24">24 giờ</option><option value="72">3 ngày</option></select><p class="muted sm" id="saHint"></p><button type="submit" class="primary" id="saSave">Lưu cấu hình</button> <button type="button" id="saReload">Làm mới</button><p id="saMsg" role="status" aria-live="polite"></p></form>';
    const enabled=get("saEnabled"),pw=get("saPassword"),again=get("saAgain"),save=get("saSave"),msg=get("saMsg");
    function render(){enabled.checked=state.enabled;get("saHours").value=String(state.sessionHours);get("saState").className="pill "+(state.enabled?"g":"y");get("saState").textContent=state.enabled?"Đang khóa":"Đang mở";get("saHint").textContent=state.configured?"Để trống mật khẩu nếu không muốn đổi. Khi đổi, phiên cũ hết hiệu lực.":"Chưa đặt mật khẩu. Hãy nhập mật khẩu mới trước khi bật khóa."}
    render();
    get("saShow").onclick=function(){pw.type=pw.type==="password"?"text":"password";again.type=pw.type;this.textContent=pw.type==="password"?"Hiện":"Ẩn"};
    get("saReload").onclick=()=>siteAccessView(mount);
    get("saForm").onsubmit=async function(e){
      e.preventDefault();if(!permitted())return setStatus(msg,"Bạn không có quyền.");
      const password=pw.value, repeated=again.value, next=enabled.checked;
      if(password!==repeated)return setStatus(msg,"Hai mật khẩu chưa khớp.");
      if((password&&password.length<12)||(next&&!state.configured&&!password))return setStatus(msg,"Nhập mật khẩu mới ít nhất 12 ký tự.");
      if(next!==state.enabled&&!confirm(next?"Bật khóa? Khách sẽ phải nhập mật khẩu.":"Tắt khóa? Mọi khách sẽ được truy cập."))return;
      save.disabled=true;setStatus(msg,"Đang lưu…");
      try{state=await request("PATCH",{enabled:next,sessionHours:Number(get("saHours").value),...(password?{password}:{})});pw.value=again.value="";render();setStatus(msg,"Đã lưu và xác nhận trên máy chủ.",true)}
      catch(e){setStatus(msg,e.message)}finally{save.disabled=false}
    }
  }
  window.siteAccessView=siteAccessView;
})();
