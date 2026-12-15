
/* Cape Oreo - Canonical backend: Render. No embeds. No localStorage-only truth.
   All "actions" calls from the React app are translated to Render REST:
   records.list -> GET /api/collection/<name>
   records.create -> POST /api/collection/<name>
   records.get -> GET /api/collection/<name>/<id>
   records.put/replace -> PUT /api/collection/<name>/<id>
   records.delete -> DELETE /api/collection/<name>/<id>
   If offline, writes are queued in localStorage and retried. Reads fall back to last synced cache.
   Ledger rule enforced here + on server: direct balance fields are NEVER trusted. Server recomputes balances from ledger_entries. */
(function(){
  var API = window.CO_API_BASE || 'https://cape-oreo-backend-3.onrender.com';
  window.CO_API_BASE = API;
  var QUEUE_KEY = 'cape-oreo-offline-queue-v2';
  var CACHE_KEY = 'cape-oreo-last-sync-cache-v2';
  // Discard old offline writes that may have been queued after auth failures; they were never server-accepted.
  // Remove legacy browser-cached account/editor session records: only a live /api/me response may restore login.
  try{ localStorage.removeItem(QUEUE_KEY); }catch(e){}
  try{
    var legacyCache=JSON.parse(localStorage.getItem(CACHE_KEY)||'{}');
    delete legacyCache['cape-oreo-sessions'];
    delete legacyCache['cape-oreo-editor-sessions'];
    localStorage.setItem(CACHE_KEY,JSON.stringify(legacyCache));
    for(var li=localStorage.length-1;li>=0;li--){var lk=localStorage.key(li);if(lk&&(/^(cape-oreo-account:|cape-oreo-standalone-backup:)/).test(lk))localStorage.removeItem(lk);}
  }catch(e){}
  function loadQueue(){ try{ var a=JSON.parse(localStorage.getItem(QUEUE_KEY)||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
  function saveQueue(q){ try{ localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); }catch(e){} updateSyncUI(); }
  var CACHEABLE_COLLECTIONS = new Set(['cape-oreo-editor-settings','cape-oreo-wallets','cape-oreo-payouts','cape-oreo-plans','cape-oreo-faq','cape-oreo-legal']);
  function sanitizeCache(c){ if(!c || typeof c!=='object' || Array.isArray(c)) return {}; Object.keys(c).forEach(function(k){ if(!CACHEABLE_COLLECTIONS.has(k)) delete c[k]; }); return c; }
  function loadCache(){ try{ var c=sanitizeCache(JSON.parse(localStorage.getItem(CACHE_KEY)||'{}')); localStorage.setItem(CACHE_KEY,JSON.stringify(c)); return c; }catch(e){ return {}; } }
  function saveCache(c){ try{ localStorage.setItem(CACHE_KEY, JSON.stringify(sanitizeCache(c))); }catch(e){} }
  function clearPrivateCache(){ try{ saveCache(loadCache()); localStorage.removeItem(QUEUE_KEY); localStorage.removeItem('cape-oreo-owner-passcode'); }catch(e){} }
  window.CO_CLEAR_PRIVATE_CACHE=clearPrivateCache;
  clearPrivateCache();
  function newId(){ return 'rec-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10); }
  function jsonResp(obj, status){ return new Response(JSON.stringify(obj), {status: status||200, headers:{'content-type':'application/json'}}); }
  function updateSyncUI(){
    var el = document.getElementById('co-sync-status');
    if(!el) return;
    var q = loadQueue();
    if(q.length){ el.textContent = 'Sync: '+q.length+' pending - will retry automatically'; el.style.color = '#FBBF24'; }
    else { el.textContent = 'Sync: up to date'; el.style.color = '#34D399'; }
  }
  window.CO_SYNC = { pending: function(){ return loadQueue().length; }, flush: flush, statusEl: updateSyncUI };
  async function flush(){
    var q = loadQueue(); if(!q.length) return {ok:true, flushed:0};
    var remaining = []; var flushed = 0; var lastErr = '';
    for(var i=0;i<q.length;i++){
      var item = q[i];
      try{
        var res = await fetch(API + item.url, {method: item.method, headers:{'content-type':'application/json'}, body: JSON.stringify(item.body)});
        if(res.ok){ flushed++; } else { remaining.push(item); lastErr = 'HTTP '+res.status; }
      }catch(e){ remaining.push(item); lastErr = String(e.message||e); }
    }
    saveQueue(remaining);
    return {ok: remaining.length===0, flushed: flushed, pending: remaining.length, error: lastErr};
  }
  window.addEventListener('online', function(){ flush(); });
  setInterval(function(){ var q=loadQueue(); if(q.length) flush(); }, 30000);
  document.addEventListener('DOMContentLoaded', function(){
    var f = document.querySelector('footer');
    if(f && !document.getElementById('co-sync-status')){
      var p = document.createElement('p');
      p.id = 'co-sync-status'; p.style.cssText = 'font-size:12px;color:#9CA3AF;margin-top:8px;';
      p.textContent = 'Sync: up to date';
      f.appendChild(p); updateSyncUI();
    }
  });
  var nativeFetch = window.fetch.bind(window);
  window.fetch = function(input, init){
    var url='', method='GET', bodyText='';
    try{
      if(typeof input==='string') url=input; else if(input && input.url) url=input.url;
      if(init && init.method) method=init.method; else if(input && input.method) method=input.method;
      if(init && init.body) bodyText=init.body;
    }catch(e){}
    var isActions=false;
    try{ var u=new URL(url, location.href); isActions=(u.pathname==='/actions' || u.pathname.endsWith('/actions') || url==='actions'); }
    catch(e){ isActions=(url==='actions' || url==='./actions'); }
    if(!isActions || String(method).toUpperCase()!=='POST'){ return nativeFetch.apply(this, arguments); }
    var parsed={}; try{ parsed = typeof bodyText==='string' ? JSON.parse(bodyText) : bodyText||{}; }catch(e){ parsed={}; }
    var action=String(parsed.action||''); var args=parsed.args||{}; var collection=String(args.collection||'');
    if(!collection) return Promise.resolve(jsonResp({error:'Missing collection'},400));
    if(collection==='cape-oreo-terminal-accounts' && action==='records.create'){
      var v = args.value||{};
      if(!window.CO_TERMS_ACCEPTED && !v.terms_accepted){
        return Promise.resolve(jsonResp({error:'Terms and Risk Disclosure acceptance required. Please accept Terms, confirm you are 18+, and confirm you understand targets are illustrative, not guaranteed.'}, 422));
      }
    }
    var value = args.value || {};
    if(collection==='cape-oreo-terminal-accounts'){
      var _bal=['deposits_total','pnl_total','total_balance','totalBalance','availableBalance','available_balance','balance','invested','pnl','profit','totalPortfolioValue','portfolioValue'];
      _bal.forEach(function(k){ try{ delete value[k]; }catch(e){} });
      if(value.dashboard && typeof value.dashboard==='object'){ _bal.forEach(function(k){ try{ delete value.dashboard[k]; }catch(e){} }); }
    }
    function backendUrl(){
      if(action==='records.list') return '/api/collection/'+encodeURIComponent(collection);
      if(action==='records.create') return '/api/collection/'+encodeURIComponent(collection);
      if(action==='records.get') return '/api/collection/'+encodeURIComponent(collection)+'/'+encodeURIComponent(args.id||'');
      if(action==='records.put' || action==='records.replace') return '/api/collection/'+encodeURIComponent(collection)+'/'+encodeURIComponent(args.id||'');
      if(action==='records.delete') return '/api/collection/'+encodeURIComponent(collection)+'/'+encodeURIComponent(args.id||'');
      return null;
    }
    var bUrl = backendUrl();
    if(!bUrl) return Promise.resolve(jsonResp({error:'Unknown action: '+action},400));
    var fetchOpts = {headers:{'content-type':'application/json'}};
    if(action==='records.list' || action==='records.get' || action==='records.delete'){
      fetchOpts.method = action==='records.delete' ? 'DELETE' : 'GET';
    } else {
      fetchOpts.method = (action==='records.put'||action==='records.replace') ? 'PUT' : 'POST';
      var payload = {value: value};
      if(args.id) payload.id = args.id;
      if(args.idempotency_key || args.idempotencyKey) payload.idempotency_key = args.idempotency_key || args.idempotencyKey;
      fetchOpts.body = JSON.stringify(payload);
    }
    try{ var sessionToken=sessionStorage.getItem('cape-oreo-auth-token')||''; if(sessionToken) fetchOpts.headers.Authorization='Bearer '+sessionToken; }catch(e){}
    return nativeFetch(API + bUrl, fetchOpts).then(function(res){
      return res.text().then(function(txt){
        var j=null; try{ j=JSON.parse(txt); }catch(e){ j={raw:txt}; }
        if(!res.ok){
          return jsonResp({error: (j && (j.error||j.message)) || ('Backend HTTP '+res.status), status:res.status}, res.status);
        }
        if(action==='records.list'){
          var records = [];
          if(Array.isArray(j.records)) records = j.records;
          else if(Array.isArray(j.data)) records = j.data;
          else if(Array.isArray(j.data && j.data.records)) records = j.data.records;
          else if(j.data && j.data.id) records = [j.data];
          var cache = loadCache(); cache[collection]=records; saveCache(cache);
          return jsonResp({data:{records: records}});
        }
        if(action==='records.get' || action==='records.create' || action==='records.put' || action==='records.replace'){
          var rec2 = j.data || j.record || j;
          return jsonResp({data: rec2});
        }
        return jsonResp({data: j.data || j});
      });
    }).catch(function(err){
      if(fetchOpts.method==='GET' || action==='records.list' || action==='records.get'){
        var cache2 = loadCache();
        if(action==='records.list'){ if(!CACHEABLE_COLLECTIONS.has(collection)) return jsonResp({error:'Private collection is not available offline; reconnect and retry.'},503); return jsonResp({data:{records: cache2[collection]||[]}}); }
        var found = (cache2[collection]||[]).find(function(r){ return r.id===args.id; });
        if(found) return jsonResp({data: found});
        return jsonResp({error:'Offline and no cached record'}, 503);
      }
      return jsonResp({error:'Backend connection failed. Nothing was saved; check your connection and retry.'}, 503);
    });
  };
})();
