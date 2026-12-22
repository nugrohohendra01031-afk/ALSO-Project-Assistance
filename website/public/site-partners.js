/* ALSO Engineers website: OUR SUPPORTING PARTNERS logo strip in the footer.
   Computer and tablet: one compact row at the top of the footer (heading on the left, logos beside it). Phone (650 px and below): moved into the footer
   row, across the full width between the links and the copyright line.
   Reads window.ALSO_PARTNERS (partners-data.js). The animation itself is CSS (site-partners.css);
   this script builds the list once. Nothing changes in the footer when no partner is active.
   The heading is added straight away (so the EN | ID switch can translate it); the logos are fetched only
   when the footer comes near the screen, and the strip appears once every logo's real size is known,
   so the loop never changes width while it moves.
   Sizing: every logo gets the same visual area (height = K / sqrt(width/height)), so a wide logo is
   shorter and a compact one taller, and no logo looks bigger than another. */
(function(){
 'use strict';
 var SPEED=36;      // px per second
 var CELL_MIN=100;  // smallest logo cell incl. padding, used to work out how often to repeat the list
 var K=84;          // size constant in px (CSS --partners-k sets it per screen size)
 var PHONE=window.matchMedia?window.matchMedia('(max-width:650px)'):null;
 var footer=document.querySelector('footer');
 var row=footer&&footer.querySelector('.footer-row,.footerrow');
 var data=Array.isArray(window.ALSO_PARTNERS)?window.ALSO_PARTNERS:[];
 var list=data.map(function(p,i){return {p:p,i:i}}).filter(function(o){var p=o.p;
   return p&&p.approved===true&&p.active===true&&typeof p.name==='string'&&p.name.trim()!==''&&
     typeof p.logo==='string'&&/^\/(?!\/)/.test(p.logo)})
  .sort(function(a,b){var x=Number(a.p.order),y=Number(b.p.order);x=isFinite(x)?x:1e9;y=isFinite(y)?y:1e9;return x-y||a.i-b.i})
  .map(function(o){return o.p});
 if(!row||!list.length||footer.querySelector('.partners'))return;

 var css=document.createElement('link');css.rel='stylesheet';css.href='/site-partners.css';document.head.appendChild(css);

 var head=document.createElement('div');head.className='partners-head';
 var region=document.createElement('div');region.className='partners';region.setAttribute('role','region');region.setAttribute('aria-labelledby','partners-title');
 region.style.display='none';
 var h=document.createElement('h2');h.className='partners-title';h.id='partners-title';h.textContent='OUR SUPPORTING PARTNERS';
 var view=document.createElement('div');view.className='partners-viewport';
 var track=document.createElement('ul');track.className='partners-track';track.setAttribute('role','list');
 head.appendChild(h);view.appendChild(track);region.appendChild(head);region.appendChild(view);
 function place(){
  var phone=!!(PHONE&&PHONE.matches);
  region.className=phone?'partners':'wrap partners'; // band: heading on the left, logos beside it, one compact row
  if(phone){if(region.parentNode!==row)row.appendChild(region)}
  else if(footer.firstChild!==region)footer.insertBefore(region,footer.firstChild);
 }
 place();
 if(PHONE){if(PHONE.addEventListener)PHONE.addEventListener('change',place);else if(PHONE.addListener)PHONE.addListener(place)}

 function item(p,hidden){
  var li=document.createElement('li');li.className='partners-item'+(p.background==='none'?' is-plain':'');
  if(hidden)li.setAttribute('aria-hidden','true');
  var url=typeof p.url==='string'&&/^https:\/\/[^\s"'<>]+$/i.test(p.url)?p.url:'';
  var box=document.createElement(url?'a':'span');box.className='partners-logo';
  if(url){box.href=url;box.target='_blank';box.rel='noopener noreferrer';if(hidden)box.tabIndex=-1}
  // Equal visual area; optional "scale" (0.6 to 1.6) is a manual nudge for a logo that still looks off.
  var r=p._w/p._h, s=Math.min(1.6,Math.max(0.6,Number(p.scale)||1));
  var f=Math.min(0.8,s/Math.sqrt(r)); // cap: a square or tall logo is never taller than 0.8 K
  li.style.setProperty('--logo-f',f.toFixed(4));
  var img=document.createElement('img');img.src=p.logo;img.alt=hidden?'':p.name.trim();img.decoding='async';
  img.height=Math.round(K*f);img.width=Math.max(1,Math.round(K*f*r)); // real proportions: layout fixed before drawing
  box.appendChild(img);li.appendChild(box);return li;
 }

 function build(){
  var ok=list.filter(function(p){return p._w>0&&p._h>0});
  if(!ok.length){region.parentNode.removeChild(region);return}
  // Each half of the loop must be wider than the widest screen, so no gap shows even in the full-width band.
  var widest=Math.max(window.innerWidth||0,(screen&&screen.width)||0,(screen&&screen.height)||0,1280);
  var cells=Math.ceil(widest/CELL_MIN)+1, reps=Math.ceil(cells/ok.length);
  for(var half=0;half<2;half++)for(var n=0;n<reps;n++)ok.forEach(function(p){track.appendChild(item(p,half>0||n>0))});
  row.classList.add('has-partners');
  region.style.display='';
  requestAnimationFrame(function(){var w=track.scrollWidth/2;track.style.setProperty('--partners-duration',Math.max(15,w/SPEED).toFixed(1)+'s')});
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
