// ALSO Project Assistant: on a phone the tab row scrolls sideways, and the selected tab could sit
// off the edge of the screen. This keeps the selected tab in view.
(function(){
  function showActive(row){
    const a=row.querySelector(".active");if(!a||row.scrollWidth<=row.clientWidth)return;
    const r=row.getBoundingClientRect(),b=a.getBoundingClientRect();
    if(b.left<r.left||b.right>r.right)row.scrollLeft+=b.left-r.left-16;
  }
  function wire(row){
    if(row.dataset.alsoMobile)return;row.dataset.alsoMobile="1";
    new MutationObserver(()=>showActive(row)).observe(row,{subtree:true,attributes:true,attributeFilter:["class"]});
    showActive(row);
  }
  const scan=()=>document.querySelectorAll(".tabs,.view-tabs").forEach(wire);
  new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",scan);else scan();
})();
