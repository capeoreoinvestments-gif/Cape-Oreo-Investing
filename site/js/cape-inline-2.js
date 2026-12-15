
/* Cape Oreo - Canonical wiring. React owns Login / Register / Dashboard / Plans / Payouts / FAQ / Terms / Privacy / Risk.
   This script ONLY handles what React does not own: in-page Search, mobile Menu, About fallback, Escape to close modals,
   Terms/Risk gate before registration, and a ledger notice in the Editor.
   No second auth. No duplicate handlers. No embeds. */
(function(){
  var termsAccepted = false;
  try{ termsAccepted = localStorage.getItem('cape-oreo-terms-accepted-v2')==='1'; }catch(e){}
  window.CO_TERMS_ACCEPTED = termsAccepted;
  function showTermsGate(onAccept){
    if(document.getElementById('co-terms-gate')) return;
    var m=document.createElement('div'); m.id='co-terms-gate';
    m.style.cssText='position:fixed;inset:0;z-index:100002;background:rgba(0,0,0,.86);display:flex;align-items:center;justify-content:center;padding:14px;overflow-y:auto;';
    m.innerHTML='<div style="background:#141414;border:1px solid #333;border-radius:18px;padding:22px;max-width:480px;width:100%;color:#fff;font-family:Manrope,sans-serif;max-height:85vh;overflow:auto;"><h2 style="margin:0;">Before you register</h2><p style="color:#9CA3AF;font-size:13px;line-height:1.6;">No returns are promised. Market values can change. Crypto and gold prices can fall. Read the Terms, Privacy Policy, and Risk Disclosure in the footer before you continue.</p><label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0;font-size:14px;"><input id="co-t1" type="checkbox"> <span>I am 18 or older and in an eligible jurisdiction.</span></label><label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0;font-size:14px;"><input id="co-t2" type="checkbox"> <span>I have read and accept the Terms and Privacy Policy.</span></label><label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0;font-size:14px;"><input id="co-t3" type="checkbox"> <span>I understand the Risk Disclosure. Targets are not guaranteed and I can lose money.</span></label><p id="co-t-msg" style="color:#FBBF24;font-size:13px;"></p><button id="co-t-accept" style="width:100%;background:#D4AF37;color:#000;border:0;padding:12px;border-radius:999px;font-weight:800;cursor:pointer;">Continue to Register</button><button id="co-t-close" style="width:100%;background:transparent;color:#9CA3AF;border:0;padding:10px;cursor:pointer;">Cancel</button></div>';
    document.body.appendChild(m); document.body.style.overflow='hidden'; m.addEventListener('click', function(e){ if(e.target===m){ document.body.style.overflow=''; m.remove(); } });
    document.getElementById('co-t-close').onclick=function(){ document.body.style.overflow=''; m.remove(); };
    document.getElementById('co-t-accept').onclick=function(){
      var ok = document.getElementById('co-t1').checked && document.getElementById('co-t2').checked && document.getElementById('co-t3').checked;
      if(!ok){ document.getElementById('co-t-msg').textContent='Please tick all three boxes to continue.'; return; }
      window.CO_TERMS_ACCEPTED=true; try{ localStorage.setItem('cape-oreo-terms-accepted-v2','1'); }catch(e){}
      document.body.style.overflow=''; m.remove(); if(onAccept) onAccept();
    };
  }
  document.addEventListener('click', function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest('button,a') : null;
    if(!el) return;
    var txt = (el.textContent||'').trim().toLowerCase();
    var isReg = (txt==='register' || txt==='start investing' || txt.indexOf('claim')===0);
    if(!isReg) return;
    if(window.CO_TERMS_ACCEPTED) return;
    ev.preventDefault(); ev.stopPropagation();
    showTermsGate(function(){ setTimeout(function(){ el.click(); }, 50); });
  }, true);
  function openSearch(){
    if(document.getElementById('co-search')) return;
    var m=document.createElement('div'); m.id='co-search';
    m.style.cssText='position:fixed;inset:0;z-index:100002;background:rgba(0,0,0,.86);display:flex;align-items:flex-start;justify-content:center;padding:14px;padding-top:80px;overflow-y:auto;';
    m.innerHTML='<div style="background:#141414;border:1px solid #333;border-radius:18px;padding:18px;max-width:520px;width:100%;color:#fff;font-family:Manrope,sans-serif;max-height:85vh;overflow-y:auto;box-sizing:border-box;"><h2 style="margin:0;">Search</h2><input id="co-s-input" placeholder="Try: withdrawals, Starter, payouts, referral..." style="width:100%;padding:12px;border-radius:10px;border:1px solid #333;background:#0A0A0A;color:#fff;margin:12px 0;box-sizing:border-box;"><div id="co-s-results" style="font-size:14px;color:#D1D5DB;"></div><button id="co-s-close" style="width:100%;background:transparent;color:#9CA3AF;border:0;padding:10px;cursor:pointer;margin-top:8px;">Close</button></div>';
    document.body.appendChild(m);
    document.getElementById('co-s-close').onclick=function(){ document.body.style.overflow=''; m.remove(); };
    m.addEventListener('click', function(e){ if(e.target===m){ document.body.style.overflow=''; m.remove(); } });
    var input=document.getElementById('co-s-input'); input.focus();
    var index=[
      {t:'When can I use my account?', s:'section-faq'}, {t:'Are withdrawals available?', s:'section-faq'},
      {t:'Are deposits enabled?', s:'section-faq'}, {t:'Is identity verification available?', s:'section-faq'},
      {t:'Starter tier - $500 to $4,999 reference range - not a deposit requirement', s:'section-plans'},
      {t:'Growth tier - $5,000 to $19,999 reference range - not a deposit requirement', s:'section-plans'},
      {t:'Premium tier - $20,000 to $99,999 reference range - not a deposit requirement', s:'section-plans'},
      {t:'Elite tier - $100,000+ reference range - not a deposit requirement', s:'section-plans'},
      {t:'Historical payout receipts - not owner-verified', s:'section-payouts'},
      {t:'Referral rewards programme currently inactive', s:'section-referral'},
      {t:'Calculator - try an amount', s:'section-top'},
      {t:'Terms', s:'footer'}, {t:'Privacy', s:'footer'}, {t:'Risk Disclosure', s:'footer'}
    ];
    function render(q){
      var box=document.getElementById('co-s-results'); if(!box) return;
      q=(q||'').toLowerCase().trim();
      if(!q){ box.innerHTML='<p style="color:#9CA3AF;">Type to search FAQ, plans, payouts, and referral.</p>'; return; }
      var hits=index.filter(function(x){ return x.t.toLowerCase().indexOf(q)>-1; });
      if(!hits.length){ box.innerHTML='<p>No match. Try withdrawals, Starter, payouts, or referral.</p>'; return; }
      box.innerHTML = hits.map(function(h){ return '<button data-sec="'+h.s+'" style="display:block;width:100%;text-align:left;background:#0A0A0A;color:#fff;border:1px solid #222;border-radius:10px;padding:10px;margin:6px 0;cursor:pointer;">'+h.t+'</button>'; }).join('');
      box.querySelectorAll('button').forEach(function(b){ b.onclick=function(){ var sec=b.getAttribute('data-sec'); m.remove(); var el=document.getElementById(sec) || document.querySelector('footer'); if(el) el.scrollIntoView({behavior:'smooth'}); }; });
    }
    input.addEventListener('input', function(){ render(input.value); }); render('');
  }
  function wireSearchAndMenu(){
    document.querySelectorAll('button').forEach(function(b){
      if(b.dataset && b.dataset.coWired) return; // FIX: dedupe — was adding a 2nd listener on the 2s re-run, so Menu toggled twice (= looked dead) and Search fired twice
      var label = b.getAttribute('aria-label')||'';
      if(label==='Search'){ if(b.dataset) b.dataset.coWired='1'; b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); openSearch(); }); }
      if(label==='Menu'){
        if(b.dataset) b.dataset.coWired='1';
        b.addEventListener('click', function(e){
          e.preventDefault(); e.stopPropagation();
          var header = b.closest('header');
          var nav = header ? header.querySelector('nav') : document.querySelector('nav');
          if(nav){ nav.classList.toggle('co-menu-open'); nav.style.display = nav.classList.contains('co-menu-open') ? 'flex' : ''; nav.style.flexWrap='wrap'; }
          else { window.scrollTo({top:0, behavior:'smooth'}); }
        });
      }
    });
    document.querySelectorAll('button,a').forEach(function(el){
      if(el.dataset && el.dataset.coWiredAbout) return;
      if((el.textContent||'').trim().toLowerCase()==='about'){ if(el.dataset) el.dataset.coWiredAbout='1';
        el.addEventListener('click', function(){
          setTimeout(function(){
            var modalOpen = document.querySelector('[role="dialog"], #co-search, #co-terms-gate');
            if(!modalOpen){ var f=document.querySelector('footer'); if(f) f.scrollIntoView({behavior:'smooth'}); }
          }, 250);
        });
      }
    });
  }
  document.addEventListener('keydown', function(e){
    if(e.key==='Escape'){
      ['co-search','co-terms-gate'].forEach(function(id){ var el=document.getElementById(id); if(el) el.remove(); });
    }
  });
  var obs = new MutationObserver(function(){
    var candidates = Array.from(document.querySelectorAll('div,h2')).filter(function(n){ return (n.textContent||'').trim()==='Site Editor' || (n.textContent||'').trim()==='Admin Editor'; });
    if(candidates.length && !document.getElementById('co-ledger-note')){
      var note=document.createElement('p'); note.id='co-ledger-note';
      note.style.cssText='font-size:12px;color:#FBBF24;margin:8px 0;';
      note.textContent='Ledger rule: balances are computed from ledger entries. Direct balance typing is blocked. Edits create an audit entry.';
      var parent=candidates[0].parentElement; if(parent) parent.appendChild(note);
    }
  });
  if(document.body) obs.observe(document.body, {childList:true, subtree:true});
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', wireSearchAndMenu);
  else wireSearchAndMenu();
  setTimeout(wireSearchAndMenu, 2000);
})();
