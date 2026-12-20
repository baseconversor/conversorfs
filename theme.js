(function(){
  const KEY="conversorfs-theme";
  function applyTheme(theme){
    const selected=theme==="light"?"light":"dark";
    document.documentElement.setAttribute("data-theme",selected);
    document.documentElement.classList.toggle("dark",selected==="dark");
    document.documentElement.classList.toggle("light",selected==="light");
    try{localStorage.setItem(KEY,selected)}catch(e){}
    document.querySelectorAll("[data-fs-theme]").forEach(button=>{
      const active=button.getAttribute("data-fs-theme")===selected;
      button.setAttribute("aria-pressed",active?"true":"false");
    });
  }
  let saved="dark";
  try{saved=localStorage.getItem(KEY)||"dark"}catch(e){}
  applyTheme(saved);
  document.addEventListener("DOMContentLoaded",function(){
    document.querySelectorAll("[data-fs-theme]").forEach(button=>{
      button.addEventListener("click",()=>applyTheme(button.getAttribute("data-fs-theme")));
    });
  });
  window.ConversorFSTheme={set:applyTheme,get:()=>document.documentElement.getAttribute("data-theme")||"dark"};

  function installGlobalBackButton(){
    const path=(window.location.pathname||"/").replace(/\\/+$/,"").toLowerCase()||"/";
    const excludedPaths=new Set([
      "/", "/index.html",
      "/home", "/home.html",
      "/cadastro", "/cadastro.html", "/login",
      "/mprincipal", "/mprincipal.html"
    ]);
    if(excludedPaths.has(path) || document.getElementById("fs-global-back")) return;

    const button=document.createElement("button");
    button.id="fs-global-back";
    button.type="button";
    button.className="fs-global-back";
    button.setAttribute("aria-label","Voltar");
    button.title="Voltar";
    button.innerHTML='<span aria-hidden="true">‹</span><span class="fs-global-back-label">Voltar</span>';
    button.addEventListener("click",function(){
      if(window.history.length>1){
        window.history.back();
      }else{
        window.location.href="/mprincipal";
      }
    });
    document.body.appendChild(button);
  }

  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded",installGlobalBackButton,{once:true});
  }else{
    installGlobalBackButton();
  }
})();