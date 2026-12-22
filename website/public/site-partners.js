/* ALSO Engineers website: OUR SUPPORTING PARTNERS logo strip in the footer.
   Reads window.ALSO_PARTNERS (partners-data.js). The animation itself is CSS (site-partners.css);
   this script builds the list once. Nothing shows when no partner is active.
   The heading is added straight away (so the EN | ID switch can translate it); the logos are fetched only
   when the footer comes near the screen, and the strip appears once every logo's real size is known,
   so the loop never changes width while it moves. */
(function(){
 'use strict';
 var SPEED=40;      // px per second
 var MIN_CELL=120;  // smallest logo cell in CSS (phone), used to fill the widest screen
 var footer=document.querySelector('footer');
 var data=Array.isArray(window.ALSO_PARTNERS)?window.ALSO_PARTNERS:[];
 var list=data.map(function(p,i){return {p:p,i:i}}).filter(function(o){var p=o.p;
   return p&&p.approved===true&&p.active===true&&typeof p.name==='string'&&p.name.trim()!==''&&
     typeof p.logo==='string'&&/^\/(?!\/)/.test(p.logo)})
  .sort(function(a,b){var x=Number(a.p.order),y=Number(b.p.order);x=isFinite(x)?x:1e9;y=isFinite(y)?y:1e9;return x-y||a.i-b.i})
  .map(function(o){return o.p});
 if(!footer||!list.length||footer.querySelector('.partners'))return;

 var css=document.createElement('link');css.rel='stylesheet';css.href='/site-partners.css';document.head.appendChild(css);

 var region=document.createElement('div');region.className='partners';region.setAttribute('role','region');region.setAttribute('aria-labelledby','partners-title');
 region.style.display='none';
 var head=document.createElement('div');head.className='wrap partners-head';
 var h=document.createElement('h2');h.className='partners-title';h.id='partners-title';h.textContent='OUR SUPPORTING PARTNERS';
 head.appendChild(h);
 var view=document.createElement('div');view.className='partners-viewport';
 var track=document.createElement('ul');track.className='partners-track';track.setAttribute('role','list');
 view.appendChild(track);region.appendChild(head);region.appendChild(view);
 footer.insertBefore(region,footer.firstChild);

 function item(p,hidden){
  var li=document.createElement('li');li.className='partners-item'+(p.background==='none'?' is-plain':'');
  if(hidden)li.setAttribute('aria-hidden','true');
  var url=typeof p.url==='string'&&/^https:\/\/[^\s"'<>]+$/i.test(p.url)?p.url:'';
  var box=document.createElement(url?'a':'span');box.className='partners-logo';
  if(url){box.href=url;box.target='_blank';box.rel='noopener noreferrer';if(hidden)box.tabIndex=-1}
  var img=document.createElement('img');img.src=p.logo;img.alt=hidden?'':p.name.trim();img.decoding='async';
  // Optional per-logo height (px on a computer screen, 24 to 80, default 40): lets a logo with small lettering show larger.
  var hgt=Math.min(80,Math.max(24,Math.round(Number(p.height))||40));
  li.style.setProperty('--logo-h',hgt+'px');
  img.width=Math.max(1,Math.round(hgt*p._w/p._h));img.height=hgt; // real proportions: layout is fixed before drawing
  box.appendChild(img);li.appendChild(box);return li;
 }

 function build(){
  var ok=list.filter(function(p){return p._w>0&&p._h>0});
  if(!ok.length){region.parentNode.removeChild(region);return}
  // Each half of the track must be at least as wide as the widest screen, so the loop never shows a gap.
  var widest=Math.max(window.innerWidth||0,(screen&&screen.width)||0,(screen&&screen.height)||0,1280);
  var cells=Math.ceil(widest/MIN_CELL)+1, reps=Math.ceil(cells/ok.length);
  for(var half=0;half<2;half++)for(var r=0;r<reps;r++)ok.forEach(function(p){track.appendChild(item(p,half>0||r>0))});
  region.style.display='';
  requestAnimationFrame(function(){var w=track.scrollWidth/2;track.style.setProperty('--partners-duration',Math.max(20,w/SPEED).toFixed(1)+'s')});
 }

 var started=false;
 function load(){
  if(started)return;started=true;
  var left=list.length;
  list.forEach(function(p){var im=new Image();
   var done=function(ok){
    // A logo that fails to load is left out. An SVG without its own size gets a 3:1 box (object-fit keeps it undistorted).
    if(ok){p._w=im.naturalWidth||300;p._h=im.naturalWidth&&im.naturalHeight?im.naturalHeight:100}else{p._w=p._h=0}
    if(--left===0)build()};
   im.onload=function(){done(true)};im.onerror=function(){done(false)};im.src=p.logo});
 }
 // Lazy: fetch the logos only when the footer is within about one screen of view.
 if('IntersectionObserver' in window){
  var io=new IntersectionObserver(function(es){if(es.some(function(e){return e.isIntersecting})){io.disconnect();load()}},{rootMargin:'800px 0px'});
  io.observe(footer);
 }else load();
})();
