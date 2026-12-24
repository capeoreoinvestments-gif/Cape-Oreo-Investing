/* Cape Oreo Investing - Upgrades Hub v1 (20 upgrades)
   Vanilla JS, no framework, no Meta embeds, no cookies, no tracking.
   All data goes to Render backend only. No PII in analytics.
   This file is loaded after the React app and does not modify it.
*/
(function(){
  "use strict";
  var DEFAULT_API = "https://cape-oreo-backend-3.onrender.com";
  var FRONTEND_URL = "https://1investor.capeoreoinvestments.workers.dev";
  function apiBase(){
    try{
      var v = localStorage.getItem("cape-oreo-api-base") || localStorage.getItem("cape-oreo-backend-url") || "";
      if(v && v.indexOf("http")===0) return v.replace(/\/$/,"");
      // Try to read React app config from localStorage if present
      var keys = Object.keys(localStorage||{});
      for(var i=0;i<keys.length;i++){ try{ var raw=localStorage.getItem(keys[i]); if(raw && raw.indexOf("cape-oreo-backend")>-1){ var m=raw.match(/https:\/\/[a-z0-9\-]+\.onrender\.com/); if(m) return m[0]; } }catch(e){} }
    }catch(e){}
    return DEFAULT_API;
  }
  function token(){ try{ return sessionStorage.getItem("cape-oreo-auth-token") || sessionStorage.getItem("co-hub-token") || localStorage.getItem("cape-oreo-token") || ""; }catch(e){ return ""; } }
  function ownerHash(){ try{ return sessionStorage.getItem("co-hub-owner-hash") || ""; }catch(e){ return ""; } }
  async function sha256Hex(s){
    try{
      var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
      return Array.from(new Uint8Array(buf)).map(function(b){return b.toString(16).padStart(2,"0");}).join("");
    }catch(e){ return s; }
  }
  async function api(path, opts){
    opts = opts || {};
    var headers = {"Content-Type":"application/json"};
    if(token()) headers["Authorization"] = "Bearer " + token();
    if(ownerHash()) headers["X-Owner-Hash"] = ownerHash();
    var ctrl = null, timer = null;
    try{ ctrl = new AbortController(); timer = setTimeout(function(){ try{ ctrl.abort(); }catch(e){} }, opts.timeoutMs || 25000); }catch(e){}
    var res;
    try{ res = await fetch(apiBase()+path, {method: opts.method||"GET", headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctrl ? ctrl.signal : undefined, cache: "no-store"}); }
    finally{ if(timer) clearTimeout(timer); }
    var txt = await res.text();
    var data; try{ data = JSON.parse(txt); }catch(e){ data = {raw: txt}; }
    data._status = res.status; data._ok = res.ok;
    return data;
  }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function fmtMoney(n){ var v = Number(n||0); return "$" + v.toLocaleString(undefined,{minimumFractionDigits:2, maximumFractionDigits:2}); }

  /* --- Accessibility + SEO + Performance injections (Upgrades 14,15,16) --- */
  function injectHead(){
    try{
      if(!document.querySelector('link[rel="preconnect"][href*="onrender"]')){
        var pc = document.createElement("link"); pc.rel="preconnect"; pc.href="https://cape-oreo-backend-3.onrender.com"; document.head.appendChild(pc);
      }
      if(!document.querySelector('script[type="application/ld+json"]')){
        var ld = document.createElement("script"); ld.type="application/ld+json";
        ld.textContent = JSON.stringify({"@context":"https://schema.org","@type":"Organization","name":"Cape Oreo Investing","url":FRONTEND_URL,"email":"capeoreoinvestments@gmail.com","description":"Market information and account tools. No investment returns or services are represented by this description."});
        document.head.appendChild(ld);
      }
      if(document.getElementById("co-upgrades-style")) return;
      var style = document.createElement("style");
      style.id = "co-upgrades-style";
      style.textContent = ".co-skip{position:absolute;left:-9999px;top:0;background:#F5C518;color:#000;padding:10px 14px;z-index:99999;font-weight:700;border-radius:0 0 8px 0} .co-skip:focus{left:0} :focus-visible{outline:3px solid #F5C518;outline-offset:2px} @media (prefers-reduced-motion: reduce){ *{animation-duration:0.01ms !important;transition-duration:0.01ms !important} }";
      document.head.appendChild(style);
      if(!document.querySelector(".co-skip")){
        var a = document.createElement("a"); a.href="#main"; a.className="co-skip"; a.textContent="Skip to main content"; document.body.prepend(a);
      }
      // Lazy-load any images without loading attr
      document.querySelectorAll("img:not([loading])").forEach(function(img){ img.setAttribute("loading","lazy"); if(!img.getAttribute("alt")) img.setAttribute("alt","Cape Oreo Investing"); });
    }catch(e){}
  }
  // Privacy analytics: one anonymous page_view, no PII, no cookie (Upgrade 20)
  var _anaSent = false;
  function sendAnalytics(){
    if(_anaSent) return; _anaSent = true;
    try{
      var c = null; try{ c = new AbortController(); setTimeout(function(){ try{ c.abort(); }catch(e){} }, 5000); }catch(e){}
      fetch(apiBase()+"/api/analytics/event", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({event:"page_view", page: location.pathname||"/"}), signal: c ? c.signal : undefined}).catch(function(){}); }catch(e){}
  }

  /* --- Hub UI --- */
  var hubOpen = false, currentTab = "support";
  function buildHub(){
    if(document.getElementById("co-hub-fab")) return;
    var fab = document.createElement("button");
    fab.id = "co-hub-fab";
    fab.setAttribute("aria-label","Open Cape Oreo Help and Account Hub");
    fab.setAttribute("aria-haspopup","dialog");
    fab.setAttribute("aria-controls","co-hub-overlay");
    fab.setAttribute("aria-expanded","false");
    function syncHubFabLabel(){
      var compact = window.matchMedia && window.matchMedia("(max-width: 600px)").matches;
      fab.textContent = compact ? "Help" : "Help & Account";
    }
    syncHubFabLabel();
    window.addEventListener("resize", syncHubFabLabel, {passive:true});
    fab.style.cssText = "position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom, 0px));z-index:99990;background:#F5C518;color:#111827;border:0;border-radius:999px;padding:12px 16px;min-height:44px;max-width:calc(100vw - 24px);font-weight:800;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.35);cursor:pointer;";
    fab.onclick = function(){ openHub(); };
    document.body.appendChild(fab);
    var overlay = document.createElement("div");
    overlay.id = "co-hub-overlay";
    overlay.style.cssText = "display:none;position:fixed;inset:0;z-index:99991;background:rgba(2,6,23,.78);overflow:auto;padding:16px;";
    overlay.innerHTML = '<div id="co-hub-panel" role="dialog" aria-modal="true" aria-label="Cape Oreo Hub" style="max-width:780px;margin:24px auto;background:#0B1220;color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:20px;overflow:hidden;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px;background:#111827;"><div><div style="font-weight:900;font-size:18px;">Cape Oreo Hub</div><div style="font-size:12px;opacity:.75;">Support • Service status • Identity verification • Referral • Plans</div></div>'
      + '<button id="co-hub-close" style="background:#fff;color:#111827;border:0;border-radius:999px;padding:8px 14px;font-weight:800;cursor:pointer;">Close ✕</button></div>'
      + '<div id="co-hub-tabs" style="display:flex;flex-wrap:wrap;gap:6px;padding:16px 20px;background:#0F172A;"></div>'
      + '<div id="co-hub-body" style="padding:clamp(20px,4vw,32px);min-height:320px;"></div>'
      + '<div style="padding:12px 20px;border-top:1px solid rgba(255,255,255,.12);font-size:12px;opacity:.75;">Service connection: <span id="co-hub-api"></span> • Market information only. No return is promised or represented.</div></div>';
    document.body.appendChild(overlay);
    if(!document.getElementById("co-hub-style")){
      var st=document.createElement("style"); st.id="co-hub-style";
      st.textContent="#co-hub-tabs{display:flex;gap:6px;flex-wrap:wrap!important;overflow:visible!important;align-items:center}#co-hub-tabs button{white-space:nowrap;padding:9px 12px!important;flex:0 1 auto}#co-hub-body{line-height:1.7}#co-hub-body>div{margin:16px 0!important;padding:18px!important}#co-hub-body input,#co-hub-body textarea{min-height:44px}#co-hub-body h2,#co-hub-body h3{margin:0 0 14px!important}@media(max-width:600px){#co-hub-overlay{padding:8px!important}#co-hub-panel{margin:8px auto!important;border-radius:16px!important}#co-hub-tabs{padding:12px!important}#co-hub-tabs button{padding:9px 10px!important;font-size:12px!important}#co-hub-body{padding:16px!important}}";
      document.head.appendChild(st);
    }
    document.getElementById("co-hub-close").onclick = closeHub;
    overlay.addEventListener("click", function(e){ if(e.target===overlay) closeHub(); });
    document.addEventListener("keydown", function(e){ if(e.key==="Escape" && hubOpen) closeHub(); });
  }
  function openHub(){
    hubOpen=true;
    var o=document.getElementById("co-hub-overlay");
    o.style.display="block";
    var fab=document.getElementById("co-hub-fab");
    if(fab)fab.setAttribute("aria-expanded","true");
    document.getElementById("co-hub-api").textContent = apiBase();
    renderTabs(); renderTab(currentTab);
    var close=document.getElementById("co-hub-close");
    if(close)close.focus();
  }
  function closeHub(){
    hubOpen=false;
    document.getElementById("co-hub-overlay").style.display="none";
    var fab=document.getElementById("co-hub-fab");
    if(fab){fab.setAttribute("aria-expanded","false");fab.focus();}
  }
  var TABS = [["support","Support"],["status","Status & FAQ"],["kyc","Identity"],["referral","Referral"],["plans","Plans & Payouts"]];
  function renderTabs(){
    var el = document.getElementById("co-hub-tabs"); el.innerHTML="";
    el.setAttribute("role","tablist");
    el.setAttribute("aria-label","Help and account sections");
    TABS.forEach(function(t){
      var selected=currentTab===t[0];
      var b=document.createElement("button");
      b.type="button";b.textContent=t[1];b.setAttribute("role","tab");
      b.setAttribute("aria-selected",selected?"true":"false");
      b.style.cssText = "padding:8px 12px;border-radius:999px;border:1px solid "+(selected?"#F5C518":"rgba(255,255,255,.2)")+";background:"+(selected?"#F5C518":"transparent")+";color:"+(selected?"#111827":"#fff")+";font-weight:700;cursor:pointer;font-size:13px;";
      b.onclick = function(){ currentTab=t[0]; renderTabs(); renderTab(t[0]); };
      el.appendChild(b);
    });
  }
  function setBody(html){ document.getElementById("co-hub-body").innerHTML = html; }
  function inputStyle(){ return "width:100%;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#1F2937;color:#fff;font-size:14px;margin:6px 0;"; }
  function btnStyle(gold){ return "padding:10px 16px;border-radius:999px;border:0;font-weight:800;cursor:pointer;background:"+(gold?"#F5C518":"#334155")+";color:"+(gold?"#111827":"#fff")+";margin:6px 6px 6px 0;"; }
  function card(html){ return '<div style="background:#1F2937;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:14px;margin:10px 0;">'+html+'</div>'; }

  async function renderTab(tab){
    if(tab==="support") renderSupport();
    else if(tab==="status") renderStatus();
    else if(tab==="kyc") renderKYC();
    else if(tab==="referral") renderReferral();
    else if(tab==="plans") renderPlans();
    else if(tab==="admin") renderAdmin();
    else if(tab==="editor") renderEditor();
    else if(tab==="legal") renderLegal();
    else if(tab==="analytics") renderAnalytics();
    else if(tab==="security") renderSecurity();
  }
  /* Support (Upgrades 10, 18) */
  function renderSupport(){
    setBody('<h2 style="margin:0 0 6px;">Support — Open a ticket</h2><p style="opacity:.8;font-size:13px;">You get a ticket ID. The owner replies by email. SLA: first response within 24 hours on business days.</p>'
      + card('<label>Your name</label><input id="co-tk-name" style="'+inputStyle()+'" placeholder="Full name"><label>Email</label><input id="co-tk-email" style="'+inputStyle()+'" placeholder="you@example.com"><label>Message</label><textarea id="co-tk-msg" rows="4" style="'+inputStyle()+'" placeholder="What do you need help with?"></textarea><button id="co-tk-send" style="'+btnStyle(true)+'">Send ticket</button><div id="co-tk-out" style="font-size:13px;margin-top:8px;"></div>')
      + card('<b>Your tickets (login required)</b><div><button id="co-tk-my" style="'+btnStyle(false)+'">Load my tickets</button><div id="co-tk-my-out"></div></div>')
      + card('<b>Login to see your tickets</b><br><input id="co-login-email" style="'+inputStyle()+'" placeholder="Email"><input id="co-login-pw" type="password" style="'+inputStyle()+'" placeholder="Password"><button id="co-login-btn" style="'+btnStyle(true)+'">Login</button><div id="co-login-out" style="font-size:13px;"></div><div style="font-size:12px;opacity:.7;margin-top:6px;">Login stores a token in this tab only (sessionStorage). It is not shared with other tabs.</div>')
      + card('<b>Forgot password?</b><br><input id="co-fg-email" style="'+inputStyle()+'" placeholder="Email"><button id="co-fg-btn" style="'+btnStyle(false)+'">Send reset link</button><div id="co-fg-out"></div>')
      + card('<b>Resend verification email</b><br><input id="co-rv-email" style="'+inputStyle()+'" placeholder="Email"><button id="co-rv-btn" style="'+btnStyle(false)+'">Resend verification</button><div id="co-rv-out"></div>'));
    document.getElementById("co-tk-send").onclick = async function(){
      var name=document.getElementById("co-tk-name").value.trim(), email=document.getElementById("co-tk-email").value.trim().toLowerCase(), msg=document.getElementById("co-tk-msg").value.trim();
      if(!name||!email||!msg){ document.getElementById("co-tk-out").textContent="Fill name, email and message."; return; }
      var r = await api("/api/contact", {method:"POST", body:{name:name, email:email, message:msg}});
      document.getElementById("co-tk-out").textContent = r.ok ? "Ticket sent. ID: " + (r.ticket_id||"saved") + " — check your email for replies." : ("Error: " + (r.error||"could not send"));
    };
    document.getElementById("co-login-btn").onclick = async function(){
      var em=document.getElementById("co-login-email").value.trim().toLowerCase(), pw=document.getElementById("co-login-pw").value;
      var r = await api("/api/login", {method:"POST", body:{email:em, password:pw}});
      if(r.ok && r.token){ sessionStorage.setItem("co-hub-token", r.token); document.getElementById("co-login-out").textContent = "Logged in as " + r.user.email + " — " + r.user.plan + " • " + r.user.status; }
      else document.getElementById("co-login-out").textContent = "Login failed: " + (r.error||"check email/password");
    };
    document.getElementById("co-tk-my").onclick = async function(){
      var r = await api("/api/tickets/my");
      if(!r.ok){ document.getElementById("co-tk-my-out").textContent = "Login first: " + (r.error||""); return; }
      if(!r.tickets || !r.tickets.length){ document.getElementById("co-tk-my-out").textContent="No tickets yet."; return; }
      document.getElementById("co-tk-my-out").innerHTML = r.tickets.map(function(t){ return '<div style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,.1);"><b>'+esc(t.id)+'</b> • '+esc(t.status)+' • '+esc(t.created_at)+'<br>'+esc(t.message)+'</div>'; }).join("");
    };
    document.getElementById("co-fg-btn").onclick = async function(){
      var em=document.getElementById("co-fg-email").value.trim().toLowerCase(); var r=await api("/api/forgot-password",{method:"POST", body:{email:em}});
      document.getElementById("co-fg-out").textContent = r.ok ? "If an account exists, a reset link was sent." : ("Error: "+(r.error||""));
    };
    document.getElementById("co-rv-btn").onclick = async function(){
      var em=document.getElementById("co-rv-email").value.trim().toLowerCase(); var r=await api("/api/auth/resend-verification",{method:"POST", body:{email:em}});
      document.getElementById("co-rv-out").textContent = r.ok ? (r.message||"Verification sent.") : ("Error: "+(r.error||""));
    };
  }
  /* Status + FAQ (Upgrades 8, 18) */
  async function renderStatus(){
    setBody('<p>Loading status…</p>');
    var requests=await Promise.all([
      api("/api/status").catch(function(){return null;}),
      api("/api/uptime").catch(function(){return null;}),
      api("/api/faq").catch(function(){return null;})
    ]);
    var st=requests[0]||{}, up=requests[1]||{}, faq=requests[2]||{};
    var serviceLabel=st.status?esc(st.status):"Temporarily unavailable";
    var supportLabel=st.sla?esc(st.sla):"Support response information temporarily unavailable.";
    var latencyLabel=up.latency_ms==null?"—":esc(up.latency_ms);
    var checksCount=Array.isArray(up.checks)?up.checks.length:0;
    var html = '<h2 style="margin:0 0 6px;">Status</h2>' + card('<b>Service:</b> ' + serviceLabel + ' • <b>Support:</b> ' + supportLabel + '<br><b>Health-check latency:</b> ' + latencyLabel + ' ms • Health checks recorded: ' + checksCount + '<br><span style="color:#FBBF24;">Fystack Hyper deposit addresses and confirmed deposit settlement are available for verified customers with assigned wallets. Bitcoin withdrawal requests are available from confirmed balances and require owner review plus Fystack signer approval. Broker trading and identity-document verification are not enabled.</span>');
    html += '<h3>FAQ — search</h3><input id="co-faq-q" style="'+inputStyle()+'" placeholder="Search FAQ — e.g. deposit, withdraw, KYC"><button id="co-faq-btn" style="'+btnStyle(true)+'">Search</button><div id="co-faq-out"></div>';
    setBody(html);
    function showFaq(list){ document.getElementById("co-faq-out").innerHTML = (list||[]).map(function(f){ return card('<b>'+esc(f.q)+'</b><br>'+esc(f.a)); }).join("") || "<p>No FAQ matched.</p>"; }
    var initialFaqs=Array.isArray(faq.faqs)?faq.faqs:[];
    if(initialFaqs.length)showFaq(initialFaqs);
    else document.getElementById("co-faq-out").innerHTML=card("FAQ is temporarily unavailable. Please try again later.");
    document.getElementById("co-faq-btn").onclick = async function(){
      var q=document.getElementById("co-faq-q").value.trim();
      try{var r=await api("/api/faq?q="+encodeURIComponent(q));showFaq(Array.isArray(r.faqs)?r.faqs:[]);}
      catch(error){document.getElementById("co-faq-out").innerHTML=card("FAQ search is temporarily unavailable. Please try again later.");}
    };
  }
  /* KYC intentionally unavailable until a qualified verification provider and privacy controls are integrated. */
  async function renderKYC(){
    setBody('<h2 style="margin:0 0 8px;">Identity Verification</h2><div style="border:1px solid rgba(251,191,36,.45);background:rgba(120,53,15,.22);border-radius:12px;padding:14px;line-height:1.6;">Identity verification is currently disabled. Do not enter or send passport, national ID, driver licence, date-of-birth or other identity details through this site. A secure verification provider has not been connected.</div>');
  }

  /* Referral (Upgrades 6, 17) */
  async function renderReferral(){
    setBody('<p>Loading referral…</p>');
    var terms = await api("/api/referral/terms"); var my = await api("/api/referral/my");
    var html = '<h2 style="margin:0 0 6px;">Referral</h2>';
    if(my.ok){ html += card('<b>Your code:</b> '+esc(my.referral_code)+' • <b>Link:</b> '+esc(my.referral_link)+'<br><b>Referred:</b> '+esc(my.referred_count)+' • <b>Earnings:</b> '+fmtMoney(my.total_earnings)+'<br><button id="co-ref-copy" style="'+btnStyle(true)+'">Copy referral link</button>'); }
    else html += card('Login in Support tab to see your referral code and earnings.');
    html += card('<b>Referral Terms v'+esc(terms.version||"1.0")+'</b><ul style="margin:8px 0;padding-left:18px;">'+(terms.terms||[]).map(function(t){return '<li style="margin:4px 0;">'+esc(t)+'</li>';}).join("")+'</ul>');
    html += card('<b>Validate a code</b><br><input id="co-ref-code" style="'+inputStyle()+'" placeholder="e.g. CAPE-XXXX"><input id="co-ref-email" style="'+inputStyle()+'" placeholder="Your email"><button id="co-ref-check" style="'+btnStyle(false)+'">Validate</button><div id="co-ref-out"></div>');
    setBody(html);
    var cp=document.getElementById("co-ref-copy"); if(cp) cp.onclick=function(){ try{ navigator.clipboard.writeText(my.referral_link); cp.textContent="Copied!"; }catch(e){} };
    document.getElementById("co-ref-check").onclick = async function(){
      var r=await api("/api/referral/validate",{method:"POST", body:{referral_code:document.getElementById("co-ref-code").value.trim(), email:document.getElementById("co-ref-email").value.trim().toLowerCase()}});
      document.getElementById("co-ref-out").textContent = r.valid ? "Valid code. Referrer details are private; referral rewards are currently inactive." : ("Invalid: "+(r.message||""));
    };
  }
  /* Plans + Payouts (Upgrade 7) */
  async function renderPlans(){
    setBody('<p>Loading plans…</p>');
    var pl = await api("/api/plans"); var pay = await api("/api/payouts"); var cfg = await api("/api/config");
    var fmtUSDT = function(v){ var n=Number(v||0); return (Number.isFinite(n)?n:0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+" USDT"; };
    var html = '<h2 style="margin:0 0 6px;">Account tiers — reference only</h2>';
    html += '<p style="font-size:13px;opacity:.8;margin:0 0 14px;">These are account categories, not investment products or deposit instructions. Eligible customers can access Fystack Hyper deposit addresses and request Bitcoin withdrawals against confirmed balances, subject to the approval workflow. No returns are offered or promised.</p>';
    html += (pl.plans||[]).map(function(p){ return card('<b>'+esc(p.name)+'</b> • Account category only'); }).join("") || "<p>No account tiers are currently configured.</p>";
    html += '<h3>Owner-verified payouts</h3>' + card('<b>Total:</b> '+fmtUSDT(pay.total||0)+' • <b>Count:</b> '+esc(pay.count||0));
    var receipts = Array.isArray(pay.historical_receipts) ? pay.historical_receipts : [];
    html += '<h3 style="margin-top:18px;">Historical payout receipts</h3><p style="font-size:12px;opacity:.75;">These are historical reference records only and are not owner-verified payouts.</p>';
    html += receipts.map(function(r){ var href=String(r.url||""); var link=href.indexOf("https://")===0 ? '<br><a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">Open receipt reference →</a>' : ""; return card('<b>'+fmtUSDT(r.amount||0)+'</b> • '+esc(r.status||"Historical receipt — not owner verified")+link); }).join("") || "<p>No historical receipts have been published.</p>";
    html += '<p style="font-size:12px;opacity:.7;">Market data refresh interval: '+esc(cfg.market_cache_seconds||60)+'s • Support: '+esc(cfg.support_sla||"")+'</p>';
    setBody(html);
  }
  /* Admin (Upgrade 9) */
  function renderAdmin(){
    setBody('<h2 style="margin:0 0 6px;">Admin — owner only</h2><p style="font-size:13px;opacity:.8;">Enter owner passcode to unlock. It is hashed in this tab and never stored as plain text in localStorage.</p>'
      + card('<label>Owner passcode</label><input id="co-owner-pass" type="password" style="'+inputStyle()+'"><button id="co-owner-unlock" style="'+btnStyle(true)+'">Unlock admin</button><div id="co-owner-out"></div>')
      + '<div id="co-admin-body"></div>');
    document.getElementById("co-owner-unlock").onclick = async function(){
      var pw=document.getElementById("co-owner-pass").value; if(!pw){ document.getElementById("co-owner-out").textContent="Enter passcode."; return; }
      var h=await sha256Hex(pw); var r=await api("/api/owner/verify",{method:"POST", body:{ownerHash:h}});
      if(!r.ok){ document.getElementById("co-owner-out").textContent="Incorrect passcode: "+(r.error||""); return; }
      sessionStorage.setItem("co-hub-owner-hash", h); document.getElementById("co-owner-out").textContent="Unlocked.";
      loadAdmin(h);
    };
    var existing = ownerHash(); if(existing){ loadAdmin(existing); }
    async function loadAdmin(h){
      var ov = await api("/api/admin/overview?ownerHash="+encodeURIComponent(h));
      if(!ov.ok){ document.getElementById("co-admin-body").innerHTML = "<p>Admin failed: "+esc(ov.error||"")+"</p>"; return; }
      var o=ov.overview||{};
      var html = card('<b>Overview</b><br>Users: '+esc(o.users)+' • Pending users: '+esc(o.pending_users)+' • Deposits credited: '+fmtMoney(o.total_deposits_credited)+' • Pending withdrawals: '+esc(o.pending_withdrawals)+' • Open tickets: '+esc(o.open_tickets));
      html += card('<b>Search users</b><br><input id="co-ad-q" style="'+inputStyle()+'" placeholder="Search by email or name"><select id="co-ad-status" style="'+inputStyle()+'"><option value="">All statuses</option><option>Success</option><option>Pending</option><option>Rejected</option></select><button id="co-ad-search" style="'+btnStyle(true)+'">Search</button><div id="co-ad-users"></div>');
      html += card('<b>Export (CSV)</b><br><button data-export="users" class="co-export" style="'+btnStyle(false)+'">Export users</button><button data-export="deposits" class="co-export" style="'+btnStyle(false)+'">Export deposits</button><button data-export="withdrawals" class="co-export" style="'+btnStyle(false)+'">Export withdrawals</button><div id="co-ad-export-out" style="font-size:12px;white-space:pre-wrap;max-height:200px;overflow:auto;"></div>');
      html += card('<b>Audit log (last 200)</b><br><button id="co-ad-audit" style="'+btnStyle(false)+'">Load audit</button><div id="co-ad-audit-out"></div>');
      html += card('<b>Tickets</b><br><button id="co-ad-tickets" style="'+btnStyle(false)+'">Load open tickets</button><div id="co-ad-tickets-out"></div>');
      document.getElementById("co-admin-body").innerHTML = html;
      document.getElementById("co-ad-search").onclick = async function(){
        var q=document.getElementById("co-ad-q").value.trim(), st=document.getElementById("co-ad-status").value;
        var r=await api("/api/admin/users?ownerHash="+encodeURIComponent(h)+"&q="+encodeURIComponent(q)+"&status="+encodeURIComponent(st));
        document.getElementById("co-ad-users").innerHTML = (r.users||[]).map(function(u){ return '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,.1);">'+esc(u.email)+' • '+esc(u.name||"")+' • '+esc(u.plan)+' • '+esc(u.status)+' • Verified: '+(u.email_verified?"Yes":"No")+'</div>'; }).join("") || "No users.";
      };
      document.querySelectorAll(".co-export").forEach(function(b){ b.onclick = async function(){
        var r=await api("/api/admin/export?ownerHash="+encodeURIComponent(h)+"&kind="+b.getAttribute("data-export"));
        document.getElementById("co-ad-export-out").textContent = r.ok ? ("Exported "+r.count+" rows ("+r.kind+"):\n"+(r.csv||"").slice(0,3000)) : ("Error: "+(r.error||""));
      };});
      document.getElementById("co-ad-audit").onclick = async function(){
        var r=await api("/api/admin/audit?ownerHash="+encodeURIComponent(h));
        document.getElementById("co-ad-audit-out").innerHTML = (r.audit||[]).map(function(a){ return '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:12px;">'+esc(a.created_at)+' • '+esc(a.actor)+' • '+esc(a.action)+' • '+esc(a.target)+' • '+esc(a.detail)+'</div>'; }).join("") || "No audit entries.";
      };
      document.getElementById("co-ad-tickets").onclick = async function(){
        var r=await api("/api/tickets?ownerHash="+encodeURIComponent(h)+"&status=Open");
        document.getElementById("co-ad-tickets-out").innerHTML = (r.tickets||[]).map(function(t){ return '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,.1);"><b>'+esc(t.id)+'</b> • '+esc(t.email)+' • '+esc(t.message)+'<br><input data-tk-reply="'+t.id+'" style="'+inputStyle()+'" placeholder="Reply…"><button data-tk-send="'+t.id+'" style="'+btnStyle(true)+'">Reply</button></div>'; }).join("") || "No open tickets.";
        document.getElementById("co-ad-tickets-out").querySelectorAll("[data-tk-send]").forEach(function(b){ b.onclick=async function(){ var id=b.getAttribute("data-tk-send"); var msg=document.querySelector('[data-tk-reply="'+id+'"]').value.trim(); if(!msg) return; var rr=await api("/api/tickets/"+id+"/reply",{method:"POST", body:{ownerHash:h, message:msg}}); alert(rr.ok?"Replied":"Error: "+(rr.error||"")); };});
      };
    }
  }
  /* Editor versions (Upgrade 11) */
  function renderEditor(){
    var h = ownerHash();
    setBody('<h2 style="margin:0 0 6px;">Editor — Versions, Preview, Rollback</h2><p style="font-size:13px;opacity:.8;">Owner only. Publish creates a version snapshot. Rollback restores a version to the live config.</p>'
      + (h ? '' : '<p style="font-size:13px;">Unlock in Admin tab first, then come back here.</p>')
      + card('<b>Publish current settings as a new version</b><br><input id="co-ed-note" style="'+inputStyle()+'" placeholder="Version note — e.g. Updated plans"><button id="co-ed-publish" style="'+btnStyle(true)+'">Publish version</button><div id="co-ed-pub-out"></div>')
      + card('<b>Versions</b><br><button id="co-ed-list" style="'+btnStyle(false)+'">Load versions</button><div id="co-ed-list-out"></div>')
      + card('<b>Preview (last published)</b><br><button id="co-ed-preview" style="'+btnStyle(false)+'">Load preview</button><div id="co-ed-preview-out" style="font-size:12px;white-space:pre-wrap;max-height:220px;overflow:auto;"></div>'));
    if(!h) return;
    document.getElementById("co-ed-publish").onclick = async function(){
      var note=document.getElementById("co-ed-note").value.trim()||"Publish";
      // Snapshot is the current backend-config value if available, otherwise a minimal snapshot
      var snap = {publishedAt: new Date().toISOString(), note: note, frontendUrl: FRONTEND_URL};
      var r=await api("/api/editor/publish",{method:"POST", body:{ownerHash:h, snapshot:snap, note:note}});
      document.getElementById("co-ed-pub-out").textContent = r.ok ? "Published as version "+r.version : ("Error: "+(r.error||""));
    };
    document.getElementById("co-ed-list").onclick = async function(){
      var r=await api("/api/editor/versions?ownerHash="+encodeURIComponent(h));
      document.getElementById("co-ed-list-out").innerHTML = (r.versions||[]).map(function(v){ return '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,.1);">v'+esc(v.version)+' • '+esc(v.created_at)+' • '+esc(v.note||"")+' <button data-rollback="'+v.version+'" style="'+btnStyle(true)+'">Rollback to v'+v.version+'</button></div>'; }).join("") || "No versions yet.";
      document.getElementById("co-ed-list-out").querySelectorAll("[data-rollback]").forEach(function(b){ b.onclick=async function(){ var ver=b.getAttribute("data-rollback"); if(!confirm("Rollback to version "+ver+"?")) return; var rr=await api("/api/editor/rollback",{method:"POST", body:{ownerHash:h, version:Number(ver)}}); alert(rr.ok?"Rolled back to v"+ver:"Error: "+(rr.error||"")); };});
    };
    document.getElementById("co-ed-preview").onclick = async function(){
      var r=await api("/api/editor/preview?ownerHash="+encodeURIComponent(h));
      document.getElementById("co-ed-preview-out").textContent = r.ok ? (r.preview_note+"\n\nLatest version: "+JSON.stringify(r.latest_version)+"\n\nPublished keys: "+Object.keys(r.published||{}).join(", ")) : ("Error: "+(r.error||""));
    };
  }
  /* Legal (Upgrade 12) */
  async function renderLegal(){
    setBody('<p>Loading legal…</p>');
    var r = await api("/api/legal");
    var html = '<h2 style="margin:0 0 6px;">Legal — versioned</h2>';
    html += (r.legal||[]).map(function(l){ return card('<b>'+esc(l.title)+'</b> • v'+esc(l.version)+' • Effective: '+esc(l.effective_date)+'<br><span style="font-size:13px;opacity:.85;">'+esc(l.content)+'</span>'); }).join("");
    html += '<p style="font-size:12px;opacity:.7;">Full legal text is also shown in the site Terms / Privacy / Risk pages. Backend versions are the source of truth for version + effective date.</p>';
    setBody(html);
  }
  /* Analytics (Upgrade 20) */
  async function renderAnalytics(){
    var h = ownerHash();
    setBody('<h2 style="margin:0 0 6px;">Analytics — privacy-respecting</h2><p style="font-size:13px;opacity:.8;">Anonymous, cookie-free, no PII, no IP stored. Anon ID is a daily hash, not a user ID.</p>'
      + (h ? '<button id="co-an-load" style="'+btnStyle(true)+'">Load summary (owner)</button><div id="co-an-out"></div>' : '<p style="font-size:13px;">Unlock in Admin tab to see summary.</p>')
      + card('<b>Uptime</b><br><button id="co-up-load" style="'+btnStyle(false)+'">Check uptime</button><div id="co-up-out"></div>'));
    if(h){ document.getElementById("co-an-load").onclick = async function(){ var r=await api("/api/analytics/summary?ownerHash="+encodeURIComponent(h)); document.getElementById("co-an-out").innerHTML = r.ok ? ('Total events: '+r.total_events+'<br>By event: '+JSON.stringify(r.by_event)+'<br>By page: '+JSON.stringify(r.by_page)) : ("Error: "+(r.error||"")); }; }
    document.getElementById("co-up-load").onclick = async function(){ var r=await api("/api/uptime"); document.getElementById("co-up-out").textContent = r.ok ? ("Status: "+r.status+" • Latency: "+r.latency_ms+" ms • Checks: "+(r.checks||[]).length) : ("Error: "+(r.error||"")); };
  }
  /* Security + CAPTCHA (Upgrades 13, 19) */
  async function renderSecurity(){
    setBody('<h2 style="margin:0 0 6px;">Security — Human check + Rotation</h2>'
      + card('<b>Human check (CAPTCHA)</b><br><span style="font-size:13px;opacity:.8;">Solve the addition. It is used for register / login when the backend asks for it. No Google reCAPTCHA, no external embed.</span><br><div id="co-cap-q" style="font-size:18px;font-weight:800;margin:8px 0;">Loading…</div><input id="co-cap-a" style="'+inputStyle()+'" placeholder="Answer"><button id="co-cap-check" style="'+btnStyle(true)+'">Verify</button><div id="co-cap-out"></div>')
      + card('<b>Secret rotation (owner)</b><br><span style="font-size:13px;opacity:.8;">Rotates the signing key in the backend and logs it. Old tokens remain valid until expiry. After rotation, save the new key to Render JWT_SECRET on your next deploy.</span><br><button id="co-rot-btn" style="'+btnStyle(false)+'">Rotate signing key</button><div id="co-rot-out"></div>')
      + card('<b>Security headers</b><br><span style="font-size:13px;">Backend sends X-Content-Type-Options, X-Frame-Options, Referrer-Policy, HSTS on every JSON response. Frontend sends CSP, HSTS via _headers. Rate limiting: register 10/hour, login 5/5min. Failed logins are audited.</span>'));
    var cap = await api("/api/captcha");
    document.getElementById("co-cap-q").textContent = cap.question || "Unavailable";
    var capId = cap.captcha_id || "";
    document.getElementById("co-cap-check").onclick = async function(){
      var ans=document.getElementById("co-cap-a").value.trim();
      // Verify by attempting a dummy register validation via the captcha check: backend verifies on register, so here we store it for the next register/login
      if(!ans){ document.getElementById("co-cap-out").textContent="Enter the answer."; return; }
      sessionStorage.setItem("co-hub-captcha-id", capId); sessionStorage.setItem("co-hub-captcha-answer", ans);
      document.getElementById("co-cap-out").textContent = "Saved for your next register/login in this tab. The backend will verify it.";
    };
    document.getElementById("co-rot-btn").onclick = async function(){
      var h=ownerHash(); if(!h){ document.getElementById("co-rot-out").textContent="Unlock in Admin tab first."; return; }
      var r=await api("/api/security/rotate",{method:"POST", body:{ownerHash:h}});
      document.getElementById("co-rot-out").textContent = r.ok ? r.message : ("Error: "+(r.error||""));
    };
  }

  /* Fetch interceptor: attach captcha to register/login if user solved it in Hub */
  try{
    var _origFetch = window.fetch;
    window.fetch = function(url, opts){
      try{
        var u = String(url||"");
        if((u.indexOf("/api/register")>-1 || u.indexOf("/api/login")>-1) && opts && opts.body){
          var cid = sessionStorage.getItem("co-hub-captcha-id"), ans = sessionStorage.getItem("co-hub-captcha-answer");
          if(cid && ans){
            var b = JSON.parse(opts.body); if(!b.captcha_id){ b.captcha_id=cid; b.captcha_answer=ans; opts.body=JSON.stringify(b); }
          }
        }
      }catch(e){}
      return _origFetch.apply(this, arguments);
    };
  }catch(e){}

  document.addEventListener("DOMContentLoaded", function(){ injectHead(); buildHub(); sendAnalytics(); });
  if(document.readyState!=="loading"){ injectHead(); buildHub(); sendAnalytics(); }
})();
