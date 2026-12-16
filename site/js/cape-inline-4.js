
(function(){
  var editorOrigin = null;
  var installed = false;
  window.addEventListener("message", function(event){
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    if (!event.data || event.data.type !== "CAPE_OREO_ENABLE_CLICK_EDIT") return;
    editorOrigin = event.origin;
    if (installed) return;
    installed = true;
    document.addEventListener("click", function(click){
      if (!editorOrigin) return;
      var target = click.target && (click.target.closest("button,a,h1,h2,h3,h4,p,span,li,label") || click.target);
      var text = String(target && (target.innerText || target.textContent) || "").trim().replace(/\s+/g," ").slice(0,300);
      if (!text) return;
      click.preventDefault(); click.stopPropagation();
      window.parent.postMessage({type:"CAPE_OREO_TEXT_CLICK",text:text},editorOrigin);
    }, true);
  });
})();
