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
  function isCustomModal(el){ return el && (el.id==="co-search" || el.id==="co-terms-gate" || el.id==="co-error"); }
  var lastDialogTrigger = null;
  document.addEventListener("click", function(e){
    var target = e.target && e.target.closest ? e.target.closest("button,a,[role=button]") : null;
    if(target && !target.closest("#co-search, #co-terms-gate, #co-error")) lastDialogTrigger = target;
  }, true);
  function closeCustomModal(m){
    if(!m) return;
    var restore = m.__coReturnFocus || lastDialogTrigger;
    try{ document.body.style.overflow=""; }catch(e){}
    try{ m.remove(); }catch(e){ try{ m.style.display="none"; }catch(e2){} }
    if(restore && document.contains(restore)) setTimeout(function(){ try{restore.focus();}catch(e){} },0);
  }
  function topCustomModal(){
    var mods = Array.prototype.slice.call(document.querySelectorAll("#co-search, #co-terms-gate, #co-error.visible"));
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
    var modal = t.closest("#co-search, #co-terms-gate, #co-error");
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
    var before = { y: window.scrollY, html: (document.getElementById("root")||document.body).innerHTML.length, expanded: button.getAttribute("aria-expanded") };
    setTimeout(function(){
      try{
        var after = { y: window.scrollY, html: (document.getElementById("root")||document.body).innerHTML.length, expanded: button.getAttribute("aria-expanded") };
        var changed = (after.y !== before.y) || (Math.abs(after.html - before.html) > 20) || (after.expanded !== before.expanded) || !!document.querySelector("#co-search, #co-terms-gate, [role=\"dialog\"]");
        if(!changed) doFallback();
      }catch(e){}
    }, 250);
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

  document.addEventListener("click", function(e){
    var btn = e.target && e.target.closest ? e.target.closest("button, a") : null;
    if(!btn) return;
    var txt = norm(btn.textContent);
    var label = (btn.getAttribute("aria-label")||"").toLowerCase();

    // Skip buttons already handled by custom modals / Search / Menu / Terms (they have their own handlers)
    if(btn.closest && btn.closest("#co-search, #co-terms-gate, #co-error")) return;
    if(label==="search" || label==="menu") return;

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
  }, false);

  // If React opens a dialog, lock background scroll; unlock when it closes
  var lastDialogCount = 0;
  setInterval(function(){
    try{
      var n = document.querySelectorAll('[role="dialog"], #co-search, #co-terms-gate').length;
      if(n>0 && lastDialogCount===0){ document.body.style.overflow="hidden"; }
      if(n===0 && lastDialogCount>0){ document.body.style.overflow=""; }
      lastDialogCount = n;
    }catch(e){}
  }, 500);
})();
