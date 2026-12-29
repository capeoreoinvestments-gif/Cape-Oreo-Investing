/* Cape Oreo Investing - Owner Portal v1
   OWNER ONLY. Not loaded by index.html. Not linked from main site.
   Access: open /owner.html directly, enter owner passcode and authenticator code.
   Backend enforces short-lived signed owner sessions on every owner endpoint. No external embeds.
   Owner sessions are Secure, HttpOnly, SameSite cookies. MFA secrets are encrypted server-side.
*/
(function(){
  var API = window.location.origin;
  var root = document.getElementById("owner-root");
  if(!root) return;
  function esc(s){ return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
  function money(n){ return "$" + Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}); }
  async function sha256Hex(s){
    var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).map(function(b){ return b.toString(16).padStart(2,"0"); }).join("");
  }
  async function api(path, opts){
    opts = opts || {};
    var ctrl = null, timer = null;
    try{ ctrl = new AbortController(); timer = setTimeout(function(){ try{ ctrl.abort(); }catch(e){} }, opts.timeoutMs || 20000); }catch(e){}
    try{
      var res = await fetch(API + path, {method: opts.method || "GET", credentials:"same-origin", cache:"no-store", headers: {"Content-Type":"application/json"}, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctrl ? ctrl.signal : undefined});
      var j = {}; try{ j = await res.json(); }catch(e){}
      if(!res.ok){
        if(res.status === 401 && path !== "/api/owner/verify" && path !== "/api/owner/mfa/enable"){
          renderGate();
        }
        if(opts.allowErrorResponses) return {httpStatus:res.status,data:j};
        var requestError = new Error(j.error || ("Request failed: " + res.status));
        requestError.code = j.code || "";
        requestError.status = res.status;
        throw requestError;
      }
      if(opts.allowErrorResponses) return {httpStatus:res.status,data:j};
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
  var WELCOME_EMAIL_STYLES = [
    {id:"future-capital",name:"Future Capital",description:"The approved Cape Oreo site branding with a luminous global globe, cyan feature tiles and digital-wave footer.",accent:"#20DDF4",background:"#050B15",ink:"#F4FBFF"},
    {id:"signature-gold",name:"Signature Gold",description:"Premium dark navy, warm gold details and a confident editorial feel.",accent:"#D8B66A",background:"#07111F",ink:"#F7F4EC"},
    {id:"institutional-blue",name:"Institutional Blue",description:"Crisp white and deep navy with cool blue accents and a formal tone.",accent:"#087EAA",background:"#EEF3F8",ink:"#172B43"},
    {id:"warm-neutral",name:"Warm Neutral",description:"Soft ivory, forest green and restrained champagne accents.",accent:"#A88346",background:"#F4F0E8",ink:"#29382F"}
  ];
  var TABS = [["overview","Overview"],["users","Users"],["deposits","Deposits"],["withdrawals","Withdrawals"],["wallets","Wallets"],["bank","Bank"],["payouts","Payouts"],["tickets","Tickets"],["markets","Markets"],["settings","Site Settings"],["welcome-email","Welcome Email"],["editor","Editor"],["legal","Legal"],["analytics","Analytics"],["security","Security"],["fystack","Fystack"]];
  var tab = "overview";
  function renderGate(){
    root.innerHTML = '<div style="max-width:520px;margin:40px auto;padding:24px;background:#0B1220;border:1px solid #1E293B;border-radius:16px;color:#fff;font-family:system-ui;">'
      + '<h1 style="margin:0 0 8px;font-size:22px;">Cape Oreo — Owner Portal</h1>'
      + '<p style="opacity:.75;font-size:13px;margin:0 0 16px;">Sign in with your owner passcode and authenticator code. Your session is held in a Secure, HttpOnly browser cookie.</p>'
      + '<label style="display:block;font-size:13px;margin-bottom:6px;">Owner passcode</label>'
      + '<input id="co-owner-pass" type="password" autocomplete="current-password" style="width:100%;padding:12px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;">'
      + '<label style="display:block;font-size:13px;margin:12px 0 6px;">Authenticator code</label>'
      + '<input id="co-owner-otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code (after setup)" style="width:100%;padding:12px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;">'
      + '<button id="co-owner-go" style="margin-top:12px;width:100%;padding:12px;border:0;border-radius:999px;background:linear-gradient(135deg,#FFD700,#FF2E93);color:#020617;font-weight:800;cursor:pointer;">Unlock Owner Portal</button>'
      + '<div id="co-owner-mfa-setup" hidden style="margin-top:14px;padding:14px;border:1px solid #334155;border-radius:12px;background:#111827;"></div>'
      + '<p id="co-owner-err" style="color:#FCA5A5;font-size:13px;min-height:18px;"></p>'
      + '<p style="font-size:12px;opacity:.6;"><a href="/" style="color:#00E5FF;">← Back to main site</a> &nbsp;•&nbsp; Private portal; never share authenticator codes with support.</p></div>';
    var pendingOwnerHash = "";
    var errorNode = document.getElementById("co-owner-err");
    var setupNode = document.getElementById("co-owner-mfa-setup");

    async function enableMfa(){
      var code = (document.getElementById("co-owner-setup-otp").value || "").trim();
      if(!/^\d{6}$/.test(code)){
        errorNode.textContent = "Enter the current 6-digit code from your authenticator app.";
        return;
      }
      try{
        var result = await api("/api/owner/mfa/enable", {method:"POST", body:{ownerHash:pendingOwnerHash, otp:code, scope:"owner"}});
        if(!result.ok) throw new Error(result.error || "MFA could not be enabled.");
        renderShell();
      }catch(e){ errorNode.textContent = e.message; }
    }

    async function beginMfaSetup(ownerHash){
      errorNode.textContent = "Preparing secure authenticator setup…";
      var setup = await api("/api/owner/mfa/setup", {method:"POST", body:{ownerHash:ownerHash}});
      setupNode.hidden = false;
      document.getElementById("co-owner-pass").value = "";
      setupNode.innerHTML = '<b style="display:block;margin-bottom:8px;">One-time authenticator setup</b>'
        + '<p style="font-size:13px;margin:0 0 10px;">In your authenticator app, add an account manually using this key. Keep it private.</p>'
        + '<div style="font-family:ui-monospace,monospace;overflow-wrap:anywhere;padding:10px;background:#020617;border-radius:8px;margin-bottom:10px;">'+esc(setup.secret)+'</div>'
        + '<p style="font-size:12px;opacity:.7;margin:0 0 10px;">Account: Cape Oreo Investing · Time-based code · 6 digits · 30 seconds</p>'
        + '<label style="display:block;font-size:13px;margin-bottom:6px;">Enter the code shown by your authenticator app</label>'
        + '<input id="co-owner-setup-otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" style="width:100%;padding:12px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;">'
        + '<button id="co-owner-mfa-enable" style="margin-top:10px;width:100%;padding:11px;border:0;border-radius:999px;background:#00E5FF;color:#020617;font-weight:800;">Enable MFA &amp; unlock</button>';
      document.getElementById("co-owner-mfa-enable").onclick = enableMfa;
      errorNode.textContent = "Authenticator setup is ready. Complete verification to unlock the portal.";
    }

    document.getElementById("co-owner-go").onclick = async function(){
      var pass = document.getElementById("co-owner-pass").value || "";
      var otp = (document.getElementById("co-owner-otp").value || "").trim();
      if(!pass){ errorNode.textContent = "Enter your owner passcode."; return; }
      errorNode.textContent = "Checking owner access…";
      try{
        await wakeBackend();
        pendingOwnerHash = await sha256Hex(pass);
        var result = await api("/api/owner/verify", {
          method:"POST",
          body:{ownerHash:pendingOwnerHash, otp:otp, scope:"owner"},
          timeoutMs:30000
        });
        if(!result.ok) throw new Error("Owner authentication failed. Please try again.");
        document.getElementById("co-owner-pass").value = "";
        document.getElementById("co-owner-otp").value = "";
        renderShell();
      }catch(e){
        if(e.code === "MFA_SETUP_REQUIRED"){
          try{ await beginMfaSetup(pendingOwnerHash); }catch(setupError){ errorNode.textContent = setupError.message; }
          return;
        }
        if(e.code === "MFA_REQUIRED"){
          errorNode.textContent = "Enter the current 6-digit code from your authenticator app.";
          document.getElementById("co-owner-otp").value = "";
          document.getElementById("co-owner-otp").focus();
          return;
        }
        errorNode.textContent = e.message;
      }
    };
    document.getElementById("co-owner-pass").addEventListener("keydown", function(e){ if(e.key==="Enter") document.getElementById("co-owner-go").click(); });
    document.getElementById("co-owner-otp").addEventListener("keydown", function(e){ if(e.key==="Enter") document.getElementById("co-owner-go").click(); });
  }
  function renderShell(){
    root.innerHTML = '<div style="max-width:1080px;margin:0 auto;padding:20px;color:#fff;font-family:system-ui;">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;"><h1 style="margin:0;font-size:22px;">Owner Portal</h1>'
      + '<div><button id="co-owner-lock" style="padding:8px 14px;border-radius:999px;border:1px solid #334155;background:#0B1220;color:#fff;cursor:pointer;">Lock</button> <a href="/" style="color:#00E5FF;font-size:13px;">← Main site</a></div></div>'
      + '<div id="co-owner-tabs" style="display:flex;gap:8px;flex-wrap:wrap;margin:16px 0;"></div>'
      + '<div id="co-owner-body" style="background:#0B1220;border:1px solid #1E293B;border-radius:16px;padding:18px;"></div></div>';
    document.getElementById("co-owner-lock").onclick = async function(){
      try{ await api("/api/owner/logout", {method:"POST", body:{scope:"owner"}}); }catch(e){}
      renderGate();
    };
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
  function confirmPermanentUserDeletion(email){
    return new Promise(function(resolve){
      var previous = document.activeElement;
      var overlay = document.createElement("div");
      var panel = document.createElement("section");
      var title = document.createElement("h2");
      var description = document.createElement("p");
      var form = document.createElement("form");
      var label = document.createElement("label");
      var input = document.createElement("input");
      var status = document.createElement("p");
      var actions = document.createElement("div");
      var cancel = document.createElement("button");
      var remove = document.createElement("button");
      var finished = false;
      overlay.style.cssText = "position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(2,6,23,.86);backdrop-filter:blur(8px);";
      panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-labelledby","co-user-delete-title");panel.setAttribute("tabindex","-1");
      panel.style.cssText = "width:100%;max-width:520px;max-height:90dvh;overflow:auto;box-sizing:border-box;padding:24px;border:1px solid rgba(248,113,113,.5);border-radius:18px;background:#0B1220;color:#fff;box-shadow:0 24px 70px rgba(0,0,0,.6);";
      title.id = "co-user-delete-title";title.textContent = "Permanently delete account";title.style.cssText = "margin:0;font-size:23px;font-weight:800;";
      description.textContent = "This permanently removes the account, ledger entries, deposit and withdrawal records, support tickets, verification records and associated account data. This action cannot be undone.";
      description.style.cssText = "margin:12px 0 18px;color:#CBD5E1;line-height:1.65;font-size:14px;";
      label.htmlFor = "co-user-delete-confirm";label.textContent = "Type the account email to confirm";
      label.style.cssText = "display:block;margin-bottom:7px;font-size:14px;font-weight:700;";
      input.id = "co-user-delete-confirm";input.type = "text";input.autocomplete = "off";input.spellcheck = false;input.required = true;input.style.cssText = "width:100%;box-sizing:border-box;padding:13px 14px;border:1px solid #475569;border-radius:10px;background:#111C2E;color:#fff;font:inherit;";
      status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.style.cssText = "min-height:20px;margin:9px 0 0;color:#FCA5A5;font-size:13px;";
      actions.style.cssText = "display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:20px;";
      cancel.type = "button";cancel.textContent = "Cancel";cancel.style.cssText = "min-height:42px;padding:10px 16px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:#263449;color:#fff;font-weight:700;cursor:pointer;";
      remove.type = "submit";remove.textContent = "Delete account permanently";remove.disabled = true;remove.style.cssText = "min-height:42px;padding:10px 16px;border:0;border-radius:999px;background:#B91C1C;color:#fff;font-weight:800;cursor:pointer;opacity:.45;";
      function finish(confirmed){
        if(finished)return;finished=true;document.removeEventListener("keydown",onKey);overlay.remove();
        if(previous&&typeof previous.focus==="function")try{previous.focus();}catch(e){}
        resolve(confirmed);
      }
      function onKey(event){
        if(event.key==="Escape"){event.preventDefault();finish(false);return;}
        if(event.key==="Tab"){
          var controls=[input,cancel,remove],current=controls.indexOf(document.activeElement);
          if(event.shiftKey&&(current===0||current===-1)){event.preventDefault();remove.focus();}
          else if(!event.shiftKey&&current===controls.length-1){event.preventDefault();input.focus();}
        }
      }
      function validate(){
        var matches=input.value.trim().toLowerCase()===String(email).trim().toLowerCase();
        remove.disabled=!matches;remove.style.opacity=matches?"1":".45";
        status.textContent=matches?"Email matches. Confirm only if you intend to permanently delete this account.":"Enter the exact account email shown below.";
        status.style.color=matches?"#FDE68A":"#FCA5A5";
      }
      form.addEventListener("submit",function(event){event.preventDefault();if(input.value.trim().toLowerCase()!==String(email).trim().toLowerCase()){validate();input.focus();return;}finish(true);});
      input.addEventListener("input",validate);
      cancel.addEventListener("click",function(){finish(false);});
      overlay.addEventListener("click",function(event){if(event.target===overlay)finish(false);});
      actions.appendChild(cancel);actions.appendChild(remove);
      form.appendChild(label);form.appendChild(input);form.appendChild(status);form.appendChild(actions);
      panel.appendChild(title);panel.appendChild(description);
      var account=document.createElement("p");account.textContent=String(email);account.style.cssText="margin:0 0 16px;padding:11px 13px;border-radius:9px;background:#020617;border:1px solid #334155;color:#FCA5A5;font-weight:700;overflow-wrap:anywhere;";
      panel.appendChild(account);panel.appendChild(form);overlay.appendChild(panel);document.body.appendChild(overlay);
      document.addEventListener("keydown",onKey);input.focus();
    });
  }
  async function renderTab(){
    var body = document.getElementById("co-owner-body");
    if(!body) return;
    body.innerHTML = '<p style="opacity:.7;">Loading…</p>';
    try{
      if(tab==="overview"){
        var o = await api("/api/admin/overview");
        var ov = o.overview || {};
        body.innerHTML = card("<b>Overview</b><br>Users: " + ov.users + " • Pending users: " + ov.pending_users + " • Total deposits credited: " + money(ov.total_deposits_credited) + " • Pending withdrawals: " + ov.pending_withdrawals + " • Open tickets: " + ov.open_tickets)
          + card("<b>Quick checks</b><br><a href='#' id='co-ov-health' style='color:#00E5FF;'>Check /api/health</a> &nbsp;•&nbsp; <a href='#' id='co-ov-config' style='color:#00E5FF;'>Check /api/config</a><div id='co-ov-out' style='font-size:12px;opacity:.8;margin-top:8px;'></div>");
        document.getElementById("co-ov-health").onclick = async function(e){ e.preventDefault(); try{ var h = await api("/api/health"); document.getElementById("co-ov-out").textContent = "Health: " + JSON.stringify(h); }catch(err){ document.getElementById("co-ov-out").textContent = err.message; } };
        document.getElementById("co-ov-config").onclick = async function(e){ e.preventDefault(); try{ var c = await api("/api/config"); document.getElementById("co-ov-out").textContent = "Config: plans " + (c.plans||[]).length + ", legal " + (c.legal||[]).length; }catch(err){ document.getElementById("co-ov-out").textContent = err.message; } };
      } else if(tab==="users"){
        body.innerHTML = '<div style="display:grid;grid-template-columns:minmax(180px,1fr) minmax(170px,220px) auto auto;gap:9px;align-items:end;margin-bottom:12px;">'
          + '<label style="display:block;font-size:12px;color:#CBD5E1;">Search accounts<input id="co-u-q" type="search" placeholder="Name or email" style="display:block;width:100%;margin-top:5px;padding:11px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;"></label>'
          + '<label style="display:block;font-size:12px;color:#CBD5E1;">Account status<select id="co-u-status" style="display:block;width:100%;margin-top:5px;padding:11px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;"><option value="">All statuses</option><option value="Success">Active</option><option value="Deactivated">Deactivated</option><option value="Pending">Pending</option><option value="Rejected">Rejected</option></select></label>'
          + btn("co-u-go","Search") + btn("co-u-exp","Export CSV") + '</div>'
          + '<p id="co-u-feedback" role="status" aria-live="polite" style="min-height:20px;font-size:13px;color:#A5F3FC;margin:8px 0;"></p>'
          + '<p id="co-u-summary" style="font-size:12px;color:#94A3B8;margin:0 0 8px;"></p><div id="co-u-out"></div>'
          + card('<b>Adjust account ledger</b><p style="font-size:13px;opacity:.8;">Creates an audited ledger entry. Use a credit only for a verified settlement or correction supported by records. Profit and loss entries must be supported by the relevant account statement. Use a negative amount for a correction.</p>'
          + '<input id="co-adj-email" placeholder="User email" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<select id="co-adj-type" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;"><option value="admin_credit">Credit (ledger deposit entry)</option><option value="admin_pnl">P&amp;L (profit or loss entry)</option></select>'
          + '<input id="co-adj-amt" type="number" step="0.01" placeholder="Amount" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:8px;">'
          + '<input id="co-adj-note" placeholder="Reason / audit note (recommended)" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#020617;color:#fff;box-sizing:border-box;margin-bottom:10px;">'
          + btn("co-adj-go","Apply ledger adjustment") + '<div id="co-adj-out" role="status" aria-live="polite" style="font-size:12px;opacity:.85;margin-top:8px;"></div>');
        var loadUsers = async function(){
          var q = document.getElementById("co-u-q").value || "";
          var st = document.getElementById("co-u-status").value || "";
          var j = await api("/api/admin/users?q=" + encodeURIComponent(q) + "&status=" + encodeURIComponent(st));
          var users = Array.isArray(j.users) ? j.users : [];
          var summary = document.getElementById("co-u-summary");
          summary.textContent = String(j.count != null ? j.count : users.length) + " matching account records. The list is limited to the 200 most recent matches.";
          var rows = users.map(function(u){
            var email = String(u.email||"");
            var bal = (u.balances && u.balances.total != null) ? money(u.balances.total) : "—";
            var active = u.status === "Success";
            var targetStatus = active ? "Deactivated" : "Success";
            var actionLabel = active ? "Deactivate" : "Set active";
            var actionStyle = active ? "background:#7F1D1D;color:#FEE2E2;" : "background:#166534;color:#DCFCE7;";
            var act = '<button class="co-u-status" data-email="' + esc(email) + '" data-status="' + targetStatus + '" style="padding:7px 10px;border:1px solid #475569;border-radius:999px;font-weight:700;cursor:pointer;' + actionStyle + '">' + actionLabel + '</button> '
              + '<button class="co-u-delete" data-email="' + esc(email) + '" style="padding:7px 10px;border:1px solid #7F1D1D;border-radius:999px;background:#2B1115;color:#FCA5A5;font-weight:700;cursor:pointer;">Delete</button>';
            var verified = u.email_verified ? '<span style="color:#86EFAC;font-weight:700;">Verified</span>' : '<span style="color:#FBBF24;font-weight:700;">Unverified</span>';
            return "<tr><td>" + esc(email) + "</td><td>" + esc(u.name||"") + "</td><td>" + esc(u.plan||"") + "</td><td>" + esc(u.status||"") + "</td><td>" + verified + "</td><td>" + bal + "</td><td>" + esc(u.created_at||"") + "</td><td style='white-space:nowrap;'>" + act + "</td></tr>";
          }).join("");
          var out = document.getElementById("co-u-out");
          if(!users.length){out.innerHTML = '<div style="padding:20px;border:1px solid #243247;border-radius:12px;color:#CBD5E1;">No accounts match this search.</div>';return;}
          out.innerHTML = '<div style="overflow-x:auto;border:1px solid #243247;border-radius:12px;"><table style="width:100%;min-width:980px;border-collapse:collapse;font-size:13px;"><thead><tr><th align="left">Email</th><th align="left">Name</th><th align="left">Plan</th><th align="left">Status</th><th align="left">Email verification</th><th align="left">Ledger balance</th><th align="left">Registered</th><th align="left">Account controls</th></tr></thead><tbody>' + rows + '</tbody></table></div><p style="font-size:12px;color:#94A3B8;margin-top:10px;">Password hashes are never returned. Account balances are calculated from ledger records. Status changes revoke existing user sessions; email verification is still required before sign-in.</p>';
          out.querySelectorAll(".co-u-status").forEach(function(button){
            button.onclick = async function(){
              var email = button.dataset.email || "", next = button.dataset.status || "";
              var feedback = document.getElementById("co-u-feedback");
              button.disabled = true;button.textContent = "Saving…";
              try{
                await api("/api/registration/status",{method:"POST",body:ownerBody({email:email,status:next})});
                feedback.textContent = email + " is now " + (next === "Success" ? "active" : "deactivated") + ". Existing sessions have been revoked.";
                await loadUsers();
              }catch(e){
                feedback.textContent = e.message || "Account status could not be changed.";
                button.disabled = false;button.textContent = next === "Success" ? "Set active" : "Deactivate";
              }
            };
          });
          out.querySelectorAll(".co-u-delete").forEach(function(button){
            button.onclick = async function(){
              var email = button.dataset.email || "";
              if(!await confirmPermanentUserDeletion(email))return;
              var feedback = document.getElementById("co-u-feedback");
              button.disabled = true;button.textContent = "Deleting…";
              try{
                await api("/api/admin/account/delete",{method:"POST",body:ownerBody({email:email,confirmEmail:email})});
                feedback.textContent = "The account and associated records for " + email + " were permanently deleted.";
                await loadUsers();
              }catch(e){
                feedback.textContent = e.message || "The account could not be deleted.";
                button.disabled = false;button.textContent = "Delete";
              }
            };
          });
        };
        var runUserSearch = function(){loadUsers().catch(function(e){var out=document.getElementById("co-u-out");if(out)out.textContent=e.message;});};
        document.getElementById("co-u-go").onclick = runUserSearch;
        document.getElementById("co-u-q").addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();runUserSearch();}});
        document.getElementById("co-u-status").onchange = runUserSearch;
        document.getElementById("co-u-exp").onclick = async function(){
          try{
            var j = await api("/api/admin/export?kind=users");
            var blob = new Blob([j.csv||""], {type:"text/csv"});
            var a = document.createElement("a"), url = URL.createObjectURL(blob);
            a.href = url;a.download = "users.csv";a.click();
            setTimeout(function(){URL.revokeObjectURL(url);},1000);
          }catch(e){document.getElementById("co-u-feedback").textContent=e.message;}
        };
        document.getElementById("co-adj-go").onclick = async function(){
          var em = (document.getElementById("co-adj-email").value||"").trim().toLowerCase();
          var tp = document.getElementById("co-adj-type").value;
          var amt = parseFloat(document.getElementById("co-adj-amt").value);
          var nt = document.getElementById("co-adj-note").value||"Owner balance adjustment";
          var out = document.getElementById("co-adj-out");
          if(!em || !/\S+@\S+\.\S+/.test(em)){out.textContent="Enter a valid user email.";return;}
          if(!isFinite(amt)||amt===0){out.textContent="Enter a non-zero amount.";return;}
          out.textContent="Applying ledger entry…";
          try{
            var j=await api("/api/admin/adjust",{method:"POST",body:ownerBody({email:em,type:tp,amount:amt,note:nt})});
            var nb=j.balances||{};
            out.textContent="Applied. New total: "+money(nb.total||0)+" • Available: "+money(nb.available||0)+" • Deposits: "+money(nb.deposits||0)+" • P&L: "+money(nb.pnl||0);
            await loadUsers();
          }catch(e){out.textContent=e.message;}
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
        body.innerHTML = card(`<b>Deposit addresses are managed by Fystack</b><p style="font-size:13px;opacity:.85;margin-top:8px;">Manual deposit-address editing has been removed. Customer deposit addresses are retrieved directly from the authenticated Fystack Production API for the customer's verified Hyper wallet. They are not stored in website settings or editable here.</p><p style="font-size:13px;opacity:.85;margin-top:8px;">Use the Fystack section to inspect wallet ownership and provisioning status. Do not copy an address into website settings, the Visual Editor, or a manual wallet record.</p>`);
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
          + "<b>Historical payout receipts already published</b><p style='font-size:13px;margin:6px 0 12px;color:#CBD5E1;'>The nine individually listed receipts from the saved legacy source are already in this payout history. They remain classified as historical receipts, not owner-verified payouts, and do not increase the verified payout total.</p>"
          + "<b>Add a historical payout receipt</b><p style='font-size:13px;margin:6px 0 12px;color:#CBD5E1;'>This creates a public historical receipt reference, not an owner-verified payout. Only publish records with a source receipt and matching transaction reference.</p>"
          + "<label style='display:block;font-size:12px;margin:8px 0 4px;'>Amount (USDT)</label><input id='co-hist-receipt-amount' type='number' min='0.01' step='0.01' placeholder='Amount in USDT' style='width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;'>"
          + "<label style='display:block;font-size:12px;margin:10px 0 4px;'>Transaction hash</label><input id='co-hist-receipt-hash' type='text' autocomplete='off' placeholder='Full transaction hash' style='width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;'>"
          + "<label style='display:block;font-size:12px;margin:10px 0 4px;'>HTTPS receipt / explorer URL</label><input id='co-hist-receipt-url' type='url' placeholder='https://…' style='width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#020617;color:#fff;'>"
          + "<button id='co-hist-receipt-add' style='margin-top:12px;padding:10px 16px;border:0;border-radius:999px;background:#FFD700;color:#020617;font-weight:800;cursor:pointer;'>Publish historical receipt</button><p id='co-hist-receipt-out' role='status' style='font-size:13px;margin:8px 0 0;color:#CBD5E1;'></p></div>"
          + "<p style='font-size:13px;opacity:.8;'>Owner-verified payouts: " + usdt(p.verified_total||p.total||0) + " • " + (p.verified_count!=null?p.verified_count:(p.count||0)) + " records. Historical receipt value: " + usdt(p.historical_receipt_total||0) + " • " + (p.historical_receipt_count||0) + " receipts (not owner verified).</p>" + rows;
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
        body.innerHTML = card("<b>Analytics — Anonymous, cookie-free, no PII</b><br>Total events: " + esc(a.total_events||0) + "<br>By event: " + esc(JSON.stringify(a.by_event||[])) + "<br>By page: " + esc(JSON.stringify(a.by_page||[])));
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
      } else if(tab==="welcome-email"){
        var welcomeSettings = await api("/api/owner/welcome-email");
        var activeTemplate = welcomeSettings.template_id || "future-capital";
        var styleCards = WELCOME_EMAIL_STYLES.map(function(style){
          var active = welcomeSettings.active && activeTemplate === style.id;
          return "<article style='display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid " + (active ? style.accent : "#334155") + ";border-radius:14px;background:#101B2B;min-width:0;'>"
            + "<div style='height:8px;border-radius:8px;background:" + style.accent + ";'></div>"
            + "<div style='font-weight:800;font-size:16px;'>" + esc(style.name) + (active ? " <span style='font-size:11px;color:#86EFAC;'>(ACTIVE)</span>" : "") + "</div>"
            + "<p style='font-size:13px;line-height:1.55;color:#CBD5E1;margin:0;flex:1;'>" + esc(style.description) + "</p>"
            + "<div style='display:flex;gap:8px;flex-wrap:wrap;'>"
            + "<button type='button' class='co-welcome-preview' data-template='" + esc(style.id) + "' style='padding:9px 13px;border:1px solid #64748B;border-radius:999px;background:#0B1220;color:#fff;font-weight:700;cursor:pointer;'>Preview</button>"
            + "<button type='button' class='co-welcome-activate' data-template='" + esc(style.id) + "' " + (active ? "disabled" : "") + " style='padding:9px 13px;border:0;border-radius:999px;background:" + (active ? "#166534" : "#D8B66A") + ";color:" + (active ? "#DCFCE7" : "#101A29") + ";font-weight:800;cursor:" + (active ? "default" : "pointer") + ";opacity:" + (active ? ".9" : "1") + ";'>" + (active ? "Active" : "Activate") + "</button>"
            + "</div></article>";
        }).join("");
        body.innerHTML = "<h3 style='margin-top:0;'>Welcome to Cape Oreo Investing</h3>"
          + card("<b>First sign-in welcome email</b><p style='margin:7px 0 0;color:#CBD5E1;font-size:13px;line-height:1.6;'>Choose one of the four designs below. The selected welcome email is sent once after a new user verifies their email address and completes their first successful sign-in. The separate account-verification email is sent immediately after registration and remains unchanged.</p><p style='margin:10px 0 0;font-size:13px;color:" + (welcomeSettings.active ? "#86EFAC" : "#FBBF24") + ";font-weight:700;'>" + (welcomeSettings.active ? "Welcome email is active: " + esc((WELCOME_EMAIL_STYLES.find(function(x){return x.id===activeTemplate;})||{}).name || activeTemplate) : "Welcome email is currently inactive. New users will not receive it after their first verified sign-in until a style is activated.") + "</p>" + (welcomeSettings.active ? "<button id='co-welcome-deactivate' type='button' style='margin-top:12px;padding:9px 14px;border:1px solid #FCA5A5;border-radius:999px;background:transparent;color:#FCA5A5;font-weight:700;cursor:pointer;'>Deactivate welcome email</button>" : ""))
          + "<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin:14px 0;'>" + styleCards + "</div>"
          + card("<b id='co-welcome-preview-title'>Email preview</b><p id='co-welcome-subject' style='margin:7px 0 12px;color:#CBD5E1;font-size:12px;'></p><div id='co-welcome-preview-frame' style='width:100%;height:570px;overflow:hidden;border:1px solid #334155;border-radius:12px;background:#E9EEF5;'><iframe id='co-welcome-frame' title='Welcome email design preview' sandbox='' style='display:block;width:100%;height:100%;border:0;background:transparent;'></iframe></div><p id='co-welcome-status' role='status' aria-live='polite' style='margin:10px 0 0;font-size:13px;color:#A5F3FC;'></p>");
        async function loadWelcomePreview(templateId){
          var statusNode = document.getElementById("co-welcome-status");
          var frame = document.getElementById("co-welcome-frame");
          statusNode.textContent = "Loading email preview…";
          try{
            var preview = await api("/api/owner/welcome-email/preview?template_id=" + encodeURIComponent(templateId));
            document.getElementById("co-welcome-subject").textContent = "Subject: " + preview.subject;
            frame.srcdoc = preview.html;
            statusNode.textContent = "Previewing " + ((WELCOME_EMAIL_STYLES.find(function(x){return x.id===templateId;})||{}).name || templateId) + ".";
          }catch(e){ statusNode.textContent = e.message; }
        }
        document.querySelectorAll(".co-welcome-preview").forEach(function(button){
          button.onclick = function(){ loadWelcomePreview(button.getAttribute("data-template")); };
        });
        var deactivateButton = document.getElementById("co-welcome-deactivate");
        if(deactivateButton){
          deactivateButton.onclick = async function(){
            var statusNode = document.getElementById("co-welcome-status");
            deactivateButton.disabled = true; deactivateButton.textContent = "Deactivating…";
            try{
              var saved = await api("/api/owner/welcome-email", {method:"POST", body:ownerBody({template_id:activeTemplate,active:false})});
              statusNode.textContent = saved.message || "Welcome emails deactivated.";
              statusNode.style.color = "#86EFAC";
              await renderTab();
            }catch(e){
              deactivateButton.disabled = false; deactivateButton.textContent = "Deactivate welcome email";
              statusNode.textContent = e.message; statusNode.style.color = "#FCA5A5";
            }
          };
        }
        document.querySelectorAll(".co-welcome-activate").forEach(function(button){
          button.onclick = async function(){
            var templateId = button.getAttribute("data-template");
            var statusNode = document.getElementById("co-welcome-status");
            button.disabled = true; button.textContent = "Activating…";
            try{
              var saved = await api("/api/owner/welcome-email", {method:"POST", body:ownerBody({template_id:templateId,active:true})});
              statusNode.textContent = saved.message || "Welcome email activated.";
              statusNode.style.color = "#86EFAC";
              await renderTab();
              await loadWelcomePreview(templateId);
            }catch(e){
              button.disabled = false; button.textContent = "Activate";
              statusNode.textContent = e.message; statusNode.style.color = "#FCA5A5";
            }
          };
        });
        await loadWelcomePreview(activeTemplate);
      } else if(tab==="fystack"){
        body.innerHTML = card("<b>Fystack Production diagnostics</b><p style='font-size:13px;opacity:.82;'>Read-only checks of Production API access, Bitcoin Mainnet catalog, webhook-key match, wallet inventory, webhook inbox and transaction-read permission. These checks do not move funds, credit balances, sign transactions or enable money movement.</p>" + btn("co-fy-run","Run read-only checks") + "<div id='co-fy-out' role='status' aria-live='polite' style='font-size:13px;margin-top:14px;white-space:pre-wrap;overflow-wrap:anywhere;'></div>")
          + card("<b>Existing MPC treasury wallet</b><p style='font-size:13px;opacity:.82;'>The existing MPC / general wallet is retained as the treasury vault. It is not assigned to an individual customer and will not be replaced.</p>" + btn("co-fy-wallets","Refresh wallet inventory") + "<div id='co-fy-wallet-list' style='font-size:13px;margin-top:12px;white-space:pre-wrap;overflow-wrap:anywhere;'></div>")
          + card("<b>Create a customer Hyper deposit wallet</b><p style='font-size:13px;opacity:.82;'>Creates one dedicated Fystack Hyper (standard / user) wallet for an existing email-verified Cape Oreo customer, then records its Bitcoin Mainnet address against that customer. Repeat requests reuse the same provisioning record. The treasury MPC wallet remains unchanged.</p><label style='display:block;margin:8px 0 4px;'>Verified customer email</label><input id='co-fy-customer-email' type='email' autocomplete='off' placeholder='customer@example.com' style='width:100%;box-sizing:border-box;padding:10px;border-radius:8px;background:#020617;color:#fff;border:1px solid #475569;'><label style='display:block;margin:8px 0 4px;'>Customer's own active referral code</label>" + btn("co-fy-referral-load","Load customer referral code") + "<input id='co-fy-customer-referral' type='text' readonly autocomplete='off' placeholder='Load code using the customer email above' style='width:100%;box-sizing:border-box;padding:10px;border-radius:8px;background:#020617;color:#fff;border:1px solid #475569;'><div id='co-fy-referral-status' style='font-size:12px;margin-top:6px;opacity:.8;'>Use the customer's own code, not the inviter's code. This matches the Cape Oreo account; it is not an identity document or referral reward.</div><label style='display:flex;gap:8px;align-items:flex-start;margin:12px 0;font-size:13px;'><input id='co-fy-customer-confirmed' type='checkbox' style='margin-top:3px;'><span>I confirm this is the customer's own referral code and I have verified the customer relationship with this Cape Oreo account.</span></label>" + btn("co-fy-provision","Create customer Hyper wallet") + "<div id='co-fy-provision-out' role='status' aria-live='polite' style='font-size:13px;margin-top:10px;white-space:pre-wrap;overflow-wrap:anywhere;'></div><p style='font-size:12px;opacity:.72;margin-bottom:0;'>After provisioning, the verified customer can open Deposit Addresses. The dashboard refreshes the assets Fystack currently whitelists on supported healthy mainnets for that Hyper wallet, including BTC, ETH and supported tokens on other chains. Confirmed deposits are credited to the matching asset ledger only after provider confirmation and exact wallet, network and address matching. Bitcoin withdrawals require Cape Oreo review and Fystack signer approval. Automatic treasury consolidation uses the configured Fystack sweep task.</p>")
          + card("<b>Bitcoin withdrawal queue</b><p style='font-size:13px;opacity:.82;'>Review customer Bitcoin withdrawal requests. Approving a request submits it once to Fystack using its saved idempotency key. Fystack workspace signers must approve before any Bitcoin Mainnet broadcast.</p>" + btn("co-fy-wd-load","Load Bitcoin withdrawals") + "<div id='co-fy-wd-list' style='font-size:13px;margin-top:12px;white-space:pre-wrap;overflow-wrap:anywhere;'></div>")
          + card("<b>Production safety</b><p style='font-size:13px;opacity:.82;margin-bottom:0;'>Bitcoin withdrawals are submitted through Fystack's maker-checker approval flow. The provider's signer threshold remains required before on-chain broadcast. Hyper receiving and confirmed deposit settlement use separate server-side switches; customer addresses are shown only for whitelisted assets on healthy mainnets.</p>");
        async function fystackCheck(path){
          try{
            return await api(path,{allowErrorResponses:true,timeoutMs:30000});
          }catch(err){
            return {httpStatus:0,data:{error:err && err.message ? err.message : "Request failed"}};
          }
        }
        function line(label,good,detail){
          return "<div style='padding:10px 0;border-bottom:1px solid #243247;'><b style='color:"+(good?"#86EFAC":"#FCA5A5")+";'>"+(good?"PASS":"BLOCKED")+"</b> &nbsp; <b>"+esc(label)+"</b><div style='opacity:.82;margin-top:3px;'>"+esc(detail)+"</div></div>";
        }
        document.getElementById("co-fy-wallets").onclick = async function(){
          var button=document.getElementById("co-fy-wallets");
          var target=document.getElementById("co-fy-wallet-list");
          button.disabled=true;
          button.textContent="Loading inventory…";
          target.textContent="Reading existing provider wallet inventory. No wallet will be created or changed.";
          try{
            var inventory=await api("/api/owner/fystack/wallets?limit=100&offset=0");
            var items=Array.isArray(inventory.wallets)?inventory.wallets:[];
            if(!items.length){target.textContent="No provider wallets were returned.";return;}
            target.innerHTML=items.map(function(item){
              var detail=[
                "Wallet ID: "+(item.wallet_id||"not supplied"),
                "Provider user ID: "+(item.user_id||"not supplied"),
                "Principal ID: "+(item.principal_id||"not supplied"),
                "Wallet type: "+(item.wallet_type||"not supplied"),
                "Purpose: "+(item.wallet_purpose||"not supplied"),
                "Role: "+(item.wallet_role||"other"),
                "Ownership: "+(item.ownership_status||"unbound")
              ].join("\n");
              var roleLabel=item.wallet_role==="treasury"?"TREASURY VAULT":item.wallet_role==="customer_hyper_deposit"?"CUSTOMER HYPER DEPOSIT":"OTHER";
              return "<div style='padding:10px;border:1px solid #334155;border-radius:10px;margin:8px 0;'><b>"+esc(roleLabel)+" · "+esc(item.wallet_type||"Provider wallet")+"</b><pre style='font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0;'>"+esc(detail)+"</pre></div>";
            }).join("");
          }catch(err){target.textContent=err.message||"Wallet inventory could not be loaded.";}
          finally{button.disabled=false;button.textContent="Refresh existing wallet inventory";}
        };
        document.getElementById("co-fy-referral-load").onclick = async function(){
          var button=document.getElementById("co-fy-referral-load");
          var email=(document.getElementById("co-fy-customer-email").value||"").trim().toLowerCase();
          var field=document.getElementById("co-fy-customer-referral");
          var status=document.getElementById("co-fy-referral-status");
          if(!email){
            status.style.color="#FCA5A5";
            status.textContent="Enter the customer's email first.";
            return;
          }
          button.disabled=true;
          button.textContent="Loading code…";
          field.value="";
          field.dataset.customerEmail="";
          status.style.color="#CBD5E1";
          status.textContent="Checking the customer's own referral code against the active, email-verified Cape Oreo account.";
          try{
            var result=await api("/api/owner/fystack/customer-referral-code?email="+encodeURIComponent(email));
            field.value=result.customer_referral_code||"";
            field.dataset.customerEmail=email;
            status.style.color="#86EFAC";
            status.textContent="Active account referral code confirmed for "+email+". This code matches the customer's own account; referral rewards remain inactive.";
          }catch(err){
            status.style.color="#FCA5A5";
            status.textContent=err.message||"The customer's active referral code could not be loaded.";
          }finally{
            button.disabled=false;
            button.textContent="Load customer referral code";
          }
        };
        document.getElementById("co-fy-customer-email").oninput=function(){
          var field=document.getElementById("co-fy-customer-referral");
          var status=document.getElementById("co-fy-referral-status");
          field.value="";
          field.dataset.customerEmail="";
          status.style.color="";
          status.textContent="Email changed. Load the customer's own referral code again.";
        };
        document.getElementById("co-fy-provision").onclick = async function(){
          var button=document.getElementById("co-fy-provision");
          var out=document.getElementById("co-fy-provision-out");
          var email=(document.getElementById("co-fy-customer-email").value||"").trim().toLowerCase();
          var referralCode=(document.getElementById("co-fy-customer-referral").value||"").trim().toUpperCase();
          var referralEmail=document.getElementById("co-fy-customer-referral").dataset.customerEmail||"";
          var confirmed=document.getElementById("co-fy-customer-confirmed").checked;
          if(!email||!referralCode||referralEmail!==email||!confirmed){
            out.style.color="#FCA5A5";
            out.textContent="Load the customer's own active referral code for this exact email and confirm the customer relationship.";
            return;
          }
          if(!confirm("Create or resume this customer's dedicated Fystack Hyper wallet and Bitcoin Mainnet deposit address? The existing MPC treasury wallet and configured sweep task will remain unchanged. No funds move during provisioning. Once the wallet is assigned, the customer's dashboard can refresh all Fystack-whitelisted assets and addresses for supported healthy mainnets."))return;
          button.disabled=true;
          button.textContent="Provisioning customer wallet…";
          out.style.color="#CBD5E1";
          out.textContent="Checking the verified customer, Fystack Mainnet configuration and any previous wallet request. Duplicate wallet creation is prevented.";
          try{
            var result=await api("/api/owner/fystack/bitcoin-wallets/provision",{method:"POST",timeoutMs:60000,body:{
              customer_email:email,
              customer_referral_code:referralCode,
              customer_relationship_confirmed:true
            }});
            if(result.status==="creating"){
              out.textContent=result.message||"Fystack is finishing wallet creation. Refresh and retry shortly; the same provisioning record will be reused.";
            }else{
              out.style.color="#86EFAC";
              out.textContent="Customer Hyper wallet is ready.\nCustomer: "+(result.customer_email||email)+"\nWallet ID: "+(result.provider_wallet_id||"stored")+"\nBitcoin Mainnet address: "+(result.address||"stored")+"\nOwnership: "+(result.ownership_status||"verified")+"\nAutomatic treasury sweep: "+(result.automatic_treasury_sweep||"not configured")+"\nCustomer deposits: "+(result.customer_deposits_enabled?"ON":"OFF");
              document.getElementById("co-fy-customer-referral").value="";
              document.getElementById("co-fy-customer-referral").dataset.customerEmail="";
              document.getElementById("co-fy-customer-confirmed").checked=false;
              document.getElementById("co-fy-wallets").click();
            }
          }catch(err){
            out.style.color="#FCA5A5";
            out.textContent=err.message||"Customer Hyper wallet provisioning could not be completed.";
          }finally{
            button.disabled=false;
            button.textContent="Create customer Hyper wallet";
          }
        };
        document.getElementById("co-fy-wd-load").onclick=async function(){
          var button=document.getElementById("co-fy-wd-load");
          var target=document.getElementById("co-fy-wd-list");
          button.disabled=true;button.textContent="Loading queue…";
          target.textContent="Loading Bitcoin withdrawal requests.";
          async function loadQueue(){
            var result=await api("/api/owner/fystack/bitcoin-withdrawals?limit=100&offset=0");
            var items=Array.isArray(result.withdrawals)?result.withdrawals:[];
            if(!items.length){target.textContent="No Bitcoin withdrawal requests are waiting in the queue.";return;}
            target.innerHTML=items.map(function(item){
              var detail="Request: "+item.request_id+"\nAmount: "+item.amount_btc+" BTC\nStatus: "+item.status+"\nFystack: "+(item.provider_status||"not submitted")+"\nDestination: "+item.destination_address+"\nTransaction: "+(item.tx_hash||"not broadcast/confirmed");
              var action="";
              if(["pending_approval","owner_approved","submitting"].includes(String(item.status||""))&&!item.provider_withdrawal_id){
                action="<button type='button' data-co-fy-approve='"+esc(item.request_id)+"' data-fingerprint='"+esc(item.request_fingerprint||"")+"' style='padding:8px 12px;border-radius:999px;background:#D6AC18;color:#111827;font-weight:700;'>Approve &amp; submit to Fystack</button>";
              }else if(item.provider_withdrawal_id&&!["completed","failed","cancelled","rejected"].includes(String(item.status||""))){
                action="<button type='button' data-co-fy-sync='"+esc(item.request_id)+"' style='padding:8px 12px;border-radius:999px;background:#1E293B;color:#fff;border:1px solid #64748B;'>Refresh provider status &amp; reconcile</button>";
              }
              return "<div style='padding:12px;border:1px solid #334155;border-radius:10px;margin:8px 0;'><pre style='font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 10px;'>"+esc(detail)+"</pre>"+action+"</div>";
            }).join("");
            Array.from(target.querySelectorAll("[data-co-fy-approve]")).forEach(function(b){
              b.onclick=async function(){
                var requestId=b.getAttribute("data-co-fy-approve"),fingerprint=b.getAttribute("data-fingerprint");
                if(!confirm("Approve this exact "+(items.find(function(x){return x.request_id===requestId;})||{}).amount_btc+" BTC withdrawal and submit the saved request to Fystack? Fystack's own signer threshold must approve before broadcast. Verify the full destination address before continuing."))return;
                b.disabled=true;b.textContent="Submitting…";
                try{
                  var result=await api("/api/owner/fystack/bitcoin-withdrawals/approve",{method:"POST",timeoutMs:45000,body:{request_id:requestId,request_fingerprint:fingerprint}});
                  target.insertAdjacentHTML("afterbegin","<p style='color:#86EFAC;margin:8px 0;'>Fystack status: "+esc(result.provider_status||result.status||"submitted")+". Signer approval is still required before broadcast.</p>");
                  await loadQueue();
                }catch(err){target.insertAdjacentHTML("afterbegin","<p style='color:#FCA5A5;margin:8px 0;'>"+esc(err.message||"Fystack submission failed.")+"</p>");b.disabled=false;b.textContent="Retry same approved request";}
              };
            });
            Array.from(target.querySelectorAll("[data-co-fy-sync]")).forEach(function(b){
              b.onclick=async function(){
                b.disabled=true;b.textContent="Checking provider…";
                try{
                  var result=await api("/api/owner/fystack/bitcoin-withdrawals/sync",{method:"POST",timeoutMs:45000,body:{request_id:b.getAttribute("data-co-fy-sync")}});
                  target.insertAdjacentHTML("afterbegin","<p style='color:#86EFAC;margin:8px 0;'>Provider status: "+esc(result.provider_status||result.status||"updated")+". Ledger debit: "+(result.ledger_debit_posted?"posted":"not posted")+".</p>");
                  await loadQueue();
                }catch(err){target.insertAdjacentHTML("afterbegin","<p style='color:#FCA5A5;margin:8px 0;'>"+esc(err.message||"Provider reconciliation failed.")+"</p>");b.disabled=false;b.textContent="Retry reconciliation";}
              };
            });
          }
          try{await loadQueue();}
          catch(err){target.textContent=err.message||"Bitcoin withdrawal queue is unavailable.";}
          finally{button.disabled=false;button.textContent="Refresh Bitcoin withdrawal queue";}
        };
        document.getElementById("co-fy-run").onclick = async function(){
          var runButton=document.getElementById("co-fy-run");
          var out=document.getElementById("co-fy-out");
          if(!out)return;
          runButton.disabled=true;
          runButton.textContent="Checking Production…";
          out.textContent="Running bounded, read-only checks. No wallet or transaction operation will be submitted.";
          var checks=await Promise.all([
            fystackCheck("/api/owner/fystack/bitcoin-config"),
            fystackCheck("/api/owner/fystack/webhook-key-status"),
            fystackCheck("/api/owner/fystack/wallets?limit=100&offset=0"),
            fystackCheck("/api/owner/fystack/webhooks?limit=1&offset=0"),
            fystackCheck("/api/owner/fystack/transactions?direction=in&status=pending&status=confirmed&status=failed&limit=1&offset=0"),
            fystackCheck("/api/capabilities")
          ]);
          if(!document.getElementById("co-fy-out"))return;
          var c=checks[0],k=checks[1],w=checks[2],h=checks[3],t=checks[4],cap=checks[5];
          var rows=[];
          var configReachable=c.httpStatus===200&&c.data&&c.data.ok===true;
          var networks=configReachable&&Array.isArray(c.data.network_matches)?c.data.network_matches:[];
          var assets=configReachable&&Array.isArray(c.data.asset_matches)?c.data.asset_matches:[];
          var rpcHealthy=networks.some(function(n){return n&&n.is_rpc_active===true&&n.rpc_health_status==="healthy"&&n.disabled===false;});
          var catalogReady=configReachable&&networks.length===1&&assets.length===1&&rpcHealthy;
          rows.push(line("Fystack Production API authentication",!!configReachable,
            configReachable?"Authenticated provider catalog request succeeded.":(c.data&&c.data.error?c.data.error:"HTTP "+c.httpStatus+" — provider API authentication failed.")));
          rows.push(line("Bitcoin Mainnet network, asset and RPC",!!catalogReady,
            "BTC Mainnet catalog entries: "+networks.length+"; qualifying native BTC assets: "+assets.length+"; RPC healthy: "+(rpcHealthy?"yes":"no")+". Address issuance readiness: "+(catalogReady&&c.data.ready_for_address_issuance?"yes":"no")+"; this does not prove customer ownership."));
          var keyOK=k.httpStatus===200&&k.data&&k.data.matches_provider===true;
          rows.push(line("Fystack webhook verification key",keyOK,
            keyOK?"Render's configured Ed25519 public key matches the Fystack Production workspace key. Neither key was displayed."
            :(k.data&&k.data.matches_provider===false?(k.data.configured===false?"Render webhook public key is missing or malformed.":"Configured key does not match the provider key."):(k.data&&k.data.error?k.data.error:"HTTP "+k.httpStatus+" — key match not verified."))));
          var walletOK=w.httpStatus===200&&w.data&&w.data.ok===true;
          var statuses={unbound:0,pending:0,verified:0,suspended:0,rejected:0,treasury:0};
          var hyperWallets=0;
          if(walletOK&&Array.isArray(w.data.wallets)){
            w.data.wallets.forEach(function(item){
              var st=String(item.ownership_status||"unbound");
              statuses[st]=(statuses[st]||0)+1;
              if(item.wallet_role==="customer_hyper_deposit")hyperWallets++;
            });
          }
          rows.push(line("Fystack wallets: treasury and customer Hyper",walletOK&&w.data.binding_records_available===true,
            walletOK?("Provider wallets: "+Number(w.data.count||0)+"; existing MPC treasury vaults: "+statuses.treasury+"; customer Hyper wallets: "+hyperWallets+"; verified customer bindings: "+statuses.verified+"; unbound customer wallets: "+statuses.unbound+". No addresses or customer details are displayed.")
            :(w.data&&w.data.error?w.data.error:"HTTP "+w.httpStatus+" — inventory could not be reconciled.")));
          var inboxOK=h.httpStatus===200&&h.data&&h.data.ok===true;
          rows.push(line("Production webhook inbox / migration",inboxOK,
            inboxOK?"Webhook inbox table is readable; the migration component required by this endpoint is present."
            :(h.data&&h.data.error?h.data.error:"HTTP "+h.httpStatus+" — webhook inbox not verified; reconcile and apply the migration only after backup.")));
          var txOK=t.httpStatus===200&&t.data&&t.data.ok===true;
          rows.push(line("Fystack transaction read permission",txOK,
            txOK?("Read-only transaction endpoint responded; records returned: "+Number(t.data.count||0)+".")
            :(t.data&&t.data.error?t.data.error:"HTTP "+t.httpStatus+" — transaction-read permission or provider connection not verified.")));
          var capsOK=cap.httpStatus===200&&cap.data;
          var legacyRailsOff=capsOK&&cap.data.deposits_enabled===false&&cap.data.withdrawals_enabled===false;
          var btcRoutesActive=capsOK&&cap.data.bitcoin_deposits_enabled===true&&cap.data.bitcoin_settlement_enabled===true&&cap.data.bitcoin_withdrawals_enabled===true;
          rows.push(line("Bitcoin production routes",legacyRailsOff&&btcRoutesActive,
            capsOK?("BTC deposits: "+(cap.data.bitcoin_deposits_enabled?"ON":"OFF")+"; BTC settlement: "+(cap.data.bitcoin_settlement_enabled?"ON":"OFF")+"; BTC withdrawals: "+(cap.data.bitcoin_withdrawals_enabled?"ON":"OFF")+". Unrelated global deposits: "+(cap.data.deposits_enabled?"ON":"OFF")+"; global withdrawals: "+(cap.data.withdrawals_enabled?"ON":"OFF")+".")
            :"Capabilities endpoint could not be verified."));
          out.innerHTML=rows.join("")+"<p style='margin-top:14px;color:#CBD5E1;'>This panel reports configuration only. A customer's BTC address appears after successful Hyper-wallet provisioning. Incoming credits require a valid signed Fystack confirmation; outgoing requests require owner approval and Fystack signer approval before broadcast.</p>";
          runButton.disabled=false;
          runButton.textContent="Run checks again";
        };
      } else if(tab==="security"){
        body.innerHTML = card("<b>Security — Rotate signing key (owner)</b><p style='font-size:13px;opacity:.8;'>Rotation takes effect immediately and invalidates all existing user login sessions. Users must sign in again. Only rotate when you intend to force fresh logins.</p>" + btn("co-sec-rot","Rotate Key") + "<div id='co-sec-out' style='font-size:12px;opacity:.8;margin-top:8px;'></div>")
          + card("<b>Failed logins / Audit</b><br><button id='co-sec-audit' style='padding:8px 12px;border-radius:999px;border:1px solid #334155;background:#0B1220;color:#fff;cursor:pointer;'>Load Security Activity</button><div id='co-sec-audit-out' style='font-size:12px;opacity:.8;margin-top:8px;white-space:pre-wrap;'></div>");
        document.getElementById("co-sec-rot").onclick = async function(){ if(!confirm("Rotate the signing key now? This will invalidate all existing user login sessions, and users will need to sign in again.")) return; try{ var j = await api("/api/security/rotate", {method:"POST", body: ownerBody({})}); document.getElementById("co-sec-out").textContent = j.message || "Rotated"; }catch(e){ document.getElementById("co-sec-out").textContent = e.message; } };
        document.getElementById("co-sec-audit").onclick = async function(){ try{ var j = await api("/api/admin/audit"); var failed = j.failed_logins || []; var audit = j.audit || []; var failedText = failed.length ? failed.slice(0,20).map(function(x){ return (x.created_at||"") + " • " + (x.email||"unknown email") + " • IP " + (x.ip||"unknown"); }).join("\n") : "No failed login attempts are recorded."; var auditText = audit.slice(0,10).map(function(x){ return (x.created_at||"") + " • " + (x.action||"event") + " • " + (x.target||"") + " • " + (x.detail||""); }).join("\n"); document.getElementById("co-sec-audit-out").textContent = "FAILED LOGIN ATTEMPTS (latest " + failed.length + " of up to 50)\n" + failedText + "\n\nRECENT AUDIT EVENTS (latest " + Math.min(audit.length,10) + " of " + audit.length + ")\n" + (auditText || "No audit events are recorded."); }catch(e){ document.getElementById("co-sec-audit-out").textContent = e.message; } };
      }
    }catch(e){ body.innerHTML = "<p style='color:#FCA5A5;'>" + esc(e.message) + "</p>"; }
  }
  async function startPortal(){
    try{
      var response = await fetch(API + "/api/owner/session", {credentials:"same-origin", cache:"no-store"});
      if(response.ok){ renderShell(); return; }
    }catch(e){}
    renderGate();
  }
  startPortal();
})();
