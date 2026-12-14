/* Cape Oreo Investing - Owner Portal v1
   OWNER ONLY. Not loaded by index.html. Not linked from main site.
   Access: open /owner.html directly, enter owner passcode.
   Backend enforces ownerHash on every owner endpoint. No external embeds.
   No PII is stored in browser storage; only the session hash is held in sessionStorage.
*/
(function(){
  var API = "https://cape-oreo-backend-3.onrender.com";
  var root = document.getElementById("owner-root");
  if(!root) return;
  function esc(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function money(n){ return "$" + Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}); }
  async function sha256Hex(s){
    var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).map(function(b){ return b.toString(16).padStart(2,"0"); }).join("");
  }
  function getHash(){ try{ return sessionStorage.getItem("cape-oreo-owner-hash") || ""; }catch(e){ return ""; } }
  function setHash(h){ try{ sessionStorage.setItem("cape-oreo-owner-hash", h); }catch(e){} }
  function clearHash(){ try{ sessionStorage.removeItem("cape-oreo-owner-hash"); }catch(e){} }
  async function api(path, opts){
    opts = opts || {};
    var ctrl = null, timer = null;
    try{ ctrl = new AbortController(); timer = setTimeout(function(){ try{ ctrl.abort(); }catch(e){} }, opts.timeoutMs || 20000); }catch(e){}
    try{
      var res = await fetch(API + path, {method: opts.method || "GET", headers: {"Content-Type":"application/json", "X-Owner-Hash": getHash()}, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctrl ? ctrl.signal : undefined});
      var j = {}; try{ j = await res.json(); }catch(e){}
      if(!res.ok) throw new Error(j.error || ("Request failed: " + res.status));
      return j;
    }catch(e){
      if(e && (e.name === "AbortError" || /abort/i.test(String(e.message||"")))) throw new Error("Backend is taking too long (it may be waking up). Wait a few seconds and try again.");
      throw e;
    }finally{ if(timer) clearTimeout(timer); }
  }
  async function wakeBackend(){
    // Poll health for up to one minute if the backend is starting or temporarily unresponsive.
    for(var i=0;i<20;i++){
      try{ var r = await fetch(API + "/api/health", {cache:"no-store"}); if(r && r.status && r.status < 500) return true; }catch(e){}
      await new Promise(function(res){ setTimeout(res, 3000); });
    }
    return false;
  }
  function ownerBody(extra){ var o = {}; for(var k in extra) o[k]=extra[k]; return o; }
  var TABS = [["overview","Overview"],["users","Users"],["deposits","Deposits"],["withdrawals","Withdrawals"],["wallets","Wallets"],["bank","Bank"],["payouts","Payouts"],["kyc","KYC Queue"],["tickets","Tickets"],["markets","Markets"],["settings","Site Settings"],["editor","Editor"],["legal","Legal"],["analytics","Analytics"],["security","Security"]];
  var tab = "overview";
  function renderGate(){
    root.innerHTML = '<div style="max-width:520px;margin:40px auto;padding:24px;background:#0B1220;border:1px solid #1E293B;border-radius:16px;color:#fff;font-family:system-ui;">'
      + '<h1 style="margin:0 0 8px;font-size:22px;">Cape Oreo — Owner Portal</h1>'
      + '<p style="opacity:.75;font-size:13px;margin:0 0 16px;">Not linked from the main site. Enter your owner passcode. It is hashed in this browser and never stored as plain text.</p>'
      + '<label style="display:block;font-size:13px;margin-bottom:6px;">Owner passcode</label>'
      + '<input id="co-owner-pass" type="password" autocomplete="current-password" style="width:100%;padding:12px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;">'
      + '<button id="co-owner-go" style="margin-top:12px;width:100%;padding:12px;border:0;border-radius:999px;background:linear-gradient(135deg,#FFD700,#FF2E93);color:#020617;font-weight:800;cursor:pointer;">Unlock Owner Portal</button>'
      + '<p id="co-owner-err" style="color:#FCA5A5;font-size:13px;min-height:18px;"></p>'
      + '<p style="font-size:12px;opacity:.6;"><a href="/" style="color:#00E5FF;">← Back to main site</a> &nbsp;•&nbsp; This page is noindex, not in sitemap, not in the Help Hub.</p></div>';
    document.getElementById("co-owner-go").onclick = async function(){
      var pass = document.getElementById("co-owner-pass").value || "";
      var err = document.getElementById("co-owner-err");
      if(!pass){ err.textContent = "Enter your owner passcode."; return; }
      err.textContent = "Checking backend availability…";
      try{
        await wakeBackend();
        var hash = await sha256Hex(pass);
        var j = await api("/api/owner/verify", {method:"POST", body:{ownerHash: hash}, timeoutMs: 30000});
        if(!j.ok) throw new Error("Incorrect owner passcode");
        setHash(hash);
        renderShell();
      }catch(e){ err.textContent = e.message; }
    };
    document.getElementById("co-owner-pass").addEventListener("keydown", function(e){ if(e.key==="Enter") document.getElementById("co-owner-go").click(); });
  }
  function renderShell(){
    root.innerHTML = '<div style="max-width:1080px;margin:0 auto;padding:20px;color:#fff;font-family:system-ui;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;"><h1 style="margin:0;font-size:22px;">Owner Portal</h1>'
      + '<div><button id="co-owner-lock" style="padding:8px 14px;border-radius:999px;border:1px solid #334155;background:#0B1220;color:#fff;cursor:pointer;">Lock</button> <a href="/" style="color:#00E5FF;font-size:13px;">← Main site</a></div></div>'
      + '<div id="co-owner-tabs" style="display:flex;gap:8px;flex-wrap:wrap;margin:16px 0;"></div>'
      + '<div id="co-owner-body" style="background:#0B1220;border:1px solid #1E293B;border-radius:16px;padding:18px;"></div></div>';
    document.getElementById("co-owner-lock").onclick = function(){ clearHash(); renderGate(); };
    var tabsEl = document.getElementById("co-owner-tabs");
    TABS.forEach(function(t){
      var b = document.createElement("button");
      b.textContent = t[1];
      b.style.cssText = "padding:8px 14px;border-radius:999px;border:1px solid #334155;background:" + (t[0]===tab ? "#FFD700;color:#020617;font-weight:800;" : "#0B1220;color:#fff;") + "cursor:pointer;";
      b.onclick = function(){ tab = t[0]; renderShell(); };
      tabsEl.appendChild(b);
    });
    renderTab();
  }
  function card(html){ return '<div style="border:1px solid #1E293B;border-radius:12px;padding:14px;margin-bottom:12px;background:#020617;">' + html + '</div>'; }
  function btn(id, label){ return '<button id="'+id+'" style="padding:10px 16px;border:0;border-radius:999px;background:#FFD700;color:#020617;font-weight:800;cursor:pointer;">'+label+'</button>'; }
  async function renderTab(){
    var body = document.getElementById("co-owner-body");
    if(!body) return;
    body.innerHTML = '<p style="opacity:.7;">Loading…</p>';
    try{
      if(tab==="overview"){
        var o = await api("/api/admin/overview");
        var ov = o.overview || {};
        body.innerHTML = card("<b>Overview</b><br>Users: " + ov.users + " • Pending users: " + ov.pending_users + " • Total deposits credited: " + money(ov.total_deposits_credited) + " • Pending withdrawals: " + ov.pending_withdrawals + " • Pending KYC: " + ov.pending_kyc + " • Open tickets: " + ov.open_tickets)
          + card("<b>Quick checks</b><br><a href='#' id='co-ov-health' style='color:#00E5FF;'>Check /api/health</a> &nbsp;•&nbsp; <a href='#' id='co-ov-config' style='color:#00E5FF;'>Check /api/config</a><div id='co-ov-out' style='font-size:12px;opacity:.8;margin-top:8px;'></div>");
        document.getElementById("co-ov-health").onclick = async function(e){ e.preventDefault(); try{ var h = await api("/api/health"); document.getElementById("co-ov-out").textContent = "Health: " + JSON.stringify(h); }catch(err){ document.getElementById("co-ov-out").textContent = err.message; } };
        document.getElementById("co-ov-config").onclick = async function(e){ e.preventDefault(); try{ var c = await api("/api/config"); document.getElementById("co-ov-out").textContent = "Config: plans " + (c.plans||[]).length + ", legal " + (c.legal||[]).length; }catch(err){ document.getElementById("co-ov-out").textContent = err.message; } };
      } else if(tab==="users"){
        body.innerHTML = '<div style="display:flex;gap:8px;margin-bottom:12px;"><input id="co-u-q" placeholder="Search email / name" style="flex:1;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;"><select id="co-u-status" style="padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;"><option value="">All status</option><option>Success</option><option>Pending</option></select>' + btn("co-u-go","Search") + ' ' + btn("co-u-exp","Export CSV") + '</div><div id="co-u-out"></div>'
          + card('<b>Adjust Balance</b><p style="font-size:13px;opacity:.8;">Adds a ledger entry. Credit adds to deposits. P&amp;L adds to profit. Use a negative amount for a correction. Balances are always computed from the ledger.</p>'
          + '<input id="co-adj-email" placeholder="User email" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<select id="co-adj-type" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;"><option value="admin_credit">Credit (adds to deposits)</option><option value="admin_pnl">P&amp;L (adds to profit)</option></select>'
          + '<input id="co-adj-amt" type="number" step="0.01" placeholder="Amount (e.g. 500 or -200)" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<input id="co-adj-note" placeholder="Note (optional)" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:10px;">'
          + btn("co-adj-go","Apply Adjustment") + '<div id="co-adj-out" style="font-size:12px;opacity:.85;margin-top:8px;"></div>');
        var loadUsers = async function(){
          var q = document.getElementById("co-u-q").value || "";
          var st = document.getElementById("co-u-status").value || "";
          var j = await api("/api/admin/users?q=" + encodeURIComponent(q) + "&status=" + encodeURIComponent(st));
          var rows = (j.users||[]).map(function(u){
            var bal = (u.balances && u.balances.total != null) ? money(u.balances.total) : "—";
            var act = "";
            if(u.status==="Pending"){ act = '<button class="co-u-appr" data-email="' + esc(u.email) + '" style="padding:6px 10px;border:0;border-radius:999px;background:#22C55E;color:#020617;font-weight:700;cursor:pointer;">Approve</button> <button class="co-u-rej" data-email="' + esc(u.email) + '" style="padding:6px 10px;border:0;border-radius:999px;background:#EF4444;color:#fff;font-weight:700;cursor:pointer;">Reject</button>'; }
            return "<tr><td>" + esc(u.email) + "</td><td>" + esc(u.name||"") + "</td><td>" + esc(u.plan||"") + "</td><td>" + esc(u.status||"") + "</td><td>" + bal + "</td><td>" + esc(u.created_at||"") + "</td><td>" + act + "</td></tr>";
          }).join("");
          document.getElementById("co-u-out").innerHTML = "<table style='width:100%;border-collapse:collapse;font-size:13px;'><tr><th align='left'>Email</th><th align='left'>Name</th><th align='left'>Plan</th><th align='left'>Status</th><th align='left'>Balance</th><th align='left'>Created</th><th align='left'>Action</th></tr>" + rows + "</table><p style='font-size:12px;opacity:.7;'>Password hashes are never shown. Balances are computed from ledger.</p>";
          document.getElementById("co-u-out").querySelectorAll(".co-u-appr").forEach(function(b){ b.onclick = async function(){ try{ await api("/api/registration/status", {method:"POST", body: ownerBody({email: b.dataset.email, status: "Success"})}); alert("Approved " + b.dataset.email); renderTab(); }catch(e){ alert(e.message); } }; });
          document.getElementById("co-u-out").querySelectorAll(".co-u-rej").forEach(function(b){ b.onclick = async function(){ try{ await api("/api/registration/status", {method:"POST", body: ownerBody({email: b.dataset.email, status: "Rejected"})}); alert("Rejected " + b.dataset.email); renderTab(); }catch(e){ alert(e.message); } }; });
        };
        document.getElementById("co-u-go").onclick = function(){ loadUsers().catch(function(e){ document.getElementById("co-u-out").textContent = e.message; }); };
        document.getElementById("co-u-exp").onclick = async function(){ try{ var j = await api("/api/admin/export?kind=users"); var blob = new Blob([j.csv||""], {type:"text/csv"}); var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "users.csv"; a.click(); }catch(e){ alert(e.message); } };
        document.getElementById("co-adj-go").onclick = async function(){
          var em = (document.getElementById("co-adj-email").value||"").trim().toLowerCase();
          var tp = document.getElementById("co-adj-type").value;
          var amt = parseFloat(document.getElementById("co-adj-amt").value);
          var nt = document.getElementById("co-adj-note").value||"Owner balance adjustment";
          var out = document.getElementById("co-adj-out");
          if(!em || !/\S+@\S+\.\S+/.test(em)){ out.textContent = "Enter a valid user email."; return; }
          if(!isFinite(amt) || amt===0){ out.textContent = "Enter a non-zero amount."; return; }
          out.textContent = "Applying…";
          try{ var j = await api("/api/admin/adjust", {method:"POST", body: ownerBody({email: em, type: tp, amount: amt, note: nt})}); var nb = j.balances||{}; out.textContent = "Applied. New total: " + money(nb.total||0) + " • Available: " + money(nb.available||0) + " • Deposits: " + money(nb.deposits||0) + " • P&L: " + money(nb.pnl||0); loadUsers().catch(function(){}); }catch(e){ out.textContent = e.message; }
        };
        await loadUsers();
      
} else if(tab==="deposits"){
        var d = await api("/api/deposits/all");
        var depositCaps = await api("/api/capabilities");
        var rows = (d.deposits||[]).map(function(x){
          var conf = (x.status!=="Credited" && depositCaps.deposits_enabled) ? '<div style="font-size:12px;opacity:.8;margin-top:8px;">Expected wallet: ' + esc(x.expected_wallet||"Not configured") + ' • Network: ' + esc(x.network||"—") + '</div><input class="co-dp-tx" data-id="' + esc(x.id) + '" placeholder="Full transaction hash" style="width:100%;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;margin-top:6px;"><button class="co-dp-conf" data-id="' + esc(x.id) + '" data-amount="' + esc(x.amount) + '" data-wallet="' + esc(x.expected_wallet||"") + '" data-currency="' + esc(x.currency||"") + '" data-network="' + esc(x.network||"") + '" style="padding:8px 12px;margin-top:8px;border:0;border-radius:999px;background:#22C55E;color:#020617;font-weight:700;cursor:pointer;">Verify details & Credit</button>' : "";
          return card("<b>" + esc(x.email||"") + "</b> — " + money(x.amount||0) + " " + esc(x.currency||"") + " • " + esc(x.status||"") + "<br><span style='font-size:12px;opacity:.75;'>Tx: " + esc(x.tx_hash||"—") + " • " + esc(x.created_at||"") + "</span><br>" + conf);
        }).join("") || "<p>No deposits.</p>";
        body.innerHTML = "<h3 style='margin-top:0;'>Deposits</h3><div class='co-ops-note' style='padding:16px 18px;margin:0 0 20px;border:1px solid #92400E;background:#291B0A;border-radius:14px;line-height:1.65;'>"+(depositCaps.deposits_enabled ? "Deposit settlement is enabled by configuration. Confirmations must be backed by a verified provider settlement event." : "Deposit settlement is disabled. Requests are read-only until a payment/custody provider, signed webhook verification and reconciliation are configured.")+"</div>" + rows;
        body.querySelectorAll(".co-dp-conf").forEach(function(b){ b.onclick = async function(){ var inp = body.querySelector('.co-dp-tx[data-id="' + b.dataset.id + '"]'); var tx = inp ? (inp.value||"").trim() : ""; if(tx.length < 20){ alert("Enter the complete transaction hash. Then inspect it in the relevant block explorer."); return; } var note = prompt("Record what you checked (explorer, token/asset, exact amount, receiving address and network). This note is stored in the audit log:"); if(!note || note.trim().length < 12){ alert("A verification note of at least 12 characters is required."); return; } if(!confirm("Confirm that the on-chain transfer amount, asset, network and receiving address match this record?")) return; try{ await api("/api/deposit/confirm", {method:"POST", body: ownerBody({deposit_id: b.dataset.id, tx_hash: tx, verified_by_owner:true, verification_note:note.trim(), verified_amount:Number(b.dataset.amount), verified_wallet:b.dataset.wallet||"", verified_currency:b.dataset.currency||"", verified_network:b.dataset.network||""})}); alert("Deposit credited after owner attestation."); renderTab(); }catch(e){ alert(e.message); } }; });
      } else if(tab==="withdrawals"){
        var w = await api("/api/withdrawals/all");
        var withdrawalCaps = await api("/api/capabilities");
        var rows = (w.withdrawals||[]).map(function(x){
          var act = "";
          if(x.status==="Pending" && withdrawalCaps.withdrawals_enabled){ act = '<br><div style="font-size:12px;opacity:.8;margin-top:8px;">Requested destination: ' + esc(x.wallet_address||x.destination||x.address||"—") + ' • ' + esc(x.currency||"") + ' / ' + esc(x.network||"—") + ' • Amount: ' + money(x.amount||0) + '</div><input class="co-wd-hash" data-id="' + esc(x.id) + '" placeholder="Full on-chain payout hash" style="width:100%;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;margin-top:6px;"><button class="co-wd-appr" data-id="' + esc(x.id) + '" data-amount="' + esc(x.amount) + '" data-wallet="' + esc(x.wallet_address||x.destination||x.address||"") + '" data-currency="' + esc(x.currency||"") + '" data-network="' + esc(x.network||"") + '" style="padding:8px 12px;margin-top:8px;border:0;border-radius:999px;background:#22C55E;color:#020617;font-weight:700;cursor:pointer;">Verify payout & Mark Paid</button> <button class="co-wd-rej" data-id="' + esc(x.id) + '" style="padding:8px 12px;border:0;border-radius:999px;background:#EF4444;color:#fff;font-weight:700;cursor:pointer;">Reject</button>'; } else if(x.status==="Pending"){ act = '<button class="co-wd-rej" data-id="' + esc(x.id) + '" style="padding:8px 12px;margin-top:8px;border:1px solid #7F1D1D;border-radius:999px;background:#2B1115;color:#FCA5A5;font-weight:700;cursor:pointer;">Reject / cancel request</button>'; }
          return card("<b>" + esc(x.email||"") + "</b> — " + money(x.amount||0) + " " + esc(x.currency||"") + " • " + esc(x.status||"") + "<br><span style='font-size:12px;opacity:.75;'>To: " + esc(x.wallet_address||x.destination||x.address||"—") + " • Payout hash: " + esc(x.payout_hash||"—") + " • " + esc(x.created_at||"") + "</span>" + act);
        }).join("") || "<p>No withdrawals.</p>";
        body.innerHTML = "<h3 style='margin-top:0;'>Withdrawals</h3><div class='co-ops-note' style='padding:16px 18px;margin:0 0 20px;border:1px solid #92400E;background:#291B0A;border-radius:14px;line-height:1.65;'>"+(withdrawalCaps.withdrawals_enabled ? "Payout processing is enabled by configuration. Only mark a request Paid after the provider reports a verified settled transfer." : "Withdrawal processing is disabled. Requests are read-only until a payout provider, signed webhook verification, reconciliation and compliance controls are configured.")+"</div>" + rows;
        body.querySelectorAll(".co-wd-appr").forEach(function(b){ b.onclick = async function(){ var inp = body.querySelector('.co-wd-hash[data-id="' + b.dataset.id + '"]'); var ph = inp ? (inp.value||"").trim() : ""; if(!ph || ph.length < 20){ alert("Paste the complete payout transaction hash after the transfer has been sent."); return; } var note = prompt("Record the block explorer checks: transaction status, exact asset/amount, destination address and network:"); if(!note || note.trim().length < 12){ alert("A verification note of at least 12 characters is required."); return; } if(!confirm("Confirm this completed transfer exactly matches the user's withdrawal request?")) return; try{ await api("/api/withdraw/approve", {method:"POST", body: ownerBody({withdrawal_id: b.dataset.id, action: "approve", payout_hash: ph, verified_by_owner:true, verification_note:note.trim(), verified_amount:Number(b.dataset.amount), verified_wallet:b.dataset.wallet||"", verified_currency:b.dataset.currency||"", verified_network:b.dataset.network||""})}); alert("Withdrawal marked Paid after owner attestation."); renderTab(); }catch(e){ alert(e.message); } }; });
        body.querySelectorAll(".co-wd-rej").forEach(function(b){ b.onclick = async function(){ try{ await api("/api/withdraw/approve", {method:"POST", body: ownerBody({withdrawal_id: b.dataset.id, action: "reject", reason: "Owner rejected"})}); alert("Withdrawal rejected"); renderTab(); }catch(e){ alert(e.message); } }; });
      } else if(tab==="wallets"){
        var wl = await api("/api/wallets");
        var wallets = wl.wallets || [];
        var list = wallets.map(function(w, idx){
          return '<div style="border:1px solid #1E293B;border-radius:12px;padding:12px;margin-bottom:10px;background:#020617;">'
            + '<div style="display:flex;gap:8px;flex-wrap:wrap;"><input class="co-wl-id" data-i="' + idx + '" value="' + esc(w.id||"") + '" placeholder="ID e.g. usdt-trc20" style="flex:1;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;">'
            + '<input class="co-wl-sym" data-i="' + idx + '" value="' + esc(w.symbol||"") + '" placeholder="Symbol e.g. USDT" style="width:110px;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;">'
            + '<input class="co-wl-net" data-i="' + idx + '" value="' + esc(w.network||"") + '" placeholder="Network e.g. TRC20" style="width:130px;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;"></div>'
            + '<input class="co-wl-addr" data-i="' + idx + '" value="' + esc(w.address||"") + '" placeholder="Deposit address" style="width:100%;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-top:8px;">'
            + '<div style="display:flex;gap:12px;align-items:center;margin-top:8px;font-size:13px;"><label><input type="checkbox" class="co-wl-en" data-i="' + idx + '"' + (w.enabled ? " checked" : "") + '> Enabled</label><label>Min deposit <input class="co-wl-min" data-i="' + idx + '" type="number" step="0.01" value="' + esc(w.minDeposit!=null?w.minDeposit:10) + '" style="width:90px;padding:6px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;"></label></div></div>';
        }).join("");
        body.innerHTML = "<h3 style='margin-top:0;'>Deposit Wallets</h3><p style='font-size:13px;opacity:.8;'>These are the addresses depositors see. Always verify an address here before telling anyone to send to it.</p>" + list
          + '<button id="co-wl-add" style="padding:8px 14px;border-radius:999px;border:1px solid #334155;background:#0B1220;color:#fff;cursor:pointer;margin-right:8px;">+ Add wallet</button> ' + btn("co-wl-save","Save Wallets") + '<div id="co-wl-out" style="font-size:12px;opacity:.85;margin-top:8px;"></div>';
        var readWallets = function(){
          var out = [];
          body.querySelectorAll(".co-wl-addr").forEach(function(inp){
            var i = Number(inp.dataset.i);
            var idEl = body.querySelector('.co-wl-id[data-i="' + i + '"]');
            var syEl = body.querySelector('.co-wl-sym[data-i="' + i + '"]');
            var ntEl = body.querySelector('.co-wl-net[data-i="' + i + '"]');
            var enEl = body.querySelector('.co-wl-en[data-i="' + i + '"]');
            var mnEl = body.querySelector('.co-wl-min[data-i="' + i + '"]');
            out.push({id: idEl? idEl.value : "", name: (syEl? syEl.value : "") + (ntEl && ntEl.value ? " — " + ntEl.value : ""), symbol: syEl? syEl.value : "", network: ntEl? ntEl.value : "", address: inp.value, enabled: !!(enEl && enEl.checked), minDeposit: mnEl ? parseFloat(mnEl.value||"0") : 0, note: ""});
          });
          return out;
        };
        document.getElementById("co-wl-add").onclick = function(){ wallets.push({id:"", symbol:"", network:"", address:"", enabled:true, minDeposit:10}); renderTab(); };
        document.getElementById("co-wl-save").onclick = async function(){
          var out = document.getElementById("co-wl-out"); out.textContent = "Saving…";
          try{ var j = await api("/api/wallets", {method:"POST", body: ownerBody({wallets: readWallets()})}); out.textContent = "Saved. Deposit UI now shows these addresses."; }catch(e){ out.textContent = e.message; }
        };
      } else if(tab==="bank"){
        var bk = await api("/api/bank");
        var bank = bk.bank || {};
        body.innerHTML = card('<b>Bank Deposit Config</b><p style="font-size:13px;opacity:.8;">Shown to depositors when enabled. Bank deposit is a work in progress — keep crypto as the primary method.</p>'
          + '<label style="display:block;font-size:13px;margin-bottom:8px;"><input id="co-bk-en" type="checkbox"' + (bank.enabled ? " checked" : "") + '> Enable bank deposit</label>'
          + '<input id="co-bk-name" value="' + esc(bank.bankName||"") + '" placeholder="Bank name" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<input id="co-bk-acc" value="' + esc(bank.accountName||"") + '" placeholder="Account name" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<input id="co-bk-num" value="' + esc(bank.accountNumber||"") + '" placeholder="Account number" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<input id="co-bk-swift" value="' + esc(bank.swift||"") + '" placeholder="SWIFT / BIC" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<input id="co-bk-route" value="' + esc(bank.routing||"") + '" placeholder="Routing number" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<input id="co-bk-curr" value="' + esc(bank.currency||"USD") + '" placeholder="Currency e.g. USD" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<textarea id="co-bk-note" placeholder="Note shown to depositors" style="width:100%;height:70px;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:10px;">' + esc(bank.note||"") + '</textarea>'
          + btn("co-bk-save","Save Bank Config") + '<div id="co-bk-out" style="font-size:12px;opacity:.85;margin-top:8px;"></div>');
        document.getElementById("co-bk-save").onclick = async function(){
          var out = document.getElementById("co-bk-out"); out.textContent = "Saving…";
          try{ var j = await api("/api/bank", {method:"POST", body: ownerBody({bank: {enabled: document.getElementById("co-bk-en").checked, bankName: document.getElementById("co-bk-name").value, accountName: document.getElementById("co-bk-acc").value, accountNumber: document.getElementById("co-bk-num").value, swift: document.getElementById("co-bk-swift").value, routing: document.getElementById("co-bk-route").value, currency: document.getElementById("co-bk-curr").value, note: document.getElementById("co-bk-note").value}})});
            out.textContent = "Saved. Bank deposit is " + (j.bank && j.bank.enabled ? "enabled" : "disabled") + "."; }catch(e){ out.textContent = e.message; }
        };
      } else if(tab==="payouts"){
        var p = await api("/api/payouts/all");
        var items = p.items || p.payouts || [];
        var usdt = function(n){ return Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}) + " USDT"; };
        var rows = items.map(function(x){
          var recordLabel = x.record_type === "historical_receipt" ? "Historical receipt — NOT owner verified" : (x.verified_by_owner ? "Owner-verified payout" : "Not verified");
          var href = String(x.url||"");
          var receiptLink = href.indexOf("https://") === 0 ? "<br><a href='" + esc(href) + "' target='_blank' rel='noopener noreferrer' style='color:#67E8F9;'>Open receipt / explorer link</a>" : "";
          return card("<b>" + usdt(x.amount||0) + "</b> — " + esc(x.email||"") + "<br><span style='font-size:12px;opacity:.85;'>" + recordLabel + "</span><br><span style='font-size:12px;opacity:.75;'>Tx: " + esc(x.tx_hash||x.hash||"—") + " • " + esc(x.created_at||"") + "</span>" + receiptLink);
        }).join("") || "<p>No payout records yet.</p>";
        body.innerHTML = "<h3 style='margin-top:0;'>Payouts & historical receipts</h3>"
          + "<div style='padding:16px 18px;margin:0 0 18px;border:1px solid #475569;background:#111827;border-radius:14px;line-height:1.6;'>"
          + "<b>Import the 9 receipts visible in the saved legacy payout page</b><p style='font-size:13px;margin:6px 0 12px;color:#CBD5E1;'>The saved source lists 68 payouts and $11,774,662 USDT in its summary, but only nine individual transaction receipts are present. This import adds only those nine entries (receipt numbers 1–9). It will not import the other 59 or the unsupported summary total. All are historical receipts, not owner-verified payouts.</p>"
          + "<button id='co-import-legacy-receipts' style='margin:4px 0 14px;padding:10px 16px;border:0;border-radius:999px;background:#67E8F9;color:#020617;font-weight:800;cursor:pointer;'>Import 9 historical receipts</button><p id='co-import-legacy-out' role='status' style='font-size:13px;margin:0 0 10px;color:#CBD5E1;'></p>"
          + "<b>Add a historical payout receipt</b><p style='font-size:13px;margin:6px 0 12px;color:#CBD5E1;'>This creates a public historical receipt reference, not an owner-verified payout. Only publish records with a source receipt and matching transaction reference.</p>"
          + "<label style='display:block;font-size:12px;margin:8px 0 4px;'>Amount (USDT)</label><input id='co-hist-receipt-amount' type='number' min='0.01' step='0.01' placeholder='Amount in USDT' style='width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;'>"
          + "<label style='display:block;font-size:12px;margin:10px 0 4px;'>Transaction hash</label><input id='co-hist-receipt-hash' type='text' autocomplete='off' placeholder='Full transaction hash' style='width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;'>"
          + "<label style='display:block;font-size:12px;margin:10px 0 4px;'>HTTPS receipt / explorer URL</label><input id='co-hist-receipt-url' type='url' placeholder='https://…' style='width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;'>"
          + "<button id='co-hist-receipt-add' style='margin-top:12px;padding:10px 16px;border:0;border-radius:999px;background:#FFD700;color:#020617;font-weight:800;cursor:pointer;'>Publish historical receipt</button><p id='co-hist-receipt-out' role='status' style='font-size:13px;margin:8px 0 0;color:#CBD5E1;'></p></div>"
          + "<p style='font-size:13px;opacity:.8;'>Owner-verified payouts: " + usdt(p.verified_total||p.total||0) + " • " + (p.verified_count!=null?p.verified_count:(p.count||0)) + " records. Historical receipt value: " + usdt(p.historical_receipt_total||0) + " • " + (p.historical_receipt_count||0) + " receipts (not owner verified).</p>" + rows;
        var legacyHistoricalReceipts = [
          {receipt_number:1,amount:15000,tx_hash:"ea072665b0f3d8744132957b942ec1ba64cc40c47d27843ec67bf090647769e2"},
          {receipt_number:2,amount:15000,tx_hash:"ceb21f95aef2865d14dbc40e5097178f50a4fdf6149bf7981dd4aff64027b25d"},
          {receipt_number:3,amount:15600,tx_hash:"ea08b073e7451106ff197ec9d6c89a5bb5afedc077069bfe42cc1ccc5b779d9b"},
          {receipt_number:4,amount:30000,tx_hash:"11293a588a126d863bfe9f3afa18732b2ba6eecda0bcd5477cc68be1a2b36f12"},
          {receipt_number:5,amount:33580,tx_hash:"4888b037e7484820e53df31f2548f633e5d0b37a7a4787b5cdc418fbf81b6134"},
          {receipt_number:6,amount:45100,tx_hash:"3669494a53c5b0be033193f6a253264a163db3ce16fb4bff5255318b5e4a1976"},
          {receipt_number:7,amount:49000,tx_hash:"9041f7c8f294bd4e0873325f03c3d9f6d382db3ed776493005d6292046c96abf"},
          {receipt_number:8,amount:63499,tx_hash:"19c1a91a3a42d2f63f3ab601aed431eab8e5f31b62b55b3fa7771a37250d0275"},
          {receipt_number:9,amount:75000,tx_hash:"0adda6dfbd92825af6f779b811fb2a0c3e57202816ad13a5bda1c9755ad82501"}
        ].map(function(x){ x.url = "https://tronscan.org/transaction/" + x.tx_hash + "/overview"; return x; });
        document.getElementById("co-import-legacy-receipts").onclick = async function(){
          var btn=this, out=document.getElementById("co-import-legacy-out");
          if(!window.confirm("Import only the 9 individually listed legacy receipts? The other 59 and the $11,774,662 summary will not be imported.")) return;
          btn.disabled=true; btn.textContent="Importing…";
          var created=0, skipped=0, errors=[];
          var known=new Set(items.map(function(x){return String(x.tx_hash||x.hash||"").toLowerCase();}));
          for(var i=0;i<legacyHistoricalReceipts.length;i++){
            var rec=legacyHistoricalReceipts[i];
            if(known.has(rec.tx_hash.toLowerCase())){skipped++;continue;}
            try{
              await api("/api/payouts",{method:"POST",body:ownerBody({record_type:"historical_receipt",amount:rec.amount,currency:"USDT",tx_hash:rec.tx_hash,url:rec.url,receipt_number:rec.receipt_number,published:true})});
              known.add(rec.tx_hash.toLowerCase());created++;
            }catch(e){
              if(String(e&&e.message||e).toLowerCase().indexOf("already recorded")>=0){skipped++;known.add(rec.tx_hash.toLowerCase());}
              else errors.push("#"+rec.receipt_number+": "+String(e&&e.message||e));
            }
            out.textContent="Imported "+created+" / 9 • Already recorded "+skipped+" • Errors "+errors.length;
          }
          var summary="Import complete. Added "+created+" historical receipts; skipped "+skipped+" duplicates."+(errors.length?" Issues: "+errors.join(" | "):"");
          btn.disabled=false;btn.textContent="Import 9 historical receipts";
          await renderTab();
          var refreshedOut=document.getElementById("co-import-legacy-out");
          if(refreshedOut) refreshedOut.textContent=summary;
        };
        document.getElementById("co-hist-receipt-add").onclick = async function(){
          var amount = Number(document.getElementById("co-hist-receipt-amount").value);
          var hash = document.getElementById("co-hist-receipt-hash").value.trim();
          var url = document.getElementById("co-hist-receipt-url").value.trim();
          var out = document.getElementById("co-hist-receipt-out");
          if(!Number.isFinite(amount) || amount <= 0){ out.textContent = "Enter a valid positive amount."; return; }
          if(hash.length < 20){ out.textContent = "Enter the complete transaction hash."; return; }
          if(!url.startsWith("https://")){ out.textContent = "Enter the complete HTTPS receipt or explorer URL."; return; }
          var btn = this; btn.disabled = true; btn.textContent = "Publishing…";
          try{
            await api("/api/payouts", {method:"POST", body:ownerBody({record_type:"historical_receipt", amount:amount, currency:"USDT", tx_hash:hash, url:url, published:true})});
            out.textContent = "Historical receipt published. It is labelled as not owner verified.";
            renderTab();
          }catch(e){ out.textContent = e.message; btn.disabled = false; btn.textContent = "Publish historical receipt"; }
        };
      
} else if(tab==="kyc"){
        var k = await api("/api/kyc/list?status=Pending");
        var rows = (k.kyc||[]).map(function(x){
          return card("<b>" + esc(x.email) + "</b><br><span style='color:#CBD5E1;'>" + esc(x.status||"Pending") + " • Created " + esc(x.created_at||"") + "</span><br><span style='font-size:13px;color:#94A3B8;'>Legacy record only. Provider-backed evidence is not available.</span>");
        }).join("") || "<p>No pending records.</p>";
        body.innerHTML = "<h3 style='margin-top:0;'>KYC records</h3><div style='padding:16px 18px;margin:0 0 20px;border:1px solid #92400E;background:#291B0A;border-radius:14px;line-height:1.65;'><b>Read-only until provider integration.</b> New submissions are disabled. Approve/reject controls are unavailable because there is no provider-verified identity decision or secure document evidence.</div>" + rows;
      } else if(tab==="tickets"){
        var t = await api("/api/tickets");
        var rows = (t.tickets||[]).map(function(x){ return card("<b>#" + esc(x.id) + "</b> — " + esc(x.email||"") + " • " + esc(x.status||"") + "<br>" + esc(x.message||"") + "<br><input data-ticket='" + esc(x.id) + "' placeholder='Reply…' style='width:70%;padding:8px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;margin-top:8px;'> <button class='co-t-reply' data-id='" + esc(x.id) + "' style='padding:8px 12px;border:0;border-radius:999px;background:#FFD700;color:#020617;font-weight:800;cursor:pointer;'>Reply</button>"); }).join("") || "<p>No tickets.</p>";
        body.innerHTML = "<h3 style='margin-top:0;'>Support Tickets</h3>" + rows;
        body.querySelectorAll(".co-t-reply").forEach(function(b){ b.onclick = async function(){ var inp = body.querySelector("input[data-ticket='" + b.dataset.id + "']"); try{ await api("/api/tickets/" + encodeURIComponent(b.dataset.id) + "/reply", {method:"POST", body:{author:"Owner", message: inp.value}}); alert("Reply sent"); }catch(e){ alert(e.message); } }; });
      } else if(tab==="editor"){
        var v = await api("/api/editor/versions");
        var vers = (v.versions||[]).map(function(x){ return "<li>v" + x.version + " — " + esc(x.note||"") + " • " + esc(x.created_at||"") + " <button class='co-ed-rb' data-v='" + x.version + "' style='padding:4px 10px;border-radius:999px;border:0;background:#00E5FF;color:#020617;font-weight:700;cursor:pointer;'>Rollback</button></li>"; }).join("");
        body.innerHTML = card("<b>Editor — Publish / Versions</b><br><textarea id='co-ed-snap' placeholder='Snapshot JSON (e.g. {\"heroTitle\":\"New title\"})' style='width:100%;height:80px;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;'></textarea><br><input id='co-ed-note' placeholder='Note' style='width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-top:8px;'><br><br>" + btn("co-ed-pub","Publish"))
          + card("<b>Versions</b><ul>" + vers + "</ul><button id='co-ed-prev' style='padding:8px 12px;border-radius:999px;border:1px solid #334155;background:#0B1220;color:#fff;cursor:pointer;'>Preview last published</button><div id='co-ed-out' style='font-size:12px;opacity:.8;margin-top:8px;'></div>");
        document.getElementById("co-ed-pub").onclick = async function(){ try{ var snap = JSON.parse(document.getElementById("co-ed-snap").value || "{}"); var j = await api("/api/editor/publish", {method:"POST", body: ownerBody({snapshot: snap, note: document.getElementById("co-ed-note").value})}); alert("Published v" + j.version); renderTab(); }catch(e){ alert(e.message); } };
        document.getElementById("co-ed-prev").onclick = async function(){ try{ var j = await api("/api/editor/preview"); document.getElementById("co-ed-out").textContent = j.preview_note || JSON.stringify(j); }catch(e){ document.getElementById("co-ed-out").textContent = e.message; } };
        body.querySelectorAll(".co-ed-rb").forEach(function(b){ b.onclick = async function(){ try{ await api("/api/editor/rollback", {method:"POST", body: ownerBody({version: Number(b.dataset.v)})}); alert("Rolled back"); renderTab(); }catch(e){ alert(e.message); } }; });
      } else if(tab==="legal"){
        var l = await api("/api/legal");
        var rows = (l.legal||[]).map(function(x){ return card("<b>" + esc(x.title) + " v" + esc(x.version) + "</b> • Effective " + esc(x.effective_date||"") + "<br><span style='font-size:13px;opacity:.8;'>" + esc((x.content||"").slice(0,200)) + "…</span>"); }).join("");
        body.innerHTML = "<h3 style='margin-top:0;'>Legal Versions</h3>" + rows + card("<b>Update Legal</b><br><select id='co-lg-type' style='padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;'><option value='terms'>Terms</option><option value='privacy'>Privacy</option><option value='risk'>Risk</option></select> <input id='co-lg-ver' placeholder='Version e.g. 1.1' style='padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;'> <input id='co-lg-date' type='date' style='padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;'><br><textarea id='co-lg-content' placeholder='Full legal text' style='width:100%;height:100px;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-top:8px;'></textarea><br><br>" + btn("co-lg-go","Save Legal"));
        document.getElementById("co-lg-go").onclick = async function(){ try{ await api("/api/legal", {method:"POST", body: ownerBody({type: document.getElementById("co-lg-type").value, version: document.getElementById("co-lg-ver").value, title: document.getElementById("co-lg-type").value, content: document.getElementById("co-lg-content").value, effective_date: document.getElementById("co-lg-date").value})}); alert("Saved"); renderTab(); }catch(e){ alert(e.message); } };
      } else if(tab==="analytics"){
        var a = await api("/api/analytics/summary");
        body.innerHTML = card("<b>Analytics — Anonymous, cookie-free, no PII</b><br>Total events: " + (a.total_events||0) + "<br>By event: " + JSON.stringify(a.by_event||[]) + "<br>By page: " + JSON.stringify(a.by_page||[]));
       } else if(tab==="markets"){
        var cap = await api("/api/capabilities");
        var status = await api("/api/market/status");
        body.innerHTML = "<h3 style='margin-top:0;'>Markets & live-data health</h3>"
          + card("<b>Feed configuration</b><p style='margin:8px 0 0;color:#CBD5E1;'>Backend cache interval: " + esc(status.cache_ttl_seconds || 60) + " seconds. This is periodic source refresh, not exchange tick streaming.</p><p style='margin:6px 0 0;color:#CBD5E1;'>Trading: " + (cap.trading_enabled ? "Enabled" : "Disabled") + " • Deposits: " + (cap.deposits_enabled ? "Enabled" : "Disabled") + " • Withdrawals: " + (cap.withdrawals_enabled ? "Enabled" : "Disabled") + "</p><p style='margin:6px 0 0;color:#94A3B8;font-size:12px;'>Cache entries: " + esc(status.cache_entries || 0) + " • Checked: " + new Date().toLocaleString() + "</p>")
          + "<div style='display:flex;justify-content:flex-end;margin:14px 0;'><button id='co-mkt-refresh' style='padding:10px 16px;border:0;border-radius:999px;background:#FFD700;color:#020617;font-weight:800;'>Refresh market data</button></div><div id='co-mkt-grid' style='display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;'></div>";
        function unwrapMarket(v){ return v && v.stale && v.data ? {data:v.data,stale:true,note:v.note||"Cached data"} : {data:v && v.data && !Array.isArray(v.data) ? v.data : v,stale:!!(v&&v.stale),note:v&&v.note||""}; }
        function marketCard(title,value,meta,stale){ return "<div style='background:#020617;border:1px solid #243247;border-radius:16px;padding:18px;min-height:122px;'><div style='color:#94A3B8;font-size:13px;'>" + title + "</div><div style='font-size:22px;font-weight:800;margin:10px 0 4px;'>" + value + "</div><div style='font-size:12px;color:" + (stale?"#FBBF24":"#94A3B8") + ";'>" + (stale?"STALE • ":"SOURCE • ") + esc(meta||"") + "</div></div>"; }
        async function refreshMarkets(){
          var grid=document.getElementById("co-mkt-grid");
          grid.innerHTML="<p style='color:#CBD5E1;'>Fetching market sources…</p>";
          var reqs=await Promise.allSettled([
            api("/api/market/coingecko/global"),
            api("/api/market/coingecko/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=5&page=1&sparkline=false"),
            api("/api/market/fng/"),
            api("/api/market/frankfurter/latest?from=USD&to=EUR,GBP"),
            api("/api/market/yahoo/v8/finance/chart/%5EGSPC?interval=1m&range=1d"),
            api("/api/market/yahoo/v8/finance/chart/%5EIXIC?interval=1m&range=1d"),
            api("/api/market/yahoo/v8/finance/chart/%5EDJI?interval=1m&range=1d")
          ]);
          var out=[];
          if(reqs[0].status==="fulfilled"){
            var g=unwrapMarket(reqs[0].value), d=g.data||{}, m=d.total_market_cap||{}, v=d.total_volume||{};
            if(m.usd!=null) out.push(marketCard("Global crypto market cap",money(m.usd),g.note||"CoinGecko",g.stale));
            if(v.usd!=null) out.push(marketCard("24-hour crypto volume",money(v.usd),g.note||"CoinGecko",g.stale));
            if(d.market_cap_change_percentage_24h_usd!=null) out.push(marketCard("Market cap change (24h)",Number(d.market_cap_change_percentage_24h_usd).toFixed(2)+"%",g.note||"CoinGecko",g.stale));
          }
          if(reqs[1].status==="fulfilled"){
            var c=unwrapMarket(reqs[1].value), arr=Array.isArray(c.data)?c.data:(c.data&&Array.isArray(c.data.data)?c.data.data:[]);
            if(arr.length) out.push("<div style='grid-column:1/-1;background:#020617;border:1px solid #243247;border-radius:16px;padding:18px;'><b>Top crypto assets</b><div style='overflow-x:auto;margin-top:10px;'><table style='width:100%;border-collapse:collapse;min-width:420px;'><tr><th align='left'>Asset</th><th align='right'>Price</th><th align='right'>24h</th></tr>"+arr.map(function(x){return "<tr><td style='padding:9px 5px;border-top:1px solid #243247;'>"+esc(x.name)+" ("+esc(String(x.symbol||"").toUpperCase())+")</td><td align='right' style='padding:9px 5px;border-top:1px solid #243247;'>"+(x.current_price==null?"Unavailable":money(x.current_price))+"</td><td align='right' style='padding:9px 5px;border-top:1px solid #243247;color:"+(Number(x.price_change_percentage_24h)>=0?"#86EFAC":"#FCA5A5")+";'>"+(x.price_change_percentage_24h==null?"—":Number(x.price_change_percentage_24h).toFixed(2)+"%")+"</td></tr>";}).join("")+"</table></div><div style='font-size:12px;color:"+(c.stale?"#FBBF24":"#94A3B8")+";margin-top:8px;'>"+(c.stale?"STALE • ":"SOURCE • ")+"CoinGecko</div></div>");
          }
          if(reqs[2].status==="fulfilled"){
            var f=unwrapMarket(reqs[2].value), fd=f.data||{}, item=fd.data&&fd.data[0];
            if(item) out.push(marketCard("Crypto Fear & Greed",esc(item.value)+" / 100",esc(item.value_classification||"Alternative.me")+" • "+esc(item.timestamp||""),f.stale));
          }
          if(reqs[3].status==="fulfilled"){
            var fx=unwrapMarket(reqs[3].value), rates=fx.data&&fx.data.rates;
            if(rates) out.push(marketCard("USD / EUR reference rate",rates.EUR==null?"Unavailable":Number(rates.EUR).toFixed(4),fx.note||"Frankfurter • daily reference rate",fx.stale));
            if(rates) out.push(marketCard("USD / GBP reference rate",rates.GBP==null?"Unavailable":Number(rates.GBP).toFixed(4),fx.note||"Frankfurter • daily reference rate",fx.stale));
          }
          [4,5,6].forEach(function(i){
            if(reqs[i].status!=="fulfilled") return;
            var q=unwrapMarket(reqs[i].value), root=q.data&&q.data.chart&&q.data.chart.result&&q.data.chart.result[0];
            if(root && root.meta && root.meta.regularMarketPrice!=null){
              var labels={"4":"S&P 500","5":"NASDAQ Composite","6":"Dow Jones Industrial Average"};
              out.push(marketCard(labels[String(i)]||"US stock index",Number(root.meta.regularMarketPrice).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}),"Yahoo Finance • "+(root.meta.currency||"index points"),q.stale));
            }
          });
          if(!out.length) out.push("<div style='grid-column:1/-1;padding:18px;border:1px solid #7F1D1D;background:#2B1115;border-radius:14px;'>Market sources are unavailable. No fallback prices are fabricated. Try refreshing later.</div>");
          grid.innerHTML=out.join("");
        }
        document.getElementById("co-mkt-refresh").onclick=refreshMarkets;
        await refreshMarkets();
      } else if(tab==="settings"){
        var results = await Promise.all([
          api("/api/editor/current"), api("/api/capabilities"), api("/api/market/status"), api("/api/config")
        ]);
        var cur=results[0], caps=results[1], marketStatus=results[2], cfg=results[3];
        var snapshot=cur.snapshot||{};
        body.innerHTML = "<h3 style='margin-top:0;'>Site Settings & Publishing</h3>"
          + card("<b>Published version</b><p style='margin:6px 0;color:#CBD5E1;'>Version " + esc(cur.version||0) + " • " + esc(cur.created_at||"No publish timestamp") + "</p><p style='font-size:12px;color:#94A3B8;'>Do not put API secrets, passcodes or private keys in this settings document.</p>")
          + card("<b>Service capabilities</b><div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:12px;'>"
            + "<div>Deposits<br><b>" + (caps.deposits_enabled?"Enabled":"Disabled") + "</b></div>"
            + "<div>Withdrawals<br><b>" + (caps.withdrawals_enabled?"Enabled":"Disabled") + "</b></div>"
            + "<div>Identity verification<br><b>" + (caps.identity_verification_enabled?"Enabled":"Disabled") + "</b></div>"
            + "<div>Trading<br><b>" + (caps.trading_enabled?"Enabled":"Disabled") + "</b></div>"
            + "<div>Market cache<br><b>" + esc(marketStatus.cache_ttl_seconds||60) + " sec</b></div>"
            + "<div>Active plans<br><b>" + esc((cfg.plans||[]).length) + "</b></div></div>")
          + "<label for='co-site-settings-json' style='display:block;margin:18px 0 8px;color:#CBD5E1;font-weight:700;'>Settings JSON</label>"
          + "<textarea id='co-site-settings-json' spellcheck='false' style='width:100%;min-height:360px;padding:14px;border-radius:12px;border:1px solid #334155;background:#020617;color:#E5E7EB;font:13px/1.55 ui-monospace,monospace;box-sizing:border-box;'>" + esc(JSON.stringify(snapshot,null,2)) + "</textarea>"
          + "<div style='display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;'><button id='co-site-validate' style='padding:10px 16px;border:1px solid #334155;border-radius:999px;background:#0B1220;color:#fff;'>Validate JSON</button><button id='co-site-save' style='padding:10px 16px;border:0;border-radius:999px;background:#FFD700;color:#020617;font-weight:800;'>Publish settings</button></div><div id='co-site-out' style='margin-top:12px;color:#CBD5E1;font-size:13px;'></div>";
        document.getElementById("co-site-validate").onclick=function(){
          try{var parsed=JSON.parse(document.getElementById("co-site-settings-json").value);if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("Settings must be a JSON object.");document.getElementById("co-site-out").textContent="Valid JSON object. Ready to publish.";document.getElementById("co-site-out").style.color="#86EFAC";}
          catch(e){document.getElementById("co-site-out").textContent="Invalid settings: "+e.message;document.getElementById("co-site-out").style.color="#FCA5A5";}
        };
        document.getElementById("co-site-save").onclick=async function(){
          var out=document.getElementById("co-site-out");
          try{
            var parsed=JSON.parse(document.getElementById("co-site-settings-json").value);
            if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("Settings must be a JSON object.");
            if(!confirm("Publish this complete site settings snapshot? This replaces the current snapshot."))return;
            out.textContent="Publishing…";
            var saved=await api("/api/settings",{method:"POST",body:ownerBody({settings:parsed})});
            out.textContent=saved.saved?"Settings published successfully. Reload the public site to verify.":"Settings save returned without confirmation.";
            out.style.color="#86EFAC";
          }catch(e){out.textContent=e.message;out.style.color="#FCA5A5";}
        };
} else if(tab==="security"){
        body.innerHTML = card("<b>Security — Rotate signing key (owner)</b><p style='font-size:13px;opacity:.8;'>Rotation takes effect immediately and invalidates all existing user login sessions. Users must sign in again. Only rotate when you intend to force fresh logins.</p>" + btn("co-sec-rot","Rotate Key") + "<div id='co-sec-out' style='font-size:12px;opacity:.8;margin-top:8px;'></div>")
          + card("<b>Failed logins / Audit</b><br><button id='co-sec-audit' style='padding:8px 12px;border-radius:999px;border:1px solid #334155;background:#0B1220;color:#fff;cursor:pointer;'>Load Security Activity</button><div id='co-sec-audit-out' style='font-size:12px;opacity:.8;margin-top:8px;white-space:pre-wrap;'></div>");
        document.getElementById("co-sec-rot").onclick = async function(){ if(!confirm("Rotate the signing key now? This will invalidate all existing user login sessions, and users will need to sign in again.")) return; try{ var j = await api("/api/security/rotate", {method:"POST", body: ownerBody({})}); document.getElementById("co-sec-out").textContent = j.message || "Rotated"; }catch(e){ document.getElementById("co-sec-out").textContent = e.message; } };
        document.getElementById("co-sec-audit").onclick = async function(){ try{ var j = await api("/api/admin/audit"); var failed = j.failed_logins || []; var audit = j.audit || []; var failedText = failed.length ? failed.slice(0,20).map(function(x){ return (x.created_at||"") + " • " + (x.email||"unknown email") + " • IP " + (x.ip||"unknown"); }).join("\n") : "No failed login attempts are recorded."; var auditText = audit.slice(0,10).map(function(x){ return (x.created_at||"") + " • " + (x.action||"event") + " • " + (x.target||"") + " • " + (x.detail||""); }).join("\n"); document.getElementById("co-sec-audit-out").textContent = "FAILED LOGIN ATTEMPTS (latest " + failed.length + " of up to 50)\n" + failedText + "\n\nRECENT AUDIT EVENTS (latest " + Math.min(audit.length,10) + " of " + audit.length + ")\n" + (auditText || "No audit events are recorded."); }catch(e){ document.getElementById("co-sec-audit-out").textContent = e.message; } };
      }
    }catch(e){ body.innerHTML = "<p style='color:#FCA5A5;'>" + esc(e.message) + "</p>"; }
  }
  renderGate();
})();
