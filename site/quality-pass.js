/* Cape Oreo Investing — production UX and capability safeguards. */
(function(){
  "use strict";
  if(window.__coQualityPassLoaded) return;
  window.__coQualityPassLoaded = true;
  var API = "https://cape-oreo-backend-3.onrender.com";
  var toastTimer = null;

  function textOf(el){
    return String((el && (el.innerText || el.textContent)) || (el && el.getAttribute && el.getAttribute("aria-label")) || "").replace(/\s+/g," ").trim().toLowerCase();
  }
  function blockedAction(el){
    var label = textOf(el);
    if(!label) return null;
    if(/^(deposit|open deposit page|submit deposit|submit deposit request|confirm deposit|confirm deposit request|send deposit)$/.test(label) || /^(deposit|submit deposit|confirm deposit)/.test(label))
      return {feature:"deposit",message:"Deposits are disabled. Do not send funds or transfer cryptocurrency to any address."};
    if(/^(withdraw|open withdraw page|submit withdrawal|submit withdrawal request|confirm withdrawal|request withdrawal)$/.test(label) || /^(withdraw|submit withdrawal|confirm withdrawal)/.test(label))
      return {feature:"withdrawal",message:"Withdrawals are disabled. Contact Support about an existing account record."};
    if(/^(buy \/ sell|buy|sell|add asset|place order|execute trade|trade|trade now|open trade|confirm trade|rebalance|allocate|invest|invest now|start investing|confirm order)$/.test(label))
      return {feature:"trading",message:"Trading and portfolio allocation are not connected. This website does not place trades, rebalance assets or manage investments."};
    if(/^(send \/ transfer|send|transfer|send assets|send funds|confirm transfer)$/.test(label))
      return {feature:"transfer",message:"Asset transfers are unavailable. No funds or assets can be moved through this website."};
    return null;
  }
  function installStyles(){
    if(document.getElementById("co-quality-pass-style")) return;
    var style=document.createElement("style"); style.id="co-quality-pass-style";
    style.textContent=[
      ".co-feature-disabled{opacity:.48!important;filter:grayscale(.65)!important;cursor:not-allowed!important;box-shadow:none!important}",
      ".co-feature-disabled:focus-visible{outline:2px solid #FFD700!important;outline-offset:3px!important}",
      "a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,[role=button]:focus-visible{outline:2px solid #00E5FF!important;outline-offset:3px!important}",
      "#co-capability-toast{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:10000;max-width:620px;margin:0 auto;padding:14px 18px;border:1px solid rgba(255,215,0,.55);border-radius:14px;background:#08111f;color:#fff;box-shadow:0 14px 48px rgba(0,0,0,.48);font:600 14px/1.5 system-ui,sans-serif}",
      "@media(max-width:767px){header{position:relative;z-index:60}header nav:not(.co-menu-open){display:none!important}header nav.co-menu-open{position:absolute!important;top:calc(100% + 8px)!important;left:12px!important;right:12px!important;z-index:100!important;display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:7px!important;max-height:calc(100dvh - 110px)!important;overflow-y:auto!important;padding:14px!important;border:1px solid rgba(0,229,255,.28)!important;border-radius:16px!important;background:rgba(3,10,24,.98)!important;box-shadow:0 18px 55px rgba(0,0,0,.55)!important;backdrop-filter:blur(18px)}header nav.co-menu-open a,header nav.co-menu-open button{width:100%!important;min-height:44px!important;display:flex!important;align-items:center!important;justify-content:flex-start!important;padding:11px 13px!important;text-align:left!important;border-radius:10px!important}#section-plans .tilt{height:100%}#section-plans article{min-height:100%}}",
      "@media(prefers-reduced-motion:reduce){html:focus-within{scroll-behavior:auto!important}*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}",
      "@media(max-width:1023px){#co-dashboard-mobile-toggle{display:flex!important;width:100%;min-height:46px;align-items:center;justify-content:space-between;gap:12px;padding:11px 14px;border:1px solid rgba(0,229,255,.35);border-radius:12px;background:#0b1830;color:#fff;font:700 14px/1.4 system-ui,sans-serif;text-align:left}#co-dashboard-section-nav{display:none!important;width:100%}#co-dashboard-section-nav.co-dashboard-nav-open{display:block!important}}",
      "@media(min-width:1024px){#co-dashboard-mobile-toggle{display:none!important}}"
    ].join("\n");
    document.head.appendChild(style);
  }
  function notice(message){
    var el=document.getElementById("co-capability-toast");
    if(!el){el=document.createElement("div");el.id="co-capability-toast";el.setAttribute("role","status");el.setAttribute("aria-live","polite");el.hidden=true;document.body.appendChild(el);}
    el.textContent=message;el.hidden=false;
    if(toastTimer) clearTimeout(toastTimer);
    toastTimer=setTimeout(function(){el.hidden=true;},5200);
  }
  function applyDisabledState(root){
    var scope=root&&root.querySelectorAll?root:document;
    if(root&&root.nodeType===1&&root.matches&&root.matches("button,a,[role=button]")){
      var rootReason=blockedAction(root);
      if(rootReason){
        root.classList.add("co-feature-disabled");
        root.setAttribute("aria-disabled","true");
        root.setAttribute("data-co-unavailable",rootReason.feature);
        if(!root.getAttribute("title"))root.setAttribute("title",rootReason.message);
      }
    }
    scope.querySelectorAll("button,a,[role=button]").forEach(function(el){
      var reason=blockedAction(el); if(!reason)return;
      el.classList.add("co-feature-disabled");
      el.setAttribute("aria-disabled","true");
      el.setAttribute("data-co-unavailable",reason.feature);
      if(!el.getAttribute("title"))el.setAttribute("title",reason.message);
    });
  }
  document.addEventListener("click",function(event){
    var el=event.target&&event.target.closest?event.target.closest("button,a,[role=button]"):null;
    var reason=blockedAction(el); if(!reason)return;
    event.preventDefault();event.stopPropagation();
    if(event.stopImmediatePropagation)event.stopImmediatePropagation();
    notice(reason.message);
  },true);
  document.addEventListener("submit",function(event){
    var form=event.target;if(!form||!form.querySelector)return;
    var submit=form.querySelector('button[type="submit"],input[type="submit"],button:not([type])');
    var reason=blockedAction(submit);if(!reason)return;
    event.preventDefault();event.stopPropagation();
    if(event.stopImmediatePropagation)event.stopImmediatePropagation();
    notice(reason.message);
  },true);
  function syncMenuState(){
    var nav=document.querySelector("header nav");
    var buttons=Array.prototype.slice.call(document.querySelectorAll("header button"));
    var menuButton=buttons.find(function(el){return /menu/.test(String(el.getAttribute("aria-label")||"").toLowerCase())||textOf(el)==="menu";});
    if(nav&&menuButton)menuButton.setAttribute("aria-expanded",nav.classList.contains("co-menu-open")?"true":"false");
  }
  function money(value){
    var n=Number(value||0);if(!Number.isFinite(n))n=0;
    return "$"+n.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
  }
  function updatePayoutSummary(){
    fetch(API+"/api/payouts",{method:"GET",cache:"no-store"})
      .then(function(response){if(!response.ok)throw new Error("Payout summary unavailable");return response.json();})
      .then(function(data){
        var section=document.getElementById("section-payouts");if(!section)return;
        // This public section is intentionally for historical receipt references only.
        // Never merge these into owner-verified payouts or infer verification from a hash.
        var receipts=(Array.isArray(data.historical_receipts)?data.historical_receipts:[]).filter(function(item){
          if(!item||item.record_type!=="historical_receipt")return false;
          var amount=Number(item.amount||0),tx=String(item.tx_hash||item.hash||""),url=String(item.url||item.receipt_url||"");
          return Number.isFinite(amount)&&amount>0&&tx.length>=20&&url.indexOf("https://")===0;
        });
        var totals=Object.create(null);
        receipts.forEach(function(item){
          var currency=String(item.currency||"USDT").toUpperCase().slice(0,12)||"USDT";
          totals[currency]=(totals[currency]||0)+Number(item.amount||0);
        });
        var currencies=Object.keys(totals).sort();
        var totalLabel=currencies.length===0?"—":currencies.length===1
          ? totals[currencies[0]].toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+" "+currencies[0]
          : currencies.map(function(currency){return totals[currency].toLocaleString(undefined,{maximumFractionDigits:2})+" "+currency;}).join(" · ");
        var cards=section.querySelectorAll(".glass");
        if(cards.length>=3){
          var tv=cards[0].querySelectorAll("p")[1],cv=cards[1].querySelectorAll("p")[1],sv=cards[2].querySelectorAll("p")[1];
          if(tv)tv.textContent=totalLabel;
          if(cv)cv.textContent=receipts.length+" Receipts";
          if(sv)sv.textContent="Historical receipts — not owner-verified";
        }
        var heading=section.querySelector("h2"),copy=heading&&heading.nextElementSibling;
        if(copy&&copy.tagName==="P"){
          copy.textContent=receipts.length
            ? receipts.length+" historical payout receipt"+(receipts.length===1?" is":"s are")+" published for reference. They have not been independently verified; an explorer link does not establish the beneficiary or payment purpose."
            : "No historical payout receipts have been published. Historical receipt references are not owner-verified.";
        }
        var list=section.querySelector("[data-co-public-payouts]");
        if(!list){list=document.createElement("div");list.setAttribute("data-co-public-payouts","1");list.className="grid sm:grid-cols-2 gap-3 mt-4";section.appendChild(list);}
        list.replaceChildren();
        if(!receipts.length){
          var empty=document.createElement("p");empty.className="text-sm text-white/60";empty.textContent="No historical payout receipts are currently published.";list.appendChild(empty);
          return;
        }
        receipts.slice(0,12).forEach(function(item){
          var card=document.createElement("article");card.className="glass p-4";
          var currency=String(item.currency||"USDT").toUpperCase().slice(0,12)||"USDT";
          var title=document.createElement("p");title.className="text-lg font-bold";
          title.textContent=Number(item.amount).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+" "+currency;
          var label=document.createElement("p");label.className="text-xs text-amber-200 mt-1";label.textContent="Historical receipt — not owner-verified";
          var meta=document.createElement("p");meta.className="text-sm text-white/70 mt-1";
          meta.textContent=[item.network||"",item.created_at||item.date||""].filter(Boolean).join(" • ");
          var hash=document.createElement("p");hash.className="text-xs text-white/60 mt-2 break-all";
          var tx=String(item.tx_hash||item.hash||"");hash.textContent="Transaction reference: "+(tx.length>22?tx.slice(0,12)+"…"+tx.slice(-8):tx);
          card.appendChild(title);card.appendChild(label);if(meta.textContent)card.appendChild(meta);card.appendChild(hash);
          var linkUrl=String(item.url||item.receipt_url||"");
          if(linkUrl.indexOf("https://")===0){
            var link=document.createElement("a");link.href=linkUrl;link.target="_blank";link.rel="noopener noreferrer";
            link.className="inline-block text-sm text-cyan-300 underline mt-2";link.textContent="Open receipt / explorer reference";card.appendChild(link);
          }
          list.appendChild(card);
        });
      }).catch(function(){
        // Keep the static disclosure in place; never relabel or invent a zero balance on error.
      });
  }
  function syncDashboardMobileNav(){
    var aside=Array.prototype.slice.call(document.querySelectorAll("#root aside")).find(function(el){
      var nav=el.querySelector("nav");
      return nav && /overview/i.test(nav.textContent||"") && /portfolio/i.test(nav.textContent||"");
    });
    var toggle=document.getElementById("co-dashboard-mobile-toggle");
    if(!aside){
      if(toggle)toggle.remove();
      return;
    }
    aside.id="co-dashboard-section-nav";
    var nav=aside.querySelector("nav");
    if(nav){
      nav.setAttribute("aria-label","Dashboard sections");
      Array.prototype.forEach.call(nav.querySelectorAll("button"),function(button){
        var selected=String(button.className||"").indexOf("bg-[#FFD700]")!==-1;
        if(selected)button.setAttribute("aria-current","page");
        else button.removeAttribute("aria-current");
      });
    }
    var parent=aside.parentElement;
    if(!parent)return;
    if(!toggle){
      toggle=document.createElement("button");
      toggle.id="co-dashboard-mobile-toggle";
      toggle.type="button";
      toggle.setAttribute("aria-controls","co-dashboard-section-nav");
      toggle.setAttribute("aria-expanded","false");
      toggle.textContent="Open dashboard sections";
      parent.insertBefore(toggle,aside);
    }else if(toggle.parentElement!==parent){
      parent.insertBefore(toggle,aside);
    }
    var open=aside.classList.contains("co-dashboard-nav-open");
    toggle.setAttribute("aria-expanded",open?"true":"false");
    var label=open?"Close dashboard sections":"Open dashboard sections";if(toggle.textContent!==label)toggle.textContent=label;
  }
  function start(){
    installStyles();applyDisabledState(document);syncMenuState();syncDashboardMobileNav();updatePayoutSummary();
    document.addEventListener("click",function(event){
      var toggle=event.target&&event.target.closest?event.target.closest("#co-dashboard-mobile-toggle"):null;
      if(toggle){
        var aside=document.getElementById("co-dashboard-section-nav");
        if(aside){
          var open=!aside.classList.contains("co-dashboard-nav-open");
          aside.classList.toggle("co-dashboard-nav-open",open);
          toggle.setAttribute("aria-expanded",open?"true":"false");
          var label=open?"Close dashboard sections":"Open dashboard sections";if(toggle.textContent!==label)toggle.textContent=label;
        }
        return;
      }
      var item=event.target&&event.target.closest?event.target.closest("#co-dashboard-section-nav nav button"):null;
      if(item){
        var aside=document.getElementById("co-dashboard-section-nav");
        var button=document.getElementById("co-dashboard-mobile-toggle");
        if(aside)aside.classList.remove("co-dashboard-nav-open");
        if(button){button.setAttribute("aria-expanded","false");button.textContent="Open dashboard sections";}
      }
    },true);
    var observer=new MutationObserver(function(records){
      records.forEach(function(record){
        if(record.type==="childList")record.addedNodes.forEach(function(node){if(node&&node.nodeType===1)applyDisabledState(node);});
      });
      syncMenuState();
      syncDashboardMobileNav();
    });
    if(document.body)observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
    setTimeout(applyDisabledState,500);
    setTimeout(applyDisabledState,1500);
    setTimeout(updatePayoutSummary,1800);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();