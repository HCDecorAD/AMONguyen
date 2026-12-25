/* Quản lý SP — authenticated Shop Manager view. No checkout or public data export. */
(function(){
  "use strict";
  const VIEW="product_management", PAGE_SIZE=500;
  const num=(v)=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?null:Number(v);
  const cnt=v=>num(v)??0;
  const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/gi,"d").toLowerCase().trim();
  const moneyVN=n=>new Intl.NumberFormat("vi-VN").format(n)+" đ";
  const unique=a=>[...new Set(a.filter(x=>x!==null&&x!==undefined&&String(x)!==""))];
  const natural=(a,b)=>String(a).localeCompare(String(b),"vi",{numeric:true,sensitivity:"base"});
  function group(items,key){const m=new Map();for(const x of items||[]){const k=String(x[key]??"");if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m}
  function range(values){const a=values.map(num).filter(v=>v!==null);return a.length?{min:Math.min(...a),max:Math.max(...a)}:null}
  function priceOf(p,v){return num(v?.sale_price)??num(v?.price)??num(p.sale_price)??num(p.price)}
  function rangeText(r){return !r?"Chưa nhập":r.min===r.max?moneyVN(r.min):moneyVN(r.min)+" – "+moneyVN(r.max)}
  function model(products,variants,levels,images,brands,categories){
    const vmap=group(variants,"product_id"),lmap=group(levels,"variant_id"),imap=group(images,"product_id");
    const bm=new Map((brands||[]).map(x=>[String(x.id),x.name])),cm=new Map((categories||[]).map(x=>[String(x.id),x.name]));
    return (products||[]).map(p=>{
      const id=String(p.id),vs=(vmap.get(id)||[]).map(v=>{
        const lv=lmap.get(String(v.id))||[];
        return {...v,on_hand:lv.reduce((n,x)=>n+cnt(x.on_hand),0),reserved:lv.reduce((n,x)=>n+cnt(x.reserved),0),
          available:lv.reduce((n,x)=>n+cnt(x.available??(cnt(x.on_hand)-cnt(x.reserved))),0),selling:priceOf(p,v)};
      }),active=vs.filter(v=>v.status!=="archived"),known=active.filter(v=>num(v.cost)!==null),cost=range(known.map(v=>v.cost));
      const price=range(active.length?active.map(v=>v.selling):[priceOf(p,null)]);
      const imgs=(imap.get(id)||[]).filter(x=>x.url).sort((a,b)=>cnt(a.sort_order)-cnt(b.sort_order));
      if(!imgs.length&&p.image)imgs.push({url:p.image,alt:p.name||""});
      const brand=bm.get(String(p.brand_id))||p.brand||"Khác",category=cm.get(String(p.category_id))||p.category||"Chưa phân loại";
      const row={...p,id,variants:vs,images:imgs,brand,category,cost,price,costKnown:known.length,costTotal:active.length,
        sizes:unique(vs.map(v=>v.size)).sort(natural),colors:unique(vs.map(v=>v.color)).sort(natural),
        onHand:vs.reduce((n,v)=>n+v.on_hand,0),reserved:vs.reduce((n,v)=>n+v.reserved,0),
        available:active.reduce((n,v)=>n+v.available,0)};
      row.search=norm([p.name,p.slug,p.id,brand,category,...vs.flatMap(x=>[x.sku,x.size,x.color])].join(" "));
      return row;
    });
  }
  const CRC_TABLE=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
  function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=CRC_TABLE[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
  function zipStored(files){
    // JPEG/WebP/PNG are already compressed. Standard uncompressed ZIP avoids a third-party dependency.
    const enc=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0;
    const now=new Date(),date=((Math.max(1980,now.getFullYear())-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
    if(files.length>65535)throw Error("Quá nhiều ảnh trong một file ZIP.");
    for(const file of files){
      const name=enc.encode(file.name),data=file.data instanceof Uint8Array?file.data:new Uint8Array(file.data);
      const size=data.length,crc=crc32(data);
      if(offset+size+name.length+30>0xffffffff)throw Error("File ZIP vượt giới hạn 4GB.");
      const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(8,0,true);v.setUint16(10,time,true);v.setUint16(12,date,true);v.setUint32(14,crc,true);v.setUint32(18,size,true);v.setUint32(22,size,true);v.setUint16(26,name.length,true);h.set(name,30);
      const c=new Uint8Array(46+name.length),d=new DataView(c.buffer);
      d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(10,0,true);d.setUint16(12,time,true);d.setUint16(14,date,true);d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);c.set(name,46);
      parts.push(h,data);central.push(c);centralSize+=c.length;offset+=h.length+size;
    }
    if(offset+centralSize>0xffffffff)throw Error("File ZIP vượt giới hạn 4GB.");
    const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
    return new Blob([...parts,...central,end],{type:"application/zip"});
  }
  function safeName(s){return String(s||"SP").replace(/[\\/:*?"<>|\x00-\x1f]/g,"-").replace(/^[.\s]+|[.\s]+$/g,"").slice(0,80)||"SP"}
  function imageExt(type,url){const t=String(type||"").toLowerCase(),m=t.match(/^image\/(jpeg|jpg|png|webp|gif|avif|bmp)(?:;|$)/);if(m)return m[1]==="jpeg"?"jpg":m[1];return String(url).match(/\.(jpe?g|png|webp|gif|avif|bmp)(?:[?#]|$)/i)?.[1]?.toLowerCase().replace("jpeg","jpg")||null}
  if(typeof module==="object"&&module.exports){module.exports={model,priceOf,range,rangeText,zipStored,crc32,imageExt,norm};return}
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
  const get=id=>document.getElementById(id);
  let generation=0,state=null,searchTimer=null;
  const downloads=new Set(),updates=new Set();
  function imageURL(raw){if(!raw)return "";try{const s=String(raw).trim(),u=new URL(s,s.startsWith("/api/media/")?API:location.origin+"/");return u.protocol==="https:"?u.href:""}catch{return ""}}
  function imageNode(raw,alt,priority=false){const wrap=el("div","pm-imgwrap"),url=imageURL(raw);if(!url){wrap.append(el("div","pm-noimg","Chưa có ảnh"));return wrap}const img=el("img");img.alt=alt||"";img.loading=priority?"eager":"lazy";img.decoding="async";img.src=url;img.addEventListener("error",()=>{img.remove();wrap.append(el("div","pm-noimg","Ảnh không tải được"))},{once:true});wrap.append(img);return wrap}
  function statusText(p){return p.status==="active"?"Đang hiện":p.status==="draft"?"Nháp":"Đang ẩn"}
  function report(msg,ok=true){const node=get("pmNotice");if(!node)return;node.textContent=msg;node.className=ok?"pm-notice pm-notice-ok":"pm-notice pm-notice-error"}
  function button(cls,label,handler){const n=el("button",cls,label);n.type="button";n.addEventListener("click",handler);return n}
  function textPrice(parent,label,value,cls){const row=el("div","pm-price-line");row.append(el("span","pm-price-label",label),el("strong",cls||"",value));parent.append(row)}
  function card(p){
    const item=el("article","pm-product");item.dataset.productId=p.id;
    const media=button("pm-photo","",()=>gallery(p.id));media.setAttribute("aria-label","Xem ảnh "+(p.name||p.id));media.append(imageNode(p.images[0]?.url,p.name||p.id));
    const badge=el("span","pm-badge "+(p.status==="active"?"pm-live":p.status==="draft"?"pm-draft":"pm-hidden"),statusText(p));media.append(badge);
    media.append(el("span","pm-photo-count",p.images.length+" ảnh"));
    const body=el("div","pm-card-body"),h=el("h3","pm-name",p.name||p.id);h.title=p.name||p.id;
    const info=el("div","pm-meta",p.brand+(p.sizes.length?" · Size "+p.sizes.join(", "):""));info.title=info.textContent;
    body.append(h,info);
    const prices=el("div","pm-prices");textPrice(prices,"Giá vốn",rangeText(p.cost),"pm-cost");textPrice(prices,"Giá bán",rangeText(p.price),"pm-selling");
    if(p.costKnown>0&&p.costKnown<p.costTotal)prices.append(el("small","pm-cost-detail","Giá vốn "+p.costKnown+"/"+p.costTotal+" SKU"));
    body.append(prices);
    const stock=el("div","pm-stock");for(const [k,v] of [["Tồn",p.onHand],["Giữ",p.reserved],["Có sẵn",p.available]]){const n=el("div");n.append(el("span",null,k),el("b",null,String(v)));stock.append(n)}body.append(stock);
    const actions=el("div","pm-card-actions");
    const open=button("pm-btn pm-ghost","Chi tiết",()=>details(p.id));actions.append(open);
    const getImages=button("pm-btn pm-download",downloads.has(p.id)?"Đang tải…":"Tải ảnh ("+p.images.length+")",()=>download(p.id,getImages));getImages.disabled=!p.images.length||downloads.has(p.id);getImages.title="Tải tất cả ảnh gốc của sản phẩm thành ZIP";actions.append(getImages);
    body.append(actions);
    if(canW()){
      const toggle=button("pm-toggle "+(p.status==="active"?"pm-toggle-on":""),"",()=>toggleVisibility(p.id,toggle));
      toggle.setAttribute("role","switch");toggle.setAttribute("aria-checked",String(p.status==="active"));toggle.setAttribute("aria-label","Hiển thị "+(p.name||p.id)+" trên website");toggle.disabled=updates.has(p.id);
      toggle.append(el("span","pm-toggle-text",p.status==="active"?"Hiện trên website":"Ẩn trên website"),el("span","pm-toggle-track"));
      body.append(toggle);
    }
    item.append(media,body);return item;
  }
  function filterRows(){
    if(!state)return [];
    const q=norm(get("pmSearch")?.value),status=get("pmStatus")?.value||"",brand=get("pmBrand")?.value||"",size=get("pmSize")?.value||"",category=get("pmCategory")?.value||"",stock=get("pmStock")?.value||"",sort=get("pmSort")?.value||"new";
    let a=state.rows.filter(p=>(!q||q.split(/\s+/).every(x=>p.search.includes(x)))&&(!status||p.status===status)&&(!brand||p.brand===brand)&&(!size||p.sizes.includes(size))&&(!category||p.category===category)&&(!stock||(stock==="in"?p.available>0:p.available<=0)));
    if(sort==="name")a.sort((x,y)=>natural(x.name,y.name));
    if(sort==="low")a.sort((x,y)=>(x.price?.min??Infinity)-(y.price?.min??Infinity));
    if(sort==="high")a.sort((x,y)=>(y.price?.max??-Infinity)-(x.price?.max??-Infinity));
    return a;
  }
  function render(reset=false){
    if(!state||window.CURV!==VIEW||!get("pmGrid"))return;
    if(reset)state.limit=PAGE_SIZE;
    const a=filterRows(),grid=get("pmGrid"),frag=document.createDocumentFragment();
    a.slice(0,state.limit).forEach(p=>frag.append(card(p)));grid.replaceChildren(frag);
    get("pmCount").textContent="Hiển thị "+Math.min(a.length,state.limit)+"/"+a.length+" sản phẩm · Tổng "+state.rows.length;
    get("pmMore").hidden=a.length<=state.limit;
    get("pmMore").textContent="Xem thêm ("+Math.max(0,a.length-state.limit)+")";
    get("pmEmpty").hidden=a.length>0;
    get("pmSummary").textContent=state.rows.length+" sản phẩm · "+state.rows.filter(p=>p.status==="active").length+" đang hiện · "+state.rows.filter(p=>p.status!=="active").length+" đang ẩn/nháp";
  }
  function addOptions(id,items){const select=get(id);for(const v of unique(items).sort(natural)){const op=el("option",null,String(v));op.value=String(v);select.append(op)}}
  async function show(){
    setnav(VIEW,"Quản lý SP");
    const ownerStore=STORE,turn=++generation,host=get("content");state=null;
    host.innerHTML='<div class="pm-loading panel">Đang tải sản phẩm, kho và ảnh…</div>';
    try{
      const [p,v,l,m,b,c]=await Promise.all([api("/api/products?archived=1"),api("/api/variants"),api("/api/inventory"),api("/api/images"),api("/api/v1/brands").catch(()=>({items:[]})),api("/api/v1/categories").catch(()=>({items:[]}))]);
      if(turn!==generation||STORE!==ownerStore||window.CURV!==VIEW||!host.isConnected)return;
      state={rows:model(p.items,v.items,l.items,m.items,b.items,c.items),store:ownerStore,limit:PAGE_SIZE};
      state.byId=new Map(state.rows.map(x=>[x.id,x]));
      IM=Object.fromEntries((v.items||[]).map(x=>[x.id,x.sku]));
      host.innerHTML='<section class="pm-shell" aria-label="Quản lý sản phẩm"><div class="pm-head"><div><h2>Danh mục sản phẩm</h2><p id="pmSummary" class="pm-summary"></p></div><div class="pm-toolbar"><button type="button" id="pmReload" class="pm-btn pm-ghost">↻ Làm mới</button><button type="button" id="pmInventory" class="pm-btn pm-ghost">Bảng tồn kho</button></div></div><div class="pm-filter"><div class="pm-search"><label for="pmSearch">Tìm sản phẩm</label><input id="pmSearch" type="search" placeholder="Mã SP, tên, SKU, size…"></div><div><label for="pmStatus">Hiển thị</label><select id="pmStatus"><option value="">Tất cả</option><option value="active">Đang hiện</option><option value="archived">Đang ẩn</option><option value="draft">Nháp</option></select></div><div><label for="pmSize">Size</label><select id="pmSize"><option value="">Tất cả</option></select></div><div><label for="pmBrand">Thương hiệu</label><select id="pmBrand"><option value="">Tất cả</option></select></div><div><label for="pmCategory">Danh mục</label><select id="pmCategory"><option value="">Tất cả</option></select></div><div><label for="pmStock">Tồn kho</label><select id="pmStock"><option value="">Tất cả</option><option value="in">Còn hàng</option><option value="out">Hết hàng</option></select></div><div><label for="pmSort">Sắp xếp</label><select id="pmSort"><option value="new">Mới nhất</option><option value="name">Tên / mã</option><option value="low">Giá bán tăng</option><option value="high">Giá bán giảm</option></select></div><button type="button" id="pmClear" class="pm-btn pm-ghost">Xóa lọc</button></div><p id="pmNotice" class="pm-notice" aria-live="polite"></p><div class="pm-results"><span id="pmCount" aria-live="polite"></span><span>Giá vốn chỉ có trong quản trị</span></div><div id="pmGrid" class="pm-grid"></div><div id="pmEmpty" class="pm-empty" hidden>Không có sản phẩm phù hợp.</div><div class="pm-morewrap"><button id="pmMore" type="button" class="pm-btn pm-ghost" hidden>Xem thêm</button></div></section>';
      addOptions("pmSize",state.rows.flatMap(x=>x.sizes));addOptions("pmBrand",state.rows.map(x=>x.brand));addOptions("pmCategory",state.rows.map(x=>x.category));
      for(const id of ["pmStatus","pmSize","pmBrand","pmCategory","pmStock","pmSort"])get(id).addEventListener("change",()=>render(true));
      get("pmSearch").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>render(true),100)});
      get("pmClear").onclick=()=>{for(const id of ["pmSearch","pmStatus","pmSize","pmBrand","pmCategory","pmStock"])get(id).value="";get("pmSort").value="new";render(true)};
      get("pmReload").onclick=show;get("pmInventory").onclick=()=>view("inventory");get("pmMore").onclick=()=>{state.limit+=PAGE_SIZE;render(false)};render();
    }catch(e){if(turn===generation&&window.CURV===VIEW&&host.isConnected){host.replaceChildren(el("div","panel warn","Không tải được sản phẩm: "+e.message));host.append(button("pm-btn pm-ghost","Thử lại",show))}}
  }
  async function toggleVisibility(id,btn){
    const current=state,p=current?.byId.get(id);if(!p||!canW()||STORE!==current.store||updates.has(id))return;
    const next=p.status==="active"?"archived":"active";
    if(next==="active"&&p.status==="draft"&&!confirm("Đăng sản phẩm nháp này lên website?"))return;
    updates.add(id);btn.disabled=true;const label=btn.querySelector(".pm-toggle-text");if(label)label.textContent="Đang lưu…";
    try{const r=await api("/api/products/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({status:next})});if(r.ok!==true)throw Error("Máy chủ chưa xác nhận.");p.status=next;if(state===current&&window.CURV===VIEW)report((next==="active"?"Đã hiện ":"Đã ẩn ")+(p.name||id)+" trên website.")}
    catch(e){if(state===current&&window.CURV===VIEW)report("Chưa cập nhật: "+e.message,false)}
    finally{updates.delete(id);if(state===current&&window.CURV===VIEW)render()}
  }
  function gallery(id){
    const p=state?.byId.get(id);if(!p)return;
    openBox('<div id="pmGallery" class="pm-gallery"></div>');const box=get("pmGallery");box.append(el("h3",null,p.name||id));let index=0;
    const viewport=el("div","pm-gallery-main"),counter=el("p","pm-meta"),thumbs=el("div","pm-gallery-thumbs"),controls=el("div","pm-gallery-controls");
    const paint=()=>{viewport.replaceChildren(imageNode(p.images[index]?.url,p.name,true));counter.textContent=p.images.length?"Ảnh "+(index+1)+"/"+p.images.length:"Chưa có ảnh";for(const [i,b] of [...thumbs.children].entries())b.classList.toggle("pm-thumb-on",i===index)};
    for(const [i,x] of p.images.entries()){const b=button("pm-thumb","",()=>{index=i;paint()});b.setAttribute("aria-label","Xem ảnh "+(i+1));b.append(imageNode(x.url,p.name));thumbs.append(b)}
    controls.append(button("pm-btn pm-ghost","‹ Trước",()=>{if(p.images.length){index=(index+p.images.length-1)%p.images.length;paint()}}),button("pm-btn pm-ghost","Sau ›",()=>{if(p.images.length){index=(index+1)%p.images.length;paint()}}));
    const dl=button("pm-btn pm-download","Tải tất cả ảnh ("+p.images.length+")",()=>download(id,dl));dl.disabled=!p.images.length;controls.append(dl,button("pm-btn pm-ghost","Đóng",closeBox));box.append(viewport,counter,thumbs,controls);paint();
  }
  function details(id){
    const p=state?.byId.get(id);if(!p)return;
    openBox('<div id="pmDetail" class="pm-detail"></div>');const d=get("pmDetail");d.append(el("h3",null,p.name||id),el("p","pm-meta",statusText(p)+" · "+p.brand+" · "+p.category));
    const controls=el("div","pm-gallery-controls");controls.append(button("pm-btn pm-ghost","Xem "+p.images.length+" ảnh",()=>gallery(id)),button("pm-btn pm-ghost","Đóng",closeBox));d.append(controls);
    if(!p.variants.length){d.append(el("p","muted","Sản phẩm chưa có SKU."));return}
    const list=el("div","pm-variants");
    for(const v of p.variants){const r=el("div","pm-variant");const info=el("div");info.append(el("b",null,v.sku||v.id),el("div","pm-meta",[v.size&&("Size "+v.size),v.color,v.status==="archived"?"SKU ẩn":""].filter(Boolean).join(" · ")));const vals=el("div","pm-variant-values");textPrice(vals,"Giá vốn",num(v.cost)===null?"Chưa nhập":moneyVN(num(v.cost)),"pm-cost");textPrice(vals,"Giá bán",v.selling===null?"Chưa nhập":moneyVN(v.selling),"pm-selling");vals.append(el("small","pm-meta","Tồn "+v.on_hand+" · Giữ "+v.reserved+" · Có sẵn "+v.available));r.append(info,vals);if(canW())r.append(button("pm-btn pm-ghost","Điều chỉnh",()=>stockForm(v.id)));list.append(r)}d.append(list);
  }
  async function download(id,btn){
    const current=state,p=current?.byId.get(id);if(!p||!p.images.length||downloads.has(id))return;
    downloads.add(id);const old=btn.textContent;btn.disabled=true;const files=[],fail=[];
    try{
      let completed=0;
      // At most 4 simultaneous image fetches; no credentials sent to image hosts.
      for(let i=0;i<p.images.length;i+=4){
        const results=await Promise.all(p.images.slice(i,i+4).map(async(x,k)=>{
          const n=i+k+1,url=imageURL(x.url);
          try{
            if(!url)throw Error("Đường dẫn không hợp lệ");
            const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);
            try{
              const r=await fetch(url,{credentials:"omit",signal:ctl.signal});if(!r.ok)throw Error("HTTP "+r.status);
              const type=r.headers.get("content-type")||"",ext=imageExt(type,url);if(!ext||(!type.startsWith("image/")&&!type.startsWith("application/octet-stream")))throw Error("Không phải ảnh");
              const data=new Uint8Array(await r.arrayBuffer());if(!data.length)throw Error("Ảnh trống");
              return {name:String(n).padStart(2,"0")+"."+ext,data};
            }finally{clearTimeout(timer)}
          }catch(e){fail.push("Ảnh "+n+": "+e.message);return null}
        }));files.push(...results.filter(Boolean));completed+=results.length;btn.textContent="Đang tải "+completed+"/"+p.images.length; 
      }
      if(!files.length)throw Error("Không tải được ảnh nào.");
      if(fail.length)files.push({name:"BAO-CAO.txt",data:new TextEncoder().encode(fail.join("\n")+"\n")});
      const blob=zipStored(files),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=safeName(p.name||p.id)+"-anh.zip";document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},30000);
      if(state===current)report("Đã tải "+(files.length-(fail.length?1:0))+"/"+p.images.length+" ảnh của "+(p.name||id)+(fail.length?". Xem BAO-CAO.txt trong ZIP.":"."),!fail.length);
      if(fail.length)alert("Có "+fail.length+" ảnh không tải được. Xem BAO-CAO.txt trong ZIP.");
    }catch(e){if(state===current)report("Không tải được ảnh: "+e.message,false);alert("Không tải được ảnh: "+e.message)}
    finally{downloads.delete(id);btn.disabled=false;btn.textContent=old;const currentBtn=[...(get("pmGrid")?.querySelectorAll(".pm-product")||[])].find(x=>x.dataset.productId===id)?.querySelector(".pm-download");if(currentBtn){currentBtn.disabled=false;currentBtn.textContent="Tải ảnh ("+p.images.length+")"}}
  }
  window.amoInventoryProductsView=show;
})();
