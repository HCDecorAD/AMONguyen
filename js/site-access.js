/* AMO storefront browser-only gate. Password verification is server-side. */
(() => {
  "use strict";
  if (!["amonguyen.com", "www.amonguyen.com"].includes(location.hostname)) return;
  if (window.__amoAccessStarted) return;
  window.__amoAccessStarted = true;
  const endpoint = "https://amo-site-access.huycuongonline.workers.dev/_hc_access/";
  const root = document.documentElement;
  const key = "amo_visitor_session_v1";
  const gateClass = "amo-access-gated";
  let token = "", busy = false, active = false, panel;
  try { token = localStorage.getItem(key) || ""; } catch {}
  const setToken = v => {
    token = typeof v === "string" && /^[a-f0-9]{64}$/.test(v) ? v : "";
    try { token ? localStorage.setItem(key, token) : localStorage.removeItem(key); } catch {}
  };
  root.classList.add(gateClass);
  const style = document.createElement("style");
  style.textContent = `
html.amo-access-gated,html.amo-access-gated body{overflow:hidden!important}
html.amo-access-gated body>:not(#amo-access-screen){visibility:hidden!important;pointer-events:none!important}
#amo-access-screen{position:fixed!important;inset:0!important;z-index:2147483647!important;display:grid!important;place-items:center!important;overflow:auto!important;padding:20px!important;box-sizing:border-box!important;background:#0d0c0a!important;color:#efe6cf!important;font:16px/1.5 system-ui,sans-serif!important;visibility:visible!important;pointer-events:auto!important}
#amo-access-screen[hidden],#amo-access-screen [hidden]{display:none!important}
#amo-access-screen *{box-sizing:border-box!important}
#amo-access-screen .amo-gate-card{width:min(100%,420px);padding:28px;border:1px solid #66522b;border-radius:16px;background:#17140e;box-shadow:0 24px 55px #0008;text-align:left}
#amo-access-screen h1{margin:0 0 10px!important;text-align:center!important;font:700 25px/1.4 system-ui,sans-serif!important;letter-spacing:.08em!important;color:#e4bd63!important}
#amo-access-screen p{margin:12px 0!important;color:#c1b69f!important;font:inherit!important;text-align:center}
#amo-access-screen label{display:block!important;margin:22px 0 7px!important;font:inherit!important;color:#efe6cf!important}
#amo-access-screen input,#amo-access-screen button{display:block!important;width:100%!important;font:inherit!important;padding:12px!important;border-radius:8px!important;min-height:46px!important}
#amo-access-screen input{background:#0d0c0a!important;color:#fff!important;border:1px solid #80672f!important}
#amo-access-screen button{margin-top:14px!important;background:#d5a83f!important;color:#17140e!important;border:0!important;font-weight:700!important;cursor:pointer!important}
#amo-access-screen button[disabled]{opacity:.6!important;cursor:wait!important}
#amo-access-screen a{color:#b8a78a!important;font-size:13px!important;text-decoration:underline!important}
#amo-access-screen .amo-gate-msg{color:#ffca83!important;min-height:1.5em!important}
`;
  (document.head || root).append(style);
  async function api(path, data) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 10000);
    try {
      const r = await fetch(endpoint + path, {method:"POST",mode:"cors",credentials:"omit",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify(data),signal:ctl.signal});
      let d; try { d = await r.json(); } catch { throw new Error("Không kết nối được máy chủ."); }
      if (!r.ok) throw new Error(d.error || "Không thể xác thực.");
      return d;
    } finally { clearTimeout(timer); }
  }
  function render() {
    if (panel) return;
    panel = document.createElement("section");
    panel.id = "amo-access-screen";
    panel.setAttribute("role","dialog");
    panel.setAttribute("aria-modal","true");
    panel.setAttribute("aria-label","Mật khẩu truy cập AMO Nguyễn");
    panel.innerHTML = '<div class="amo-gate-card"><h1>AMO NGUYỄN</h1><p id="amo-gate-intro">Đang kiểm tra quyền truy cập…</p><form id="amo-gate-form" hidden><label for="amo-gate-pw">Mật khẩu truy cập</label><input id="amo-gate-pw" name="password" type="password" autocomplete="current-password" maxlength="128" required><button id="amo-gate-submit" type="submit">TRUY CẬP WEBSITE</button></form><p id="amo-gate-message" class="amo-gate-msg" role="status" aria-live="polite"></p><button type="button" id="amo-gate-retry" hidden>Thử lại</button><p><a href="/shop-admin.html">Quản trị cửa hàng</a></p></div>';
    document.body.append(panel);
    const form = panel.querySelector("form"), pw = panel.querySelector("input"), submit = panel.querySelector("#amo-gate-submit");
    panel.querySelector("#amo-gate-retry").onclick = check;
    form.onsubmit = async e => {
      e.preventDefault();
      if (busy) return;
      busy = true; submit.disabled = true;
      msg("Đang xác thực…");
      try {
        const r = await api("unlock",{password:pw.value});
        if (r.ok !== true) throw Error("Mật khẩu không đúng.");
        setToken(r.token);
        pw.value = "";
        const verified = await api("check",{token});
        if (verified.allowed !== true) throw Error("Phiên chưa được xác thực. Vui lòng thử lại.");
        open();
      } catch (e) { msg(e.message || "Không thể xác thực."); pw.select(); }
      finally { busy = false; submit.disabled = false; }
    };
  }
  const msg = s => panel.querySelector("#amo-gate-message").textContent = s;
  function open() { active = false; panel.hidden = true; root.classList.remove(gateClass); }
  function lock(error) {
    const wasActive = active;
    active = true; root.classList.add(gateClass); panel.hidden = false;
    const form = panel.querySelector("form"), retry = panel.querySelector("#amo-gate-retry");
    panel.querySelector("#amo-gate-intro").textContent = error ? "Không thể kiểm tra quyền truy cập." : "Vui lòng nhập mật khẩu để truy cập website.";
    form.hidden = !!error; retry.hidden = !error;
    // Specific hidden styling to override the page’s global styles.
    form.style.display = error ? "none" : "";
    retry.style.setProperty("display",error?"block":"none","important");
    msg(error || "");
    if (!error && !wasActive) panel.querySelector("input").focus();
  }
  async function check() {
    if (busy) return;
    busy = true;
    try {
      const r = await api("check",{token});
      if (r.allowed === true) open();
      else if (r.allowed === false) { if(token)setToken(""); if(!active || panel.querySelector("form").hidden)lock(""); }
      else lock("Máy chủ trả về dữ liệu không hợp lệ.");
    } catch { lock("Vui lòng kiểm tra kết nối rồi thử lại."); }
    finally { busy = false; }
  }
  function start() {
    render(); panel.querySelector("#amo-gate-retry").style.setProperty("display","none","important");
    check();
    setInterval(() => { if (!document.hidden && !busy) check(); }, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !busy) check(); });
    window.addEventListener("storage", e => { if(e.key===key){token=e.newValue||"";active=false;check();} });
    window.addEventListener("pageshow", e=>{if(e.persisted){root.classList.add(gateClass);panel.hidden=false;active=false;check();}});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once:true}); else start();
})();
