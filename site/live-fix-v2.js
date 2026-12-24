/* Cape Oreo live market ticker.
   Read-only source data only. No synthetic prices or client-side estimates.
   Retains explicitly labelled last-known values when a provider returns stale cache,
   retries failed providers, and never represents stale data as live. */
(function(){
  "use strict";
  if(window.__coLiveTickerLoaded)return;
  window.__coLiveTickerLoaded=true;
  var BACKEND=(window.location&&window.location.origin)||window.CO_BACKEND||window.CO_API_BASE||"https://cape-oreo-backend-3.onrender.com";
  var REFRESH_MS=300000, busy=false, lastRefresh=0, timer=0;
  var state={source:"Market information",lastUpdate:0,lastSuccess:0,stale:false,errors:{},quotes:{}};

  function targets(symbol){return Array.prototype.slice.call(document.querySelectorAll('[data-market-symbol="'+symbol+'"]'))}
  function setStatus(symbol,value,status,changePct){
    targets(symbol).forEach(function(node){
      var v=node.querySelector("[data-live-value]"),s=node.querySelector("[data-live-status]"),c=node.querySelector("[data-live-change]");
      if(v&&value!==null&&value!==undefined)v.textContent=value||"—";
      if(s)s.textContent=status||"Quote unavailable";
      if(c&&Number.isFinite(changePct)){
        var sign=changePct>0?"+":"";
        c.textContent=sign+changePct.toFixed(2)+"% · 24H";
        c.setAttribute("data-direction",changePct>0?"up":changePct<0?"down":"flat");
      }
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
  function timeLabel(value){
    var n=Number(value);
    if(!Number.isFinite(n)||n<=0)return "Time not reported";
    var date=new Date(n<1000000000000?n*1000:n);
    return "As of "+date.toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"})+" UTC";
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
  function usable(value){return Number.isFinite(value)&&value>0}
  function yahooQuote(body){
    var row=findData(body,function(x){return x.chart&&Array.isArray(x.chart.result)});
    var result=row&&row.chart.result[0],meta=result&&result.meta;
    var price=meta&&Number(meta.regularMarketPrice??meta.postMarketPrice);
    if(!usable(price))throw new Error("No usable Yahoo fallback quote");
    var previous=Number(meta.chartPreviousClose??meta.previousClose);
    var changePct=usable(previous)?((price-previous)/previous)*100:null;
    return {price:price,time:meta.regularMarketTime,changePct:changePct,stale:staleResponse(body),source:"Market information"};
  }
  async function cryptoQuote(symbol,yahooSymbol){
    var firstError=null;
    try{
      var body=await request("/api/market/binance/ticker/24hr?symbol="+symbol+"USDT");
      var row=findData(body,function(x){return x.lastPrice!==undefined||x.last_price!==undefined||x.price!==undefined});
      var price=row&&Number(row.lastPrice??row.last_price??row.price);
      var changePct=row&&Number(row.priceChangePercent??row.price_change_percent);
      if(usable(price))return {price:price,time:row.closeTime??row.close_time??row.time,changePct:Number.isFinite(changePct)?changePct:null,stale:staleResponse(body),source:"Market information"};
      firstError=new Error("No usable Binance quote");
    }catch(error){firstError=error}
    try{
      var fallback=await request("/api/market/yahoo/v8/finance/chart/"+encodeURIComponent(yahooSymbol)+"?interval=1m&range=1d");
      var quote=yahooQuote(fallback);
      quote.source="Market information";
      return quote;
    }catch(error){
      throw new Error("Primary and fallback unavailable ("+String(firstError&&firstError.message||"Binance")+"; "+String(error&&error.message||"Yahoo")+")");
    }
  }
  function publish(symbol,quote,suffix){
    var label=(quote.stale?"Last available quote":"Updated")+" · "+timeLabel(quote.time);
    setStatus(symbol,"$"+format(quote.price)+(suffix||""),label,quote.changePct);
    state.quotes[symbol]={source:quote.source,time:quote.time,stale:!!quote.stale,price:quote.price,changePct:quote.changePct,suffix:suffix||""};
  }
  function fail(symbol,error){
    var message="Market quote temporarily unavailable";
    if(state.quotes[symbol]){
      state.quotes[symbol].stale=true;
      targets(symbol).forEach(function(node){var c=node.querySelector("[data-live-change]");if(c){c.textContent="Last available";c.setAttribute("data-direction","stale")}});
      setStatus(symbol,null,"Last available quote · "+timeLabel(state.quotes[symbol].time));
    }else setStatus(symbol,null,"Quote temporarily unavailable");
    state.errors[symbol]=message;
  }
  function updateHeader(successCount){
    var node=document.getElementById("co-market-updated");
    if(!node)return;
    var now=new Date().toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"});
    if(successCount===4)node.textContent="Market information updated · "+now+" UTC";
    else if(successCount>0)node.textContent="Some quotes may be delayed · Checked "+now+" UTC";
    else node.textContent="Market quotes are temporarily unavailable · Retrying";
  }
  async function refresh(){
    if(busy||document.visibilityState==="hidden")return;
    busy=true;lastRefresh=Date.now();state.errors={};
    ["btc","eth","xau","global"].forEach(function(key){setStatus(key,null,"Refreshing market information…")});
    var jobs=[
      cryptoQuote("BTC","BTC-USD").then(function(q){publish("btc",q,"")}).catch(function(e){fail("btc",e)}),
      cryptoQuote("ETH","ETH-USD").then(function(q){publish("eth",q,"")}).catch(function(e){fail("eth",e)}),
      request("/api/market/yahoo/v8/finance/chart/GC%3DF?interval=1d&range=5d").then(function(body){
        var q=yahooQuote(body);publish("xau",q,"/oz");
      }).catch(function(e){fail("xau",e)}),
      request("/api/market/coingecko/global").then(function(body){
        var row=findData(body,function(x){return x.total_market_cap&&x.total_market_cap.usd!==undefined});
        var cap=row&&Number(row.total_market_cap.usd);
        if(!usable(cap))throw new Error("No usable market-cap quote");
        var globalChange=Number(row.change_percentage_24h&&row.change_percentage_24h.usd);
        publish("global",{price:cap/1e12,time:row.updated_at,changePct:Number.isFinite(globalChange)?globalChange:null,stale:staleResponse(body),source:"CoinGecko"},"T");
      }).catch(function(e){fail("global",e)})
    ];
    try{
      await Promise.all(jobs);
      state.lastUpdate=Date.now();
      state.stale=Object.keys(state.quotes).some(function(key){return state.quotes[key].stale});
      var successCount=4-Object.keys(state.errors).length;
      if(successCount)state.lastSuccess=Date.now();
      updateHeader(successCount);
    }finally{busy=false}
  }
  function schedule(){
    if(timer)clearTimeout(timer);
    var failed=Object.keys(state.errors).length===4;
    timer=setTimeout(function(){refresh();schedule()},failed?60000:REFRESH_MS);
  }
  function containsMarketNode(node){
    if(!node||node.nodeType!==1)return false;
    if(node.matches&&node.matches("[data-market-symbol]"))return true;
    return !!(node.querySelector&&node.querySelector("[data-market-symbol]"));
  }
  var domRefreshTimer=0;
  function refreshMountedMarketTape(){
    if(busy){domRefreshTimer=setTimeout(refreshMountedMarketTape,250);return;}
    if(document.querySelector("[data-market-symbol]"))refresh();
  }
  if(typeof MutationObserver==="function"&&document.documentElement){
    var marketTapeObserver=new MutationObserver(function(records){
      var marketNodesAdded=records.some(function(record){
        return Array.prototype.some.call(record.addedNodes,containsMarketNode);
      });
      if(!marketNodesAdded)return;
      if(domRefreshTimer)clearTimeout(domRefreshTimer);
      domRefreshTimer=setTimeout(refreshMountedMarketTape,250);
    });
    marketTapeObserver.observe(document.documentElement,{childList:true,subtree:true});
  }
  window.CO_LIVE_FIX={refresh:refresh,wake:refresh,state:state};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){refresh();schedule()},{once:true});
  else{refresh();schedule()}
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&Date.now()-lastRefresh>=REFRESH_MS)refresh()});
  window.addEventListener("online",function(){if(Date.now()-lastRefresh>=30000)refresh()});
})();