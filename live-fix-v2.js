/* Cape Oreo live market data helper.
   Only displays live figures returned by the public market proxy. Never invents fallback prices,
   payout totals or sample payout cards. The main React app owns the market UI. */
(function(){
  "use strict";
  var BACKEND = window.CO_BACKEND || window.CO_API_BASE || "https://cape-oreo-backend-3.onrender.com";
  var state = {source:"—", lastOk:0, lastError:"", busy:false};
  function request(path){
    var ctrl = new AbortController(); var timer=setTimeout(function(){ctrl.abort();},25000);
    return fetch(BACKEND+path,{signal:ctrl.signal,cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).finally(function(){clearTimeout(timer);});
  }
  function refresh(){
    if(state.busy)return Promise.resolve(null); state.busy=true;
    return request("/api/market/coingecko/global").then(function(){state.source="Render market proxy";state.lastOk=Date.now();state.lastError="";return true;})
      .catch(function(e){state.lastError=String(e&&e.message||e);return false;})
      .finally(function(){state.busy=false;});
  }
  function health(){return request("/api/health").then(function(){return refresh();}).catch(function(){return refresh();});}
  window.CO_LIVE_FIX={refresh:refresh,wake:health,state:state};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",health,{once:true});else health();
  window.addEventListener("online",health);
})();
