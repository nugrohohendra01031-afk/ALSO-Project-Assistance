/* ALSO Engineers public website theme preference. */
(function(){
 'use strict';
 var key='alsoengineers.site-theme',root=document.documentElement;
 function system(){return matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}
 function saved(){try{var v=localStorage.getItem(key);return v==='dark'||v==='light'?v:null}catch(e){return null}}
 function apply(theme,persist){
  root.setAttribute('data-site-theme',theme);
  var meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.setAttribute('content',theme==='dark'?'#111d26':'#f5f7f8');
  document.querySelectorAll('[data-site-theme-toggle]').forEach(function(b){
   b.innerHTML='<span class="site-theme-icon" aria-hidden="true">'+(theme==='dark'?'☀':'☾')+'</span><span class="site-theme-label">'+(theme==='dark'?'Light':'Dark')+'</span>';
   b.title=theme==='dark'?'Light appearance':'Dark appearance';
   b.setAttribute('aria-label',theme==='dark'?'Switch to light appearance':'Switch to dark appearance');
   b.setAttribute('aria-pressed',String(theme==='dark'));
  });
  if(persist){try{localStorage.setItem(key,theme)}catch(e){}}
 }
 function mount(){
  var nav=document.querySelector('header .nav');
  if(!nav||nav.querySelector('[data-site-theme-toggle]'))return;
  var b=document.createElement('button');b.type='button';b.className='site-theme-toggle';b.setAttribute('data-site-theme-toggle','');
  b.addEventListener('click',function(){apply(root.getAttribute('data-site-theme')==='dark'?'light':'dark',true)});
  var menu=nav.querySelector('.menu');nav.insertBefore(b,menu||null);
  apply(saved()||system(),false);
 }
 apply(saved()||system(),false);
 var media=matchMedia('(prefers-color-scheme: dark)');
 if(media.addEventListener)media.addEventListener('change',function(){if(!saved())apply(system(),false)});
 document.addEventListener('DOMContentLoaded',mount,{once:true});
})();
