
(function(){
  function hideLoading(){ var el=document.getElementById('co-loading'); if(el) el.classList.add('hidden'); }
  if(document.readyState==='complete') setTimeout(hideLoading, 400);
  else window.addEventListener('load', function(){ setTimeout(hideLoading, 400); }); setTimeout(hideLoading, 5000); // never trap the page behind the loader
  function showError(msg){
    var box=document.getElementById('co-error'); var txt=document.getElementById('co-error-msg');
    if(txt && msg) txt.textContent=msg; if(box) box.classList.add('visible'); hideLoading();
  }
  window.addEventListener('error', function(e){
    if(e.target && e.target!==window) return;
    var msg = String((e.error && e.error.message) || e.message || '');
    // Never cover a working page for non-fatal / extension / chunk noise
    if(/Script error\.?|ResizeObserver|ChunkLoadError|Loading chunk|NetworkError/i.test(msg)) return;
    console.error('Cape Oreo script error '+String(e.filename||'unknown')+':'+String(e.lineno||0)+':'+String(e.colno||0)+' — '+msg);
    var root = document.getElementById('root');
    // Only show the full-page error box if React never rendered
    if(root && root.innerHTML && root.innerHTML.length > 200) return;
    showError('A script error occurred. Reload to continue.');
  });
  window.addEventListener('unhandledrejection', function(e){ console.error(e.reason); });
  window.CO_TIMEOUT=function(promise, ms, label){
    ms=ms||25000; label=label||'Request';
    return Promise.race([promise, new Promise(function(_,reject){ setTimeout(function(){ reject(new Error(label+' timed out after '+(ms/1000)+'s')); }, ms); })]);
  };
  window.CO_RETRY=function(fn, label){
    return fn().catch(function(err){ console.warn(label+' failed, retrying once...', err.message); return new Promise(function(r){ setTimeout(r,600); }).then(fn); });
  };
  if('serviceWorker' in navigator){
    window.addEventListener('load', function(){
      navigator.serviceWorker.register('./sw.js', {scope: './', updateViaCache: 'none'}).then(function(reg){
        // Check the deployed shell on every page load; do not leave installed clients on an old asset cache.
        reg.update().catch(function(){});
        document.addEventListener('visibilitychange', function(){ if(!document.hidden) reg.update().catch(function(){}); });
        var refreshing=false;
        navigator.serviceWorker.addEventListener('controllerchange', function(){ if(!refreshing){ refreshing=true; location.reload(); } });
      }).catch(function(){});
    });
  }
})();
