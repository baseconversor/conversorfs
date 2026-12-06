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
})();