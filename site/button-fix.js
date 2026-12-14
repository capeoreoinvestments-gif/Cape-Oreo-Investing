/* Cape Oreo — Button Fix (FIXED ZIP)
Purpose: wire EVERY button / popup correctly, without double-firing React.
Rules:
- React owns its own buttons (Claim, FAQ, View More, nav, Deposit, Withdraw...). This file NEVER toggles those directly.
  It only runs a FALLBACK 250ms later if React did nothing — so a button can never look dead, and can never fire twice.
- Custom popups (Search, Terms Gate, Error box) are owned here: Close / Cancel / backdrop / Escape all work, scroll locks while open.
- Any dialog that appears gets: max-height 90dvh + overflow-y:auto so it always appears FULLY, never clipped.
*/
(function(){
  if(window.__coButtonFixLoaded) return; window.__coButtonFixLoaded = true;
  "use strict";

  function norm(t){ return String(t||"").replace(/\s+/g," ").trim().toLowerCase(); }
  function isCustomModal(el){ return el && ["co-search","co-terms-gate","co-error","co-tier-details","co-mobile-menu","co-site-search"].indexOf(el.id)>=0; }
  var lastDialogTrigger = null;
  document.addEventListener("click", function(e){
    var target = e.target && e.target.closest ? e.target.closest("button,a,[role=button]") : null;
    if(target && !target.closest("#co-search, #co-terms-gate, #co-error, #co-tier-details, #co-mobile-menu, #co-site-search")) lastDialogTrigger = target;
  }, true);
  function closeCustomModal(m){
    if(!m) return;
    var restore = m.__coReturnFocus || lastDialogTrigger;
    try{ document.body.style.overflow=""; }catch(e){}
    try{ m.remove(); }catch(e){ try{ m.style.display="none"; }catch(e2){} }
    if(restore && document.contains(restore)) setTimeout(function(){ try{restore.focus();}catch(e){} },0);
  }
  function topCustomModal(){
    var mods = Array.prototype.slice.call(document.querySelectorAll("#co-search, #co-terms-gate, #co-error.visible, #co-tier-details, #co-mobile-menu, #co-site-search"));
    return mods[mods.length-1] || null;
  }
  // Escape closes the topmost custom modal + restores scroll
  document.addEventListener("keydown", function(e){
    var m = topCustomModal();
    if(e.key === "Escape"){
      if(m) { e.preventDefault(); closeCustomModal(m); return; }
      setTimeout(function(){ if(!document.querySelector('[role="dialog"]')){ try{ document.body.style.overflow=""; }catch(err){} } }, 50);
      return;
    }
    if(e.key !== "Tab" || !m || !isCustomModal(m)) return;
    var items = Array.prototype.slice.call(m.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'))
      .filter(function(el){ return el.offsetWidth || el.offsetHeight || el.getClientRects().length; });
    if(!items.length){ e.preventDefault(); m.focus(); return; }
    var first = items[0], last = items[items.length-1];
    if(e.shiftKey && (document.activeElement === first || document.activeElement === m)){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  });
  // Backdrop click + Close/Cancel/X inside custom modals
  document.addEventListener("click", function(e){
    var t = e.target;
    if(!t || !t.closest) return;
    var modal = t.closest("#co-search, #co-terms-gate, #co-error, #co-tier-details, #co-mobile-menu, #co-site-search");
    if(modal){
      if(t === modal) { closeCustomModal(modal); return; }
      var btn = t.closest("button");
      if(btn){
        var txt = norm(btn.textContent);
        if(txt==="close" || txt==="cancel" || txt==="×" || txt==="x" || txt==="dismiss" || btn.id==="co-s-close" || btn.id==="co-t-close"){
          closeCustomModal(modal); return;
        }
      }
    }
    // Dismiss button on error box (also handled inline, belt + braces)
    if(t.closest && t.closest("#co-error button")){ /* inline onclick handles it */ }
  }, false);

  // Make sure any dialog that appears is fully visible
  function fixModal(el){
    if(!el) return;
    try{
      el.style.maxHeight = "90dvh";
      el.style.overflowY = "auto";
      el.style.boxSizing = "border-box";
      // Custom dialogs have an explicit accessible name, modal semantics and focus return.
      if(isCustomModal(el)){
        el.setAttribute("role","dialog");
        el.setAttribute("aria-modal","true");
        if(!el.hasAttribute("tabindex")) el.setAttribute("tabindex","-1");
        if(!el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby")){
          var heading = el.querySelector("h1,h2,h3,[data-dialog-title]");
          el.setAttribute("aria-label", heading ? norm(heading.textContent) : "Dialog");
        }
        if(!el.__coReturnFocus) el.__coReturnFocus = lastDialogTrigger;
        if(!el.__coInitialFocusSet){
          el.__coInitialFocusSet = true;
          setTimeout(function(){
            if(!document.contains(el)) return;
            var first = el.querySelector('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])');
            try{ (first || el).focus(); }catch(e){}
          },0);
        }
      }
      // If dialog is missing a close control, add one (custom modals only — never touch React dialogs' internals)
      if(isCustomModal(el) || el.id==="co-search" || el.id==="co-terms-gate"){
        if(!el.querySelector("[data-co-close]")){
          var inner = el.querySelector("div");
          if(inner){
            var x = document.createElement("button");
            x.setAttribute("data-co-close","1"); x.setAttribute("aria-label","Close");
            x.textContent = "×";
            x.style.cssText = "position:absolute;top:10px;right:12px;background:#000;color:#fff;border:1px solid #333;border-radius:999px;width:32px;height:32px;font-size:20px;line-height:1;cursor:pointer;z-index:5;";
            x.onclick = function(){ closeCustomModal(el); };
            if(getComputedStyle(inner).position === "static") inner.style.position = "relative";
            inner.appendChild(x);
          }
        }
      }
    }catch(err){}
  }
  var obs = new MutationObserver(function(muts){
    muts.forEach(function(mu){
      mu.addedNodes.forEach(function(n){
        if(n && n.nodeType===1){
          if(n.matches && (n.matches('[role="dialog"], #co-search, #co-terms-gate'))) fixModal(n);
          if(n.querySelectorAll){
            n.querySelectorAll('[role="dialog"], #co-search, #co-terms-gate').forEach(fixModal);
          }
        }
      });
    });
  });
  try{ if(document.body) obs.observe(document.body, {childList:true, subtree:true}); }catch(e){}

  // ---- Fallbacks: only if React did nothing within 250ms ----
  function fallbackAfter(button, checkChanged, doFallback){
    var dialogCount=function(){return document.querySelectorAll('[role="dialog"], #co-search, #co-terms-gate, #co-error, #co-tier-details, #co-mobile-menu, #co-site-search').length;};
    var before = { y: window.scrollY, expanded: button.getAttribute("aria-expanded"), dialogs: dialogCount() };
    setTimeout(function(){
      try{
        var after = { y: window.scrollY, expanded: button.getAttribute("aria-expanded"), dialogs: dialogCount() };
        var changed = typeof checkChanged==="function"
          ? !!checkChanged(before,after)
          : ((Math.abs(after.y-before.y)>8) || (after.expanded !== before.expanded) || (after.dialogs > before.dialogs));
        if(!changed) doFallback();
      }catch(e){}
    }, 350);
  }
  function scrollToId(id){
    var el = document.getElementById(id) || document.querySelector("footer");
    if(el) el.scrollIntoView({behavior:"smooth", block:"start"});
  }
  function clickHeaderRegister(){
    var btns = Array.prototype.slice.call(document.querySelectorAll("header button"));
    var reg = btns.find(function(b){ return norm(b.textContent)==="register"; });
    if(reg){ reg.click(); return true; }
    return false;
  }
  function clickHeaderLogin(){
    var btns = Array.prototype.slice.call(document.querySelectorAll("header button"));
    var login = btns.find(function(b){ var t=norm(b.textContent);return t==="login"||t==="sign in"; });
    if(login){login.click();return true;}
    return false;
  }

  function openTierDetails(tier, trigger){
    var data={
      starter:{name:"Starter",range:"$500 — $4,999"},
      growth:{name:"Growth",range:"$5,000 — $19,999"},
      premium:{name:"Premium",range:"$20,000 — $99,999"},
      elite:{name:"Elite",range:"$100,000+"}
    };
    var overlay=document.getElementById("co-tier-details");
    if(overlay)overlay.remove();
    overlay=document.createElement("div");
    overlay.id="co-tier-details";
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-labelledby","co-tier-details-title");
    overlay.setAttribute("tabindex","-1");
    overlay.__coInitialFocusSet=true;
    overlay.style.cssText="position:fixed;inset:0;z-index:99995;background:rgba(2,6,23,.84);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto;";
    var panel=document.createElement("div");
    panel.style.cssText="width:100%;max-width:560px;max-height:90dvh;overflow:auto;box-sizing:border-box;background:#0B1220;color:#fff;border:1px solid rgba(0,229,255,.35);border-radius:18px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.45);";
    var title=document.createElement("h2");title.id="co-tier-details-title";title.setAttribute("tabindex","-1");
    title.style.cssText="font-size:24px;font-weight:800;margin:0 0 8px;";
    var intro=document.createElement("p");
    intro.style.cssText="font-size:17px;font-weight:700;color:#F5C518;margin:0 0 8px;";
    var note=document.createElement("p");
    note.style.cssText="font-size:14px;color:#CBD5E1;line-height:1.6;margin:0 0 16px;";
    var list=document.createElement("ul");
    list.style.cssText="padding-left:20px;line-height:1.9;margin:12px 0 18px;";
    var warning=document.createElement("p");
    warning.style.cssText="border:1px solid rgba(251,191,36,.45);background:rgba(120,53,15,.22);border-radius:12px;padding:12px;color:#FDE68A;font-size:14px;line-height:1.6;margin:14px 0;";
    var actions=document.createElement("div");
    actions.style.cssText="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px;";
    var support=document.createElement("button");
    support.type="button";support.textContent="Open Help & Account";
    support.style.cssText="background:#F5C518;color:#111827;border:0;border-radius:999px;padding:11px 16px;font-weight:800;min-height:44px;cursor:pointer;";
    var close=document.createElement("button");
    close.type="button";close.textContent="Close";close.setAttribute("data-co-close","1");
    close.style.cssText="background:#334155;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:11px 16px;font-weight:700;min-height:44px;cursor:pointer;";
    if(tier==="all"){
      title.textContent="Compare account tiers";
      intro.textContent="Reference ranges only — not deposit requirements.";
      note.textContent="These categories describe access to market information, account-ledger views, risk disclosures and support. They are not investment products.";
      Object.keys(data).forEach(function(key){
        var li=document.createElement("li");li.textContent=data[key].name+" — "+data[key].range;list.appendChild(li);
      });
    }else if(tier==="security"){
      title.textContent="How the service safeguards work";
      intro.textContent="What is currently in place";
      note.textContent="The current build provides account access, market information and support tools. It is not a broker, exchange, payment processor or custodian.";
      ["Email verification is used for account activation.","Operator approval may be required before account access.","Registration and login endpoints apply rate limits; repeated failed logins can trigger a temporary lockout.","Account balances are derived from ledger entries rather than editable balance fields.","Owner-only settings and administration endpoints require owner authorization."].forEach(function(item){
        var li=document.createElement("li");li.textContent=item;list.appendChild(li);
      });
    }else{
      var selected=data[tier];if(!selected)return;
      title.textContent=selected.name+" account tier";
      intro.textContent=selected.range;
      note.textContent="Reference range only — not a deposit requirement.";
      ["Market information","Account-ledger view","Risk disclosures","Support contact"].forEach(function(item){
        var li=document.createElement("li");li.textContent=item;list.appendChild(li);
      });
    }
    warning.textContent="Deposits, withdrawals, trading, asset transfers and identity verification are currently disabled. No investment product, portfolio-management service or return is being offered.";
    actions.appendChild(support);actions.appendChild(close);
    panel.appendChild(title);panel.appendChild(intro);panel.appendChild(note);
    if(list.children.length)panel.appendChild(list);
    panel.appendChild(warning);panel.appendChild(actions);overlay.appendChild(panel);
    document.body.appendChild(overlay);
    overlay.__coReturnFocus=trigger||lastDialogTrigger;
    overlay.addEventListener("click",function(event){if(event.target===overlay)closeCustomModal(overlay);});
    support.addEventListener("click",function(){
      closeCustomModal(overlay);
      var hub=document.getElementById("co-hub-fab");
      if(hub)hub.click();else scrollToId("footer");
    });
    close.addEventListener("click",function(){closeCustomModal(overlay);});
    document.body.style.overflow="hidden";
    panel.scrollTop=0;overlay.scrollTop=0;
    overlay.focus({preventScroll:true});
    setTimeout(function(){panel.scrollTop=0;overlay.scrollTop=0;},50);
  }
  function scrollToHeading(headingText){
    var target=Array.prototype.slice.call(document.querySelectorAll("h1,h2,h3")).find(function(el){
      return norm(el.textContent)===norm(headingText);
    });
    if(target)target.scrollIntoView({behavior:"smooth",block:"start"});
    else scrollToId("section-faq");
  }
  function createOverlay(id,label,trigger){
    var old=document.getElementById(id);if(old)old.remove();
    var overlay=document.createElement("div");
    overlay.id=id;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-label",label);overlay.setAttribute("tabindex","-1");
    overlay.style.cssText="position:fixed;inset:0;z-index:99996;background:rgba(2,6,23,.86);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;";
    overlay.__coReturnFocus=trigger||lastDialogTrigger;
    var panel=document.createElement("div");
    panel.style.cssText="width:100%;max-width:560px;margin:20px auto;max-height:90dvh;overflow:auto;box-sizing:border-box;background:#0B1220;color:#fff;border:1px solid rgba(0,229,255,.35);border-radius:18px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.45);";
    var header=document.createElement("div");header.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;";
    var heading=document.createElement("h2");heading.textContent=label;heading.style.cssText="font-size:22px;font-weight:800;margin:0;";
    var close=document.createElement("button");close.type="button";close.textContent="Close";close.setAttribute("data-co-close","1");
    close.style.cssText="background:#334155;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:9px 13px;font-weight:700;min-height:44px;cursor:pointer;flex-shrink:0;";
    header.appendChild(heading);header.appendChild(close);panel.appendChild(header);overlay.appendChild(panel);document.body.appendChild(overlay);
    close.addEventListener("click",function(){closeCustomModal(overlay);});
    overlay.addEventListener("click",function(event){if(event.target===overlay)closeCustomModal(overlay);});
    document.body.style.overflow="hidden";close.focus();
    return {overlay:overlay,panel:panel,close:close};
  }
  function addNavButton(parent,label,action){
    var button=document.createElement("button");button.type="button";button.textContent=label;
    button.style.cssText="display:block;width:100%;text-align:left;background:#172235;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:13px 14px;margin:8px 0;font-weight:700;min-height:48px;cursor:pointer;";
    button.addEventListener("click",function(){var modal=button.closest('[role="dialog"]');if(modal)closeCustomModal(modal);action();});
    parent.appendChild(button);
  }
  function openMobileMenu(trigger){
    if(document.getElementById("co-mobile-menu"))return;
    var ui=createOverlay("co-mobile-menu","Navigation",trigger);
    var items=[
      ["Home",function(){scrollToId("section-top");}],
      ["Markets",function(){scrollToHeading("Global Markets");}],
      ["Account tiers",function(){scrollToId("section-plans");}],
      ["Historical payout receipts",function(){scrollToId("section-payouts");}],
      ["FAQs and risk information",function(){scrollToId("section-faq");}],
      ["Help and support",function(){var hub=document.getElementById("co-hub-fab");if(hub)hub.click();else scrollToId("footer");}],
      ["Sign in",function(){if(!clickHeaderLogin())scrollToId("section-top");}],
      ["Create account",function(){if(!clickHeaderRegister())scrollToId("section-top");}]
    ];
    items.forEach(function(item){addNavButton(ui.panel,item[0],item[1]);});
  }
  function openSiteSearch(trigger){
    var ui=createOverlay("co-site-search","Search this site",trigger);
    var input=document.createElement("input");input.type="search";input.placeholder="Search markets, plans, payouts, FAQs…";
    input.setAttribute("aria-label","Search this site");
    input.style.cssText="width:100%;box-sizing:border-box;background:#172235;color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:12px;padding:13px 14px;min-height:48px;margin-bottom:12px;";
    ui.panel.appendChild(input);
    var results=document.createElement("div");ui.panel.appendChild(results);
    var options=[
      ["Markets","global markets crypto stocks forex prices",function(){scrollToHeading("Global Markets");}],
      ["Account tiers","starter growth premium elite plans",function(){scrollToId("section-plans");}],
      ["Historical payout receipts","payout receipt tronscan old investors",function(){scrollToId("section-payouts");}],
      ["FAQs and risk information","faq risk disclosure",function(){scrollToId("section-faq");}],
      ["Help and support","contact support ticket",function(){var hub=document.getElementById("co-hub-fab");if(hub)hub.click();else scrollToId("footer");}],
      ["Sign in","login account",function(){if(!clickHeaderLogin())scrollToId("section-top");}],
      ["Create account","register new account",function(){if(!clickHeaderRegister())scrollToId("section-top");}]
    ];
    function render(){
      results.replaceChildren();
      var query=norm(input.value).toLowerCase();
      var matches=options.filter(function(option){return !query||(option[0]+" "+option[1]).toLowerCase().indexOf(query)>=0;});
      if(!matches.length){var empty=document.createElement("p");empty.textContent="No matching page or section.";empty.style.cssText="color:#CBD5E1;padding:12px 2px;";results.appendChild(empty);}
      matches.forEach(function(option){addNavButton(results,option[0],function(){var modal=document.getElementById("co-site-search");if(modal)closeCustomModal(modal);option[2]();});});
    }
    input.addEventListener("input",render);render();input.focus();
  }

  function nativeMobileMenuVisible(){
    var header=document.querySelector("header");
    var panel=header&&header.nextElementSibling;
    if(!panel || String(panel.className).indexOf("lg:hidden")<0)return false;
    var rect=panel.getBoundingClientRect();
    var style=getComputedStyle(panel);
    return style.display!=="none" && style.visibility!=="hidden" && rect.width>0 && rect.height>0 &&
      panel.querySelectorAll("button").length>=5;
  }
  function bindHeaderControlFallbacks(){
    var menu=document.querySelector('header button[aria-label="Menu"]');
    if(menu && !menu.__coFallbackBound){
      menu.__coFallbackBound=true;
      menu.addEventListener("click",function(){
        setTimeout(function(){
          var header=menu.closest("header");
          var panel=header&&header.nextElementSibling;
          var rect=panel&&panel.getBoundingClientRect();
          var nativeVisible=!!(panel && String(panel.className).indexOf("lg:hidden")>=0 &&
            getComputedStyle(panel).display!=="none" && rect && rect.height>0);
          if(!nativeMobileMenuVisible() && !document.getElementById("co-mobile-menu"))openMobileMenu(menu);
        },450);
      },false);
    }
    var search=document.querySelector('header button[aria-label="Search"]');
    if(search && !search.__coFallbackBound){
      search.__coFallbackBound=true;
      search.addEventListener("click",function(){
        setTimeout(function(){
          var native=document.getElementById("co-search");
          var nativeVisible=!!(native && getComputedStyle(native).display!=="none" && native.getBoundingClientRect().width>0);
          if(!nativeVisible && !document.getElementById("co-site-search"))openSiteSearch(search);
        },450);
      },false);
    }
  }
  bindHeaderControlFallbacks();

  document.addEventListener("click", function(e){
    var btn = e.target && e.target.closest ? e.target.closest("button, a") : null;
    if(!btn) return;
    var txt = norm(btn.textContent);
    var label = (btn.getAttribute("aria-label")||"").toLowerCase();

    // Skip buttons already handled by custom modals / Search / Menu / Terms (they have their own handlers)
    if(btn.closest && btn.closest("#co-search, #co-terms-gate, #co-error, #co-tier-details, #co-mobile-menu, #co-site-search")) return;
    if(label==="search") { fallbackAfter(btn,function(before,after){return after.dialogs>before.dialogs;},function(){openSiteSearch(btn);}); return; }
    if(label==="menu") { fallbackAfter(btn,function(){return nativeMobileMenuVisible();},function(){openMobileMenu(btn);}); return; }

    // FAQ accordion — fallback: toggle the answer right after the button
    if(/how fast|lock-in|withdrawals work|real human|how do|can i|is there/.test(txt) && btn.tagName==="BUTTON"){
      fallbackAfter(btn, null, function(){
        var next = btn.nextElementSibling;
        if(next){ var hidden = next.style.display==="none" || next.hasAttribute("hidden"); if(hidden){ next.style.display=""; next.removeAttribute("hidden"); } else { next.style.display="none"; } btn.setAttribute("aria-expanded", hidden?"true":"false"); }
      });
      return;
    }
    // View More (payouts) — fallback: reveal any hidden payout cards + scroll to payouts
    if(txt.indexOf("view more")===0){
      fallbackAfter(btn, null, function(){
        document.querySelectorAll("[hidden]").forEach(function(el){ if(el.textContent && el.textContent.indexOf("PAYOUT")>-1) el.removeAttribute("hidden"); });
        scrollToId("section-payouts");
      });
      return;
    }
    // Primary static-fallback calls to action.
    if(txt.indexOf("create account")===0){
      fallbackAfter(btn,null,function(){if(!clickHeaderRegister())scrollToId("section-top");});
      return;
    }
    if(txt.indexOf("explore markets")===0){
      fallbackAfter(btn,null,function(){scrollToHeading("Global Markets");});
      return;
    }
    if(txt.indexOf("how security works")===0){
      fallbackAfter(btn,null,function(){openTierDetails("security",btn);});
      return;
    }
    if((btn.closest("header")&&norm(btn.textContent).indexOf("cape oreo investing")===0)){
      fallbackAfter(btn,null,function(){scrollToId("section-top");});
      return;
    }
    // Plan details / comparison — provide useful content when the static fallback is active.
    var tierMatch = txt.match(/^view (starter|growth|premium|elite) details/);
    if(tierMatch){
      fallbackAfter(btn,null,function(){openTierDetails(tierMatch[1],btn);});
      return;
    }
    if(txt.indexOf("compare all tiers")===0){
      fallbackAfter(btn,null,function(){openTierDetails("all",btn);});
      return;
    }
    // Dashboard CTA — open the existing Login entry point when the app has not handled it.
    if(txt.indexOf("view dashboard")===0 || txt.indexOf("view the dashboard")===0){
      fallbackAfter(btn,null,function(){if(!clickHeaderLogin())scrollToId("section-top");});
      return;
    }
    // Claim buttons — fallback: click header Register (React opens Register page)
    if(txt.indexOf("claim")===0 || txt.indexOf("start investing")===0 || txt.indexOf("compare all plans")===0){
      fallbackAfter(btn, null, function(){ if(!clickHeaderRegister()) scrollToId("section-plans"); });
      return;
    }
    // Nav buttons — fallback: scroll to matching section if React didn't switch page
    var navMap = { "home":"section-top", "markets":"section-markets", "plans":"section-plans", "dashboard":"section-top", "referral":"section-referral", "learn":"section-faq", "about":"footer" };
    if(navMap[txt] && btn.closest("header")){
      fallbackAfter(btn, null, function(){ scrollToId(navMap[txt]); });
      return;
    }
    // Footer legal — fallback: scroll to footer where legal text lives
    if((txt==="terms" || txt==="privacy" || txt==="risk disclosure") && btn.closest("footer")){
      fallbackAfter(btn, null, function(){ scrollToId("footer"); });
      return;
    }
  }, true);

  // If React opens a dialog, lock background scroll; unlock when it closes
  var lastDialogCount = 0;
  setInterval(function(){
    try{
      var n = document.querySelectorAll('[role="dialog"], #co-search, #co-terms-gate, #co-site-search, #co-mobile-menu').length;
      if(n>0 && lastDialogCount===0){ document.body.style.overflow="hidden"; }
      if(n===0 && lastDialogCount>0){ document.body.style.overflow=""; }
      lastDialogCount = n;
    }catch(e){}
  }, 500);
})();
