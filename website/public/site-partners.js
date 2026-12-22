/* ALSO Engineers website: OUR SUPPORTING PARTNERS logo strip in the footer.
   Reads window.ALSO_PARTNERS (partners-data.js). The animation itself is CSS (site-partners.css);
   this script only builds the list once and sets the scroll speed. Nothing shows when no partner is active. */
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

 // Each half of the track must be at least as wide as the widest screen, so the loop never shows a gap.
 var widest=Math.max(window.innerWidth||0,(screen&&screen.width)||0,(screen&&screen.height)||0,1280);
 var cells=Math.ceil(widest/MIN_CELL)+1, reps=Math.ceil(cells/list.length);

 function item(p,hidden){
  var li=document.createElement('li');li.className='partners-item'+(p.background==='none'?' is-plain':'');
  if(hidden)li.setAttribute('aria-hidden','true');
  var url=typeof p.url==='string'&&/^https:\/\/[^\s"'<>]+$/i.test(p.url)?p.url:'';
  var box=document.createElement(url?'a':'span');box.className='partners-logo';
  if(url){box.href=url;box.target='_blank';box.rel='noopener noreferrer';if(hidden)box.tabIndex=-1}
  var img=document.createElement('img');img.src=p.logo;img.alt=hidden?'':p.name.trim();
  img.loading='lazy';img.decoding='async';img.height=40;
  box.appendChild(img);li.appendChild(box);return li;
 }

 var region=document.createElement('div');region.className='partners';region.setAttribute('role','region');region.setAttribute('aria-labelledby','partners-title');
 var head=document.createElement('div');head.className='wrap partners-head';
 var h=document.createElement('h2');h.className='partners-title';h.id='partners-title';h.textContent='OUR SUPPORTING PARTNERS';
 head.appendChild(h);
 var view=document.createElement('div');view.className='partners-viewport';
 var track=document.createElement('ul');track.className='partners-track';track.setAttribute('role','list');
 for(var half=0;half<2;half++)for(var r=0;r<reps;r++)list.forEach(function(p){track.appendChild(item(p,half>0||r>0))});
 track.style.setProperty('--partners-duration',Math.max(20,cells*3.5)+'s');
 view.appendChild(track);region.appendChild(head);region.appendChild(view);
 footer.insertBefore(region,footer.firstChild);

 // Once logos have their real widths, keep a steady speed (one half of the track = one loop).
 var pending=0;
 function tune(){var w=track.scrollWidth/2;if(w>0)track.style.setProperty('--partners-duration',(w/SPEED).toFixed(1)+'s')}
 track.querySelectorAll('img').forEach(function(img){if(!img.complete){pending++;var done=function(){if(--pending===0)tune()};img.addEventListener('load',done,{once:true});img.addEventListener('error',done,{once:true})}});
 if(!pending)requestAnimationFrame(tune);
})();
