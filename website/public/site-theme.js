/* ALSO Engineers public website theme preference. */
(function(){
 'use strict';
 var key='alsoengineers.site-theme',root=document.documentElement;
 var SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
 var SUN=SVG+'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
 var MOON=SVG+'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
 function system(){return matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}
 function saved(){try{var v=localStorage.getItem(key);return v==='dark'||v==='light'?v:null}catch(e){return null}}
 function apply(theme,persist){
  root.setAttribute('data-site-theme',theme);
  var meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.setAttribute('content',theme==='dark'?'#111d26':'#f5f7f8');
  var T=window.alsoT||function(x){return x};
  document.querySelectorAll('[data-site-theme-toggle]').forEach(function(b){
   b.innerHTML=(theme==='dark'?MOON:SUN)+'<span class="site-theme-label">'+T(theme==='dark'?'Switch to light appearance':'Switch to dark appearance')+'</span>';
   b.title=T(theme==='dark'?'Switch to light appearance':'Switch to dark appearance');
   b.setAttribute('aria-label',T(theme==='dark'?'Switch to light appearance':'Switch to dark appearance'));
  });
  if(persist){try{localStorage.setItem(key,theme)}catch(e){}}
 }
 function mount(){
  var nav=document.querySelector('header .nav')||document.querySelector('header nav')||document.querySelector('header');
  if(!nav||nav.querySelector('[data-site-theme-toggle]'))return false;
  var b=document.createElement('button');b.type='button';b.className='site-theme-toggle';b.setAttribute('data-site-theme-toggle','');
  b.addEventListener('click',function(){apply(root.getAttribute('data-site-theme')==='dark'?'light':'dark',true)});
  var menu=nav.querySelector('.menu');nav.insertBefore(b,menu||null);
  apply(saved()||system(),false);
  return true;
 }
 apply(saved()||system(),false);
 var media=matchMedia('(prefers-color-scheme: dark)');
 if(media.addEventListener)media.addEventListener('change',function(){if(!saved())apply(system(),false)});
 document.addEventListener('DOMContentLoaded',function(){
  if(mount())return;
  var observer=new MutationObserver(function(){if(mount())observer.disconnect()});
  observer.observe(document.documentElement,{childList:true,subtree:true});
 });
 document.addEventListener('also:lang',function(){apply(root.getAttribute('data-site-theme')||'light',false)});
})();
