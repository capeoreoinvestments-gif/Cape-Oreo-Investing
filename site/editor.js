var S={site:{},texts:{},faqItems:[],editorPlans:[],editorPayouts:[],depositWallets:[]};
var unlocked=false, ownerToken="";
const TRUSTED_API_ORIGIN="https://cape-oreo-backend-3.onrender.com";
function backend(){return TRUSTED_API_ORIGIN;}
function frontend(){return document.getElementById("frontendUrl").value.trim()||window.location.origin+"/";}
async function sha(s){var b=await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));return Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");}
async function api(path, opts){var r=await fetch(backend()+path,{...(opts||{}),headers:{"Content-Type":"application/json",...(ownerToken?{"X-Owner-Token":ownerToken}:{}),...((opts&&opts.headers)||{})}});var t=await r.text();if(r.status===401&&ownerToken){ownerToken="";unlocked=false;var msg=document.getElementById("unlockMsg");if(msg)msg.textContent="Owner session expired. Unlock again to continue.";}try{var j=JSON.parse(t);if(!r.ok&&j.ok!==true)j.ok=false;return j}catch(e){return {ok:false,error:t.slice(0,300)||("HTTP "+r.status)}}}
function showTab(name){document.querySelectorAll("#tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));["live","visual","plans","payouts","wallets","clients","click"].forEach(n=>document.getElementById("tab-"+n).classList.toggle("hidden",n!==name));}
async function wakeBackend(){document.getElementById("backendPill").textContent="Backend: waking… (up to 60s)";document.getElementById("backendPill").className="pill warn";for(let i=0;i<12;i++){try{let j=await api("/api/health");if(j.ok){document.getElementById("backendPill").textContent="Backend: ONLINE ✓";document.getElementById("backendPill").className="pill ok";return true}}catch(e){}await new Promise(r=>setTimeout(r,5000));}document.getElementById("backendPill").textContent="Backend: still sleeping / unreachable";document.getElementById("backendPill").className="pill bad";return false;}
async function unlock(){var p=document.getElementById("passcode").value;if(!p){alert("Enter passcode");return}var ownerHash=await sha(p);var j=await api("/api/owner/verify",{method:"POST",body:JSON.stringify({ownerHash})});if(j.ok&&j.ownerToken){ownerToken=j.ownerToken;unlocked=true;document.getElementById("unlockMsg").textContent="Unlocked ✓ — you can now publish.";document.getElementById("unlockMsg").style.color="#86efac";await loadAll();}else{unlocked=false;alert("Incorrect passcode");}}
async function loadAll(){
  try{
    var j=await api("/api/editor/current");
    if(!j||j.ok!==true)throw Error(j&&(j.error||j.message)||"Owner editor snapshot could not be loaded.");
    var snap=j.snapshot||j.settings||j;
    S.site=snap.site||{};
    S.texts=snap.texts||{};
    S.faqItems=Array.isArray(snap.faqItems)?snap.faqItems:[];
    S.editorPlans=Array.isArray(snap.editorPlans)?snap.editorPlans:[];
    S.editorPayouts=Array.isArray(snap.editorPayouts)?snap.editorPayouts:[];
    S.depositWallets=Array.isArray(snap.depositWallets)?snap.depositWallets:(Array.isArray(snap.wallets)?snap.wallets:[]);
    if(!S.editorPlans.length){
      var plansResult=await api("/api/plans");
      if(plansResult&&plansResult.ok===true&&Array.isArray(plansResult.plans))S.editorPlans=plansResult.plans.map(function(p){
        return typeof p==="string"?{name:p}:{name:p.name,min:p.min_deposit,max:"",duration:p.duration||"",roi:p.target_return||"No fixed return promised"};
      });
    }
    // Always merge the canonical payout inventory. Snapshot-only entries are drafts;
    // collection entries include historical receipts already stored by the backend.
    var payoutResult=await api("/api/payouts/all");
    if(payoutResult&&payoutResult.ok===true&&Array.isArray(payoutResult.payouts)){
      var seen={};
      S.editorPayouts.concat(payoutResult.payouts).forEach(function(p){
        var key=String(p.tx_hash||p.hash||p.url||p.receipt_number||"").trim().toLowerCase();
        if(!key)key="draft:"+String(p.amount||"")+":"+String(p.status||"");
        if(!seen[key]){seen[key]=true;}
      });
      var merged=[],added={};
      S.editorPayouts.concat(payoutResult.payouts).forEach(function(p){
        var key=String(p.tx_hash||p.hash||p.url||p.receipt_number||"").trim().toLowerCase();
        if(!key)key="draft:"+String(p.amount||"")+":"+String(p.status||"");
        if(!added[key]){added[key]=true;merged.push(p);}
      });
      S.editorPayouts=merged;
    }
    if(!S.depositWallets.length){
      var walletsResult=await api("/api/wallets");
      if(walletsResult&&walletsResult.ok===true&&Array.isArray(walletsResult.wallets))S.depositWallets=walletsResult.wallets;
    }
    fillForms();
    document.getElementById("rawJson").value=JSON.stringify(S,null,2);
    loadClients();
    testLive();
  }catch(e){
    alert("Could not load editor data: "+(e.message||String(e))+". Your saved data has not been changed.");
  }
}
function fillForms(){
  document.getElementById("f-heroTitle").value=S.texts.homeHeroTitle||S.texts.heroTitle||S.site.heroTitle||"";
  document.getElementById("f-announcement").value=S.texts.homeHeroBadge||S.texts.announcement||S.site.announcement||"";
  document.getElementById("f-heroSub").value=S.texts.homeHeroSubtitle||S.texts.heroSubtitle||S.texts.heroSub||S.site.heroSubtitle||"";
  document.getElementById("f-heroBtn1").value=S.texts.homeHeroButton1||S.texts.heroButton1||S.site.heroButton1||"";
  document.getElementById("f-heroBtn2").value=S.texts.homeHeroButton2||S.texts.heroButton2||S.site.heroButton2||"";
  var stats=S.site.heroStats||[];if(!stats.length){for(var n=1;n<=3;n++)stats.push({value:S.texts["homeHeroStat"+n+"Value"]||"",label:S.texts["homeHeroStat"+n+"Label"]||""});}document.getElementById("f-heroStats").value=stats.map(x=> (x.value||"")+" | "+(x.label||"")).join("\n");
  document.getElementById("f-supportEmail").value=S.site.supportEmail||"";
  renderFaq();renderPlans();renderPayouts();renderWallets();
}
function collect(){ // form -> S
  var title=document.getElementById("f-heroTitle").value, badge=document.getElementById("f-announcement").value, subtitle=document.getElementById("f-heroSub").value, button1=document.getElementById("f-heroBtn1").value, button2=document.getElementById("f-heroBtn2").value;
  S.texts.homeHeroTitle=title;S.texts.homeHeroBadge=badge;S.texts.homeHeroSubtitle=subtitle;S.texts.homeHeroButton1=button1;S.texts.homeHeroButton2=button2;
  S.site.heroTitle=title;S.site.announcement=badge;S.site.heroSubtitle=subtitle;S.site.heroButton1=button1;S.site.heroButton2=button2;
  S.site.heroStats=document.getElementById("f-heroStats").value.split("\n").filter(Boolean).map(l=>{var p=l.split("|");return {value:(p[0]||"").trim(),label:(p[1]||"").trim()}});
  S.site.heroStats.forEach(function(x,i){if(i<3){S.texts["homeHeroStat"+(i+1)+"Value"]=x.value;S.texts["homeHeroStat"+(i+1)+"Label"]=x.label;}});
  S.site.supportEmail=document.getElementById("f-supportEmail").value;
  // plans/payouts/wallets/faq already synced via render functions on input
  return S;
}
function renderFaq(){var el=document.getElementById("faqMini");el.innerHTML=S.faqItems.map((f,i)=>'<div class="item"><label>Q</label><input data-faq-q="'+i+'" value="'+esc(f.q||"")+'" data-bind="faq-q" data-index="'+i+'"><label>A</label><textarea data-faq-a="'+i+'" rows="2" data-bind="faq-a" data-index="'+i+'">'+esc(f.a||"")+'</textarea><button class="del" data-action="remove-faq" data-index="'+i+'">✕</button></div>').join("")||"<p class='muted'>No FAQs yet.</p>"}
function addFaq(){S.faqItems.push({q:"",a:""});renderFaq()}
function renderPlans(){var el=document.getElementById("plansList");el.innerHTML=S.editorPlans.map((p,i)=>'<div class="item"><button class="del" data-action="remove-plan" data-index="'+i+'">✕</button><label>Plan Name</label><input value="'+esc(p.name||"")+'" data-bind="plan-name" data-index="'+i+'"><div class="row"><div><label>Min $</label><input type="number" value="'+(p.min??p.min_deposit??"")+'" data-bind="plan-min" data-index="'+i+'"></div><div><label>Max $ (optional)</label><input type="number" value="'+(p.max??"")+'" data-bind="plan-max" data-index="'+i+'"></div></div><div class="row"><div><label>Duration</label><input value="'+esc(p.duration||"")+'" data-bind="plan-duration" data-index="'+i+'"></div><div><label>Published return terms (optional)</label><input value="'+esc(p.roi||p.target_return||"")+'" data-bind="plan-roi" data-index="'+i+'"></div></div><label>Description</label><textarea rows="2" data-bind="plan-description" data-index="'+i+'">'+esc(p.description||"")+'</textarea></div>').join("")}
function addPlan(){S.editorPlans.push({name:"New Plan",min:500,max:5000,duration:"12 months",roi:"No fixed return promised",description:""});renderPlans()}
function renderPayouts(){var el=document.getElementById("payoutsList");el.innerHTML=S.editorPayouts.map((p,i)=>{var oldHash=String(p.hash||"");var hashValue=p.tx_hash||p.transaction_hash||(/^(?:0x)?[a-fA-F0-9]{20,}$/.test(oldHash)?oldHash:"");var urlValue=p.url||p.receipt_url||p.explorer_url||(/^https:\/\//i.test(oldHash)?oldHash:"");return '<div class="item"><button class="del" data-action="remove-payout" data-index="'+i+'">✕</button><label>Amount (e.g. 12500)</label><input value="'+esc(String(p.amount||""))+'" data-bind="payout-amount" data-index="'+i+'"><label>Transaction hash</label><input value="'+esc(hashValue)+'" placeholder="Paste the full transaction hash" data-bind="payout-hash" data-index="'+i+'"><label>Explorer / receipt URL (HTTPS required)</label><input value="'+esc(urlValue)+'" placeholder="Paste the public explorer or receipt link" data-bind="payout-url" data-index="'+i+'"><label>Internal status</label><input value="'+esc(p.status||"Historical receipt — not owner verified")+'" data-bind="payout-status" data-index="'+i+'"><label>Classification</label><div class="muted">Historical receipt — not owner verified. This editor will not upgrade it to an owner-verified payout.</div></div>'}).join("")||"<p class='muted'>No payout receipts yet.</p>"}
function addPayout(){S.editorPayouts.push({amount:"",status:"Historical receipt — not owner verified",url:"",tx_hash:"",hash:"",record_type:"historical_receipt",published:true,verified_by_owner:false});renderPayouts()}
function renderWallets(){var el=document.getElementById("walletsList");el.innerHTML=S.depositWallets.map((w,i)=>'<div class="item"><button class="del" data-action="remove-wallet" data-index="'+i+'">✕</button><div class="row"><div><label>Symbol</label><input value="'+esc(w.symbol||"")+'" data-bind="wallet-symbol" data-index="'+i+'"></div><div><label>Name</label><input value="'+esc(w.name||"")+'" data-bind="wallet-name" data-index="'+i+'"></div></div><label>Address</label><input value="'+esc(w.address||"")+'" data-bind="wallet-address" data-index="'+i+'"><label>Network</label><input value="'+esc(w.network||"")+'" data-bind="wallet-network" data-index="'+i+'"></div>').join("")||"<p class='muted'>No wallets yet.</p>"}
function addWallet(){S.depositWallets.push({symbol:"USDT",name:"Tether",address:"",network:"TRC20",enabled:true});renderWallets()}
function esc(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;")}
function applyRaw(){try{var v=JSON.parse(document.getElementById("rawJson").value);S=v;fillForms();alert("Raw JSON applied to form. Publish to save.")}catch(e){alert("Invalid JSON: "+e.message)}}
async function publishAll(){
  if(!unlocked){alert("Unlock with passcode first.");return;}
  collect();
  var addedReceipts=0,addedVerified=0,alreadyRecorded=0,skipped=0,issues=[];
  try{
    var settingsResult=await api("/api/editor/publish",{method:"POST",body:JSON.stringify({ownerToken:ownerToken,settings:S})});
    if(!settingsResult||settingsResult.ok!==true)throw Error(settingsResult&&(settingsResult.error||settingsResult.message)||"Website settings could not be saved.");

    var plans=(S.editorPlans||[]).map(function(p){
      return {name:String(p.name||"").trim(),min_deposit:Number(p.min??p.min_deposit??0),target_return:String(p.roi??p.target_return??"No fixed return promised"),duration:String(p.duration||"")};
    }).filter(function(p){return p.name&&Number.isFinite(p.min_deposit)&&p.min_deposit>0;});
    if(!plans.length)throw Error("No valid investment plans were found. Plans were not overwritten.");
    var walletSave=await api("/api/wallets",{method:"POST",body:JSON.stringify({wallets:S.depositWallets||[],ownerToken:ownerToken})});
    if(!walletSave||walletSave.ok!==true)throw Error(walletSave&&(walletSave.error||walletSave.message)||"Wallets could not be saved.");

    var extractHash=function(p){
      var candidates=[p.tx_hash,p.transaction_hash,p.hash,p.url,p.receipt_url,p.explorer_url];
      for(var c=0;c<candidates.length;c++){
        var v=String(candidates[c]||"").trim();
        if(!v)continue;
        var m=v.match(/(?:transaction|tx|txid|transaction_id)[=/]([a-fA-F0-9]{20,})/i)||v.match(/[?&](?:txid|hash)=([a-fA-F0-9]{20,})/i)||v.match(/\/([a-fA-F0-9]{32,})(?:[/?#]|$)/i);
        if(m)return m[1];
        if(/^(?:0x)?[a-fA-F0-9]{20,}$/.test(v))return v.replace(/^0x/i,"");
      }
      return "";
    };
    for(var i=0;i<(S.editorPayouts||[]).length;i++){
      var p=S.editorPayouts[i]||{};
      var rawUrl=String(p.url||p.receipt_url||p.explorer_url||(/^https:\/\//i.test(String(p.hash||""))?p.hash:"")).trim();
      var hash=extractHash(p);
      var amount=Number(String(p.amount??"").replace(/[$,\s]/g,""));
      if(!hash||hash.length<20||!Number.isFinite(amount)||amount<=0||!/^https:\/\//i.test(rawUrl)){
        skipped++;
        issues.push("Receipt "+(i+1)+": needs a positive amount, full transaction hash and HTTPS explorer/receipt URL.");
        continue;
      }
      var isExplicitlyVerified=p.record_type==="verified_payout"&&p.verified_by_owner===true&&String(p.verification_note||"").trim().length>=12;
      var record={
        ownerToken:ownerToken,amount:amount,currency:String(p.currency||p.asset||"USDT").toUpperCase(),
        tx_hash:hash,url:rawUrl,published:true,
        record_type:isExplicitlyVerified?"verified_payout":"historical_receipt",
        verified_by_owner:isExplicitlyVerified
      };
      var receiptNo=p.receipt_number??p.receiptNumber;
      if(receiptNo!==undefined&&receiptNo!==null&&String(receiptNo)!=="")record.receipt_number=receiptNo;
      if(isExplicitlyVerified)record.verification_note=String(p.verification_note).trim();
      var savePayout=await api("/api/payouts",{method:"POST",body:JSON.stringify(record)});
      if(savePayout&&savePayout.ok===true){
        if(isExplicitlyVerified)addedVerified++;else addedReceipts++;
      }else if(savePayout&&/already recorded/i.test(String(savePayout.error||""))){
        alreadyRecorded++;
      }else{
        skipped++;
        issues.push("Record "+(i+1)+": "+String(savePayout&&(savePayout.error||savePayout.message)||"could not be saved"));
      }
    }

    var check=await api("/api/site/settings");
    if(!check||check.ok!==true||!check.snapshot||!check.snapshot.texts)throw Error("Save requests returned successfully, but public website settings could not be read back.");
    var liveTexts=check.snapshot.texts;
    var expectedTitle=S.texts.homeHeroTitle??"",expectedSubtitle=S.texts.homeHeroSubtitle??"",expectedBadge=S.texts.homeHeroBadge??"";
    if(liveTexts.homeHeroTitle!==expectedTitle||liveTexts.homeHeroSubtitle!==expectedSubtitle||liveTexts.homeHeroBadge!==expectedBadge)throw Error("Public website read-back did not match the submitted hero text. No success confirmation issued.");
    var publicReceipts=Array.isArray(check.snapshot.editorPayouts)?check.snapshot.editorPayouts:[];
    var publicReceiptUrls={};
    publicReceipts.forEach(function(p){var u=String(p.url||p.receipt_url||"").trim();if(u)publicReceiptUrls[u]=true;});
    var missingPublicReceipts=[];
    (S.editorPayouts||[]).forEach(function(p,i){
      var isVerified=p&&p.record_type==="verified_payout"&&p.verified_by_owner===true&&String(p.verification_note||"").trim().length>=12;
      if(isVerified)return;
      var u=String(p&&(p.url||p.receipt_url||p.explorer_url||(/^https:\/\//i.test(String(p.hash||""))?p.hash:""))||"").trim();
      var h=extractHash(p||{});
      if(h&&/^https:\/\//i.test(u)&&!publicReceiptUrls[u])missingPublicReceipts.push(i+1);
    });
    if(missingPublicReceipts.length)throw Error("Historical receipts are in the owner inventory but not yet visible in the public website read-back: records "+missingPublicReceipts.join(", ")+".");

    var planCheck=await api("/api/plans");
    if(!planCheck||planCheck.ok!==true||!Array.isArray(planCheck.plans)||planCheck.plans.length!==plans.length)throw Error("Plan save could not be verified by reading the active plans back.");
    var storedPlanMap={};
    planCheck.plans.forEach(function(actual){storedPlanMap[String(actual.name||"").toLowerCase()]=actual;});
    var planMismatch=plans.some(function(expected){
      var actual=storedPlanMap[expected.name.toLowerCase()]||{};
      return !actual.name||Number(actual.min_deposit)!==expected.min_deposit;
    });
    if(planMismatch)throw Error("The active plan names or lower reference values do not match the editor draft.");
    var publicPlans=check.snapshot.editorPlans;
    if(!Array.isArray(publicPlans)||publicPlans.length!==plans.length)throw Error("Homepage plan read-back is missing or has a different number of tiers.");
    var publicPlanMismatch=plans.some(function(expected,index){
      var actual=publicPlans[index]||{};
      var source=S.editorPlans[index]||{};
      var expectedMax=source.max==null||source.max===""?null:Number(source.max);
      var actualMax=actual.max==null?null:Number(actual.max);
      return String(actual.name||"")!==expected.name||Number(actual.min)!==expected.min_deposit||actualMax!==expectedMax;
    });
    if(publicPlanMismatch)throw Error("Homepage plan names or reference ranges do not match the editor draft.");
    var walletCheck=await api("/api/wallets");
    if(!walletCheck||walletCheck.ok!==true||!Array.isArray(walletCheck.wallets)||walletCheck.wallets.length!==(S.depositWallets||[]).length)throw Error("Wallet save could not be verified by reading the wallet list back.");

    var payoutCheck=await api("/api/payouts/all");
    if(!payoutCheck||payoutCheck.ok!==true||!Array.isArray(payoutCheck.payouts))throw Error("Payout records were submitted, but the owner payout inventory could not be read back.");
    var savedHashes={};
    payoutCheck.payouts.forEach(function(p){var h=String(p.tx_hash||p.hash||"").toLowerCase();if(h)savedHashes[h]=p;});
    var missing=[];
    (S.editorPayouts||[]).forEach(function(p,i){var h=extractHash(p);if(h&&!savedHashes[h.toLowerCase()])missing.push(i+1);});
    if(missing.length)issues.push("Payout records not confirmed in storage: "+missing.join(", "));

    document.getElementById("rawJson").value=JSON.stringify(S,null,2);
    var msg="Publish verified. Website settings, "+plans.length+" plans and "+(S.depositWallets||[]).length+" wallets were read back successfully. Historical payout receipts added (not verified): "+addedReceipts+". New owner-verified payouts: "+addedVerified+". Already recorded: "+alreadyRecorded+". Skipped: "+skipped+".";
    if(issues.length)msg+="\nDetails: "+issues.join(" | ");
    alert(msg+"\nReloading the live preview.");
    reloadPreview();
  }catch(e){
    alert("Publish not fully verified: "+(e.message||String(e))+". Some sections may have saved, but do not assume all changes are live. Reload the editor and check each section before retrying.");
  }
}
async function loadClients(){var el=document.getElementById("clientsList");el.innerHTML="Loading…";var j=await api("/api/admin/users");if(!j||j.ok!==true){el.innerHTML="<p class=\"muted\">Could not load users. Unlock the editor and check the backend connection.</p>";return;}var recs=(j.users||[]).map(function(u){return {value:u};});window._clients=recs;renderClients();}
function renderClients(){var el=document.getElementById("clientsList");var recs=window._clients||[];var q=(document.getElementById("clientSearch").value||"").toLowerCase();var filt=recs.filter(r=>{var v=r.value||r;return JSON.stringify(v).toLowerCase().includes(q)});el.innerHTML="<p class='muted'>"+filt.length+" clients (showing filtered)</p>"+filt.slice(0,50).map(r=>{var v=r.value||r;return '<div class="item"><b>'+esc(v.name||v.fullName||"—")+'</b><br><small>'+esc(v.email||"")+'</small><br><small>Status: '+esc(v.status||"Pending")+' · Balance: $'+esc((v.dashboardLive&&v.dashboardLive.balance)??v.balance??v.totalBalance??"0.00")+'</small><div style="display:flex;gap:6px;margin-top:8px"><button class="btn-green" data-owner-email="'+esc(v.email||"")+'" data-owner-status="Success">Approve</button><button class="btn-dark" data-owner-email="'+esc(v.email||"")+'" data-owner-status="Pending">Pending</button></div></div>'}).join("");el.querySelectorAll("button[data-owner-email][data-owner-status]").forEach(function(button){button.addEventListener("click",function(){setStatus(button.getAttribute("data-owner-email"),button.getAttribute("data-owner-status"));});});}
async function setStatus(email,status){if(!unlocked){alert("Unlock first");return}var j=await api("/api/registration/status",{method:"POST",body:JSON.stringify({email,status,ownerToken})});alert(j.message||j.error||"Done");loadClients();}
async function wakeAndRetest(){
  var ready=await wakeBackend();
  if(ready) await testLive();
}
function marketError(j){
  if(!j||typeof j!=="object") return "";
  var pieces=[];
  if(j.upstream_status) pieces.push("upstream HTTP "+j.upstream_status);
  if(j.upstream_detail) pieces.push(String(j.upstream_detail).slice(0,180));
  if(j.error) pieces.push(String(j.error).slice(0,180));
  return pieces.join(" · ");
}
function unwrapMarketPayload(j){
  var d=j;
  for(var i=0;i<4;i++){
    if(d&&typeof d==="object"&&!Array.isArray(d)&&d.data!==undefined&&d.data!==null){
      if(d.data.total_market_cap || Array.isArray(d.data)) return d.data;
      d=d.data;
    }else break;
  }
  return d;
}
function marketResponseIsStale(j){
  var d=j;
  for(var i=0;i<5&&d&&typeof d==="object";i++){
    if(d.stale===true)return true;
    if(d.data&&typeof d.data==="object"){d=d.data;continue;}
    break;
  }
  return false;
}
async function testLive(){
  var tests=[
    {name:"Backend Health",path:"/api/health",check:j=>j&&j.ok===true?{ok:true,val:"API healthy · "+(j.database||"backend")+" connected"}:{ok:false,val:j.error||j.message||"Health response not valid"}},
    {name:"Global Market",path:"/api/market/coingecko/global",check:j=>{
      var d=unwrapMarketPayload(j);
      var cap=d&&d.total_market_cap?d.total_market_cap.usd:null;
      var value=cap===null||cap===undefined||cap===""?NaN:Number(cap);
      return Number.isFinite(value)&&value>0
        ?{ok:true,val:"Market cap $"+(value/1e12).toFixed(2)+"T"+(d.market_cap_change_percentage_24h_usd!=null?" · 24h "+Number(d.market_cap_change_percentage_24h_usd).toFixed(2)+"%":"")}
        :{ok:false,val:"No usable global market-cap value"+(marketError(j)?" · "+marketError(j):"")};
    }},
    {name:"Top Coins",path:"/api/market/coingecko/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=3&page=1",check:j=>{
      var d=unwrapMarketPayload(j);
      var a=Array.isArray(d)?d:[];
      var usable=a.filter(x=>x&&x.current_price!==null&&x.current_price!==undefined&&Number(x.current_price)>0);
      var first=usable[0];
      if(first) return {ok:true,val:first.name+" · $"+Number(first.current_price).toLocaleString()+" · "+usable.length+" priced coins"};
      var err=marketError(j);
      if(j&&(j.upstream_status===401||j.upstream_status===403||j.upstream_status===429))
        err=(err?err+" · ":"")+"Configure COINGECKO_DEMO_API_KEY in Render";
      return {ok:false,val:"No usable coin prices returned"+(err?" · "+err:"")};
    }},
    {name:"Fear & Greed",path:"/api/market/fng/",check:j=>{
      var d=unwrapMarketPayload(j);var v=d&&Array.isArray(d.data)?d.data[0]:(d&&d[0]?d[0]:null);
      return v&&v.value!==null&&v.value!==undefined
        ?{ok:true,val:v.value+" — "+(v.value_classification||"classification unavailable")}
        :{ok:false,val:"No Fear & Greed reading"+(marketError(j)?" · "+marketError(j):"")};
    }},
    {name:"Binance BTC",path:"/api/market/binance/ticker/24hr?symbol=BTCUSDT",check:j=>{
      var p=j&&(j.lastPrice!==undefined?j.lastPrice:(j.last_price!==undefined?j.last_price:j.price));
      var value=p===null||p===undefined||p===""?NaN:Number(p);
      return Number.isFinite(value)&&value>0
        ?{ok:true,val:"BTC $"+value.toLocaleString()+(j.priceChangePercent!==undefined?" · 24h "+Number(j.priceChangePercent).toFixed(2)+"%":"")}
        :{ok:false,val:"No Binance BTC ticker price"+(marketError(j)?" · "+marketError(j):"")};
    }},
    {name:"Plans (editor)",path:"/api/plans",check:j=>j&&Array.isArray(j.plans)&&j.plans.length?{ok:true,val:j.plans.length+" active plans"}:{ok:false,val:"No plans returned"+(j&&j.error?" · "+j.error:"")}}
  ];
  var box=document.getElementById("liveTests");
  box.innerHTML="Testing endpoint availability and validating actual market values…";
  var results=[];
  for(var t of tests){
    var ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),25000);
    try{
      var response=await fetch(backend()+t.path,{signal:ctl.signal,cache:"no-store",headers:{"Accept":"application/json"}});
      var raw=await response.text(),j;
      try{j=JSON.parse(raw)}catch(e){j={error:"Non-JSON response: "+raw.slice(0,120)}}
      var checked=t.check(j);
      var isMarketTest=/^(Global Market|Top Coins|Fear & Greed|Binance BTC)$/.test(t.name);
      if(isMarketTest&&marketResponseIsStale(j))checked={ok:false,val:"Stale cached response — the live market source did not return fresh data"+(j&&j.note?" · "+String(j.note).slice(0,160):"")};
      results.push({name:t.name,ok:response.ok&&checked.ok,val:"HTTP "+response.status+" · "+checked.val});
    }catch(e){
      results.push({name:t.name,ok:false,val:e.name==="AbortError"?"Timed out after 25 seconds":(e.message||"Network request failed")});
    }finally{
      clearTimeout(timer);
    }
  }
  box.innerHTML=results.map(r=>'<div class="test"><div><b>'+r.name+'</b><small>'+esc(r.val)+'</small></div><span class="pill '+(r.ok?"ok":"bad")+'">'+(r.ok?"OK":"FAIL")+'</span></div>').join("");
  var okCount=results.filter(r=>r.ok).length;
  document.getElementById("livePill").textContent="Live figures: "+okCount+"/"+results.length+" OK";
  document.getElementById("livePill").className="pill "+(okCount===results.length?"ok":okCount>=4?"warn":"bad");
  document.getElementById("lastLive").textContent=new Date().toLocaleTimeString();
  document.getElementById("liveSource").textContent="Render proxy · payload validated · Binance market-data host";
}
function openSite(){window.open(frontend(),"_blank")}
function reloadPreview(){document.getElementById("previewFrame").src=frontend()+"?t="+Date.now()}
window.addEventListener("message",function(ev){var f=document.getElementById("previewFrame");try{var origin=new URL(frontend(),window.location.href).origin;if(ev.origin!==origin||ev.source!==f.contentWindow||!ev.data||ev.data.type!=="CAPE_OREO_TEXT_CLICK")return;var txt=String(ev.data.text||"").trim().slice(0,300);if(!txt)return;document.getElementById("clickedText").value=txt;document.getElementById("newText").value=txt;showTab("click");document.getElementById("clickMap").textContent="Clicked: “"+txt.slice(0,80)+"” — edit below and Apply.";}catch(e){} });
function enableClickEdit(){var f=document.getElementById("previewFrame");try{var origin=new URL(frontend(),window.location.href).origin;f.contentWindow.postMessage({type:"CAPE_OREO_ENABLE_CLICK_EDIT"},origin);showTab("click");document.getElementById("clickMap").textContent="Click-to-Edit enabled. Click a text item in the preview.";}catch(e){alert("Could not enable Click-to-Edit. Check the preview URL.")}}
function applyClicked(){var old=document.getElementById("clickedText").value;var nw=document.getElementById("newText").value;if(!nw){alert("Enter new text");return}
  // Heuristic mapping
  var map="No direct field matched — saved as Custom Text (site will need a code mapping for this exact string).";
  if(old.includes("Your Money")||old.includes("Work Harder")||old.includes("Explore the markets")){S.texts.homeHeroTitle=nw;S.site.heroTitle=nw;map="Mapped → Home Hero Title";}
  else if(old.includes("LUXURY")||old.includes("EST.")||old.includes("GOLD + DIGITAL ASSETS")){S.texts.homeHeroBadge=nw;S.site.announcement=nw;map="Mapped → Home Hero Badge";}
  else if(old.includes("Choose Your Level")||old.includes("Choose your")||old.includes("Start where you are")){S.texts.homePlansTitle=nw;map="Mapped → Home Plans Title";}
  else if((S.texts.homeHeroSubtitle||S.texts.heroSubtitle)&&old===(S.texts.homeHeroSubtitle||S.texts.heroSubtitle)){S.texts.homeHeroSubtitle=nw;map="Mapped → Home Hero Subtitle";}
  document.getElementById("clickMap").textContent=map+" — Now tap Publish All Changes.";fillForms();}
window.addEventListener("load",function(){document.getElementById("previewFrame").src=frontend();wakeBackend();});

document.addEventListener("click",function(event){
 var target=event.target.closest("[data-action]");if(!target)return;
 var action=target.getAttribute("data-action"),index=Number(target.getAttribute("data-index"));
 var removers={"remove-faq":function(){S.faqItems.splice(index,1);renderFaq()},"remove-plan":function(){S.editorPlans.splice(index,1);renderPlans()},"remove-payout":function(){S.editorPayouts.splice(index,1);renderPayouts()},"remove-wallet":function(){S.depositWallets.splice(index,1);renderWallets()}};
 if(removers[action]){removers[action]();return}
 var actions={"wakeBackend":wakeBackend,"openSite":openSite,"publishAll":publishAll,"unlock":unlock,"loadAll":loadAll,"testLive":testLive,"wakeAndRetest":wakeAndRetest,"addFaq":addFaq,"addPlan":addPlan,"addPayout":addPayout,"addWallet":addWallet,"renderClients":renderClients,"loadClients":loadClients,"applyClicked":applyClicked,"applyRaw":applyRaw,"reloadPreview":reloadPreview,"enableClickEdit":enableClickEdit};
 var actionName=action.replace(/\\(\\)$/,"");if(actions[actionName]){actions[actionName]();return}
 var tab=action.match(/^showTab\('([a-z]+)'\)$/);if(tab)showTab(tab[1]);
});
document.addEventListener("input",function(event){
 var el=event.target;if(el.matches('[data-action-input="renderClients"]')){renderClients();return}
 if(!el.matches("[data-bind]"))return;
 var i=Number(el.getAttribute("data-index")),v=el.value;
 switch(el.getAttribute("data-bind")){
 case "faq-q":S.faqItems[i].q=v;break;case "faq-a":S.faqItems[i].a=v;break;
 case "plan-name":S.editorPlans[i].name=v;break;case "plan-min":S.editorPlans[i].min=Number(v);S.editorPlans[i].min_deposit=Number(v);break;
 case "plan-max":S.editorPlans[i].max=Number(v);break;case "plan-duration":S.editorPlans[i].duration=v;break;
 case "plan-roi":S.editorPlans[i].roi=v;S.editorPlans[i].target_return=v;break;case "plan-description":S.editorPlans[i].description=v;break;
 case "payout-amount":S.editorPayouts[i].amount=v;break;case "payout-hash":S.editorPayouts[i].tx_hash=v;S.editorPayouts[i].hash=v;break;
 case "payout-url":S.editorPayouts[i].url=v;break;case "payout-status":S.editorPayouts[i].status=v;break;
 case "wallet-symbol":S.depositWallets[i].symbol=v;break;case "wallet-name":S.depositWallets[i].name=v;break;
 case "wallet-address":S.depositWallets[i].address=v;break;case "wallet-network":S.depositWallets[i].network=v;break;
 }
});
