/* ALSO Project Assistant theme preference and accessible switch. */
(function(){
 'use strict';
 var KEY='also-project-assistant-theme';
 var root=document.documentElement;
 function getSaved(){try{var v=localStorage.getItem(KEY);return v==='dark'||v==='light'?v:'light'}catch(e){return 'light'}}
 function apply(theme,save){
  theme=theme==='dark'?'dark':'light';
  root.setAttribute('data-also-theme',theme);
  if(save){try{localStorage.setItem(KEY,theme)}catch(e){}}
  document.querySelectorAll('[data-also-theme-toggle]').forEach(function(button){
   var dark=theme==='dark';
   button.innerHTML=(dark
    ?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg><span class="also-theme-label">Light</span>'
    :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg><span class="also-theme-label">Dark</span>');
   button.setAttribute('aria-label',dark?'Switch to light theme':'Switch to dark theme');
   button.setAttribute('title',dark?'Switch to light theme':'Switch to dark theme');
   button.setAttribute('aria-pressed',dark?'true':'false');
  });
 }
 function makeButton(className){
  var b=document.createElement('button');
  b.type='button';b.className='also-theme-toggle '+(className||'');
  b.setAttribute('data-also-theme-toggle','');
  b.addEventListener('click',function(){apply(root.getAttribute('data-also-theme')==='dark'?'light':'dark',true)});
  return b;
 }
 function mount(){
  var topRight=document.querySelector('.portfolio-top .topright')||document.querySelector('.topright');
  if(topRight){
   var toggle=topRight.querySelector('[data-also-theme-toggle]');
   if(!toggle)toggle=makeButton('');
   var signOut=Array.prototype.find.call(topRight.querySelectorAll('button'),function(button){
    return /^(sign out|keluar)$/i.test((button.textContent||'').trim());
   });
   if(signOut)topRight.insertBefore(toggle,signOut);
   else if(toggle.parentNode!==topRight||toggle!==topRight.lastElementChild)topRight.appendChild(toggle);
   if(!topRight.__alsoThemeOrderObserver){
    var observer=new MutationObserver(function(){
     var current=topRight.querySelector('[data-also-theme-toggle]');
     var exit=Array.prototype.find.call(topRight.querySelectorAll('button'),function(button){
      return /^(sign out|keluar)$/i.test((button.textContent||'').trim());
     });
     if(current&&exit&&current.nextElementSibling!==exit)topRight.insertBefore(current,exit);
    });
    observer.observe(topRight,{childList:true});
    topRight.__alsoThemeOrderObserver=observer;
   }
  }else{
   var top=document.querySelector('#app .top');
   if(top&&!top.querySelector('[data-also-theme-toggle]'))top.appendChild(makeButton(''));
  }
  var loginSide=document.querySelector('#login .login-side');
  if(loginSide&&!loginSide.querySelector('[data-also-theme-toggle]')){
   var b=makeButton('also-theme-login-toggle');
   loginSide.insertBefore(b,loginSide.firstChild);
  }
  apply(root.getAttribute('data-also-theme')||'light',false);
 }
 apply(getSaved(),false);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);
 else mount();
})();
