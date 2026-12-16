/* Cape Oreo live market ticker.
   Uses only existing read-only market proxy endpoints. Never estimates or invents prices.
   Refreshes every five minutes and suppresses repeated requests while the page is hidden. */
(function(){
  "use strict";
  if(window.__coLiveTickerLoaded)return;
  window.__coLiveTickerLoaded=true;
  var BACKEND=window.CO_BACKEND||window.CO_API_BASE||"https://cape-oreo-backend-3.onrender.com";
  var REFRESH_MS=300000, busy=false, lastRefresh=0, timer=0;
  var state={source:"Render market proxy",lastUpdate:0,stale:false,errors:{}};

  function targets(symbol){return Array.prototype.slice.call(document.querySelectorAll('[data-market-symbol="'+symbol+'"]'))}
  function setStatus(symbol,value,status){
    targets(symbol).forEach(function(node){
      var v=node.querySelector("[data-live-value]"),s=node.querySelector("[data-live-status]");
      if(v)v.textContent=value||"—";
      if(s)s.textContent=status||"Quote unavailable";
    });
  }
  function staleResponse(value){
    var item=value;
    for(var i=0;i<6&&item&&typeof item==="object";i++){
      if(item.stale===true)return true;
      if(item.data&&typeof item.data==="object"){item=item.data;continue;}
      break;
    }
    return false;
  }
  function findData(value,predicate){
    var item=value;
    for(var i=0;i<6&&item&&typeof item==="object";i++){
      if(predicate(item))return item;
      if(item.data&&typeof item.data==="object"){item=item.data;continue;}
      break;
    }
    return null;
  }
  function format(value,maximum){
    return new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:maximum||2}).format(value);
  }
  function sourceTime(value){
    var n=Number(value);
    if(!Number.isFinite(n)||n<=0)return new Date();
    return new Date(n<1000000000000?n*1000:n);
  }
  function timeLabel(value){
    return "As of "+sourceTime(value).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"})+" UTC";
  }
  async function request(path){
    var ctrl=new AbortController(),timeout=setTimeout(function(){ctrl.abort()},15000);
    try{
      var response=await fetch(BACKEND+path,{signal:ctrl.signal,cache:"no-store",headers:{Accept:"application/json"}});
      var body=await response.json().catch(function(){return null});
      if(!response.ok){var err=new Error("HTTP "+response.status);err.status=response.status;throw err}
      return body;
    }finally{clearTimeout(timeout)}
  }
  async function refresh(){
    if(busy||document.visibilityState==="hidden")return;
    busy=true;lastRefresh=Date.now();state.errors={};
    ["btc","eth","xau","global"].forEach(function(key){setStatus(key,"—","Checking source…")});
    var jobs=[
      request("/api/market/binance/ticker/24hr?symbol=BTCUSDT").then(function(body){
        if(staleResponse(body)){state.stale=true;throw new Error("Stale source data")}
        var row=findData(body,function(x){return x.lastPrice!==undefined||x.last_price!==undefined||x.price!==undefined});
        var price=row&&Number(row.lastPrice??row.last_price??row.price);
        if(!Number.isFinite(price)||price<=0)throw new Error("No usable BTC quote");
        setStatus("btc","$"+format(price),"Source responding · "+timeLabel(row.closeTime??row.close_time??row.time));
      }).catch(function(e){state.errors.btc=String(e.message||e);setStatus("btc","—",e.message==="Stale source data"?"Stale · quote withheld":"Unavailable · "+String(e.message||"source error"))}),
      request("/api/market/binance/ticker/24hr?symbol=ETHUSDT").then(function(body){
        if(staleResponse(body)){state.stale=true;throw new Error("Stale source data")}
        var row=findData(body,function(x){return x.lastPrice!==undefined||x.last_price!==undefined||x.price!==undefined});
        var price=row&&Number(row.lastPrice??row.last_price??row.price);
        if(!Number.isFinite(price)||price<=0)throw new Error("No usable ETH quote");
        setStatus("eth","$"+format(price),"Source responding · "+timeLabel(row.closeTime??row.close_time??row.time));
      }).catch(function(e){state.errors.eth=String(e.message||e);setStatus("eth","—",e.message==="Stale source data"?"Stale · quote withheld":"Unavailable · "+String(e.message||"source error"))}),
      request("/api/market/yahoo/v8/finance/chart/GC%3DF?interval=1d&range=5d").then(function(body){
        if(staleResponse(body)){state.stale=true;throw new Error("Stale source data")}
        var row=findData(body,function(x){return x.chart&&Array.isArray(x.chart.result)});
        var meta=row&&row.chart.result[0]&&row.chart.result[0].meta;
        var price=meta&&Number(meta.regularMarketPrice??meta.postMarketPrice);
        if(!Number.isFinite(price)||price<=0)throw new Error("No usable gold quote");
        setStatus("xau","$"+format(price)+"/oz","Source responding · "+timeLabel(meta.regularMarketTime));
      }).catch(function(e){state.errors.xau=String(e.message||e);setStatus("xau","—",e.message==="Stale source data"?"Stale · quote withheld":"Unavailable · "+String(e.message||"source error"))}),
      request("/api/market/coingecko/global").then(function(body){
        if(staleResponse(body)){state.stale=true;throw new Error("Stale source data")}
        var row=findData(body,function(x){return x.total_market_cap&&x.total_market_cap.usd!==undefined});
        var cap=row&&Number(row.total_market_cap.usd);
        if(!Number.isFinite(cap)||cap<=0)throw new Error("No usable market-cap quote");
        setStatus("global","$"+format(cap/1e12,2)+"T","Source responding · "+timeLabel(row.updated_at));
      }).catch(function(e){state.errors.global=String(e.message||e);setStatus("global","—",e.message==="Stale source data"?"Stale · quote withheld":"Unavailable · "+String(e.message||"source error"))})
    ];
    await Promise.all(jobs);
    state.lastUpdate=Date.now();state.stale=Object.values(state.errors).some(function(e){return e==="Stale source data"});
    busy=false;
  }
  function schedule(){if(timer)clearTimeout(timer);timer=setTimeout(function(){refresh();schedule()},REFRESH_MS)}
  window.CO_LIVE_FIX={refresh:refresh,wake:refresh,state:state};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){refresh();schedule()},{once:true});
  else{refresh();schedule()}
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&Date.now()-lastRefresh>=REFRESH_MS)refresh()});
  window.addEventListener("online",function(){if(Date.now()-lastRefresh>=30000)refresh()});
})();