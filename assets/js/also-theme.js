/* ALSO Project Assistant — theme preference and accessible switch. */
(function(){
 'use strict';
 var KEY='also.theme',root=document.documentElement;
 function readSaved(){try{var v=localStorage.getItem(KEY);return v==='light'||v==='dark'?v:null}catch(e){return null}}
 function systemTheme(){return window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}
 function current(){return root.getAttribute('data-theme')||systemTheme()}
 function apply(theme,save){
  if(theme!=='light'&&theme!=='dark')return;
  root.setAttribute('data-theme',theme);
  if(save){try{localStorage.setItem(KEY,theme)}catch(e){}}
  document.querySelectorAll('[data-also-theme-toggle]').forEach(updateButton);
 }
 function updateButton(btn){
  var light=current()==='light';
  btn.setAttribute('aria-label',light?'Switch to dark theme':'Switch to light theme');
  btn.setAttribute('aria-pressed',String(light));
  btn.title=light?'Switch to dark theme':'Switch to light theme';
  btn.innerHTML='<span class="theme-icon" aria-hidden="true">'+(light?'☾':'☀')+'</span><span class="theme-label">'+(light?'Light':'Dark')+'</span>';
 }
 function makeButton(){
  var btn=document.createElement('button');
  btn.type='button';btn.className='also-theme-toggle';btn.setAttribute('data-also-theme-toggle','');
  btn.addEventListener('click',function(){apply(current()==='dark'?'light':'dark',true)});
  updateButton(btn);return btn;
 }
 function mount(){
  var loginCard=document.querySelector('#login .card');
  if(loginCard&&!loginCard.querySelector('[data-also-theme-toggle]')){
   var loginWrap=document.createElement('div');loginWrap.className='also-login-theme';
   loginWrap.appendChild(makeButton());loginCard.insertBefore(loginWrap,loginCard.firstChild);
  }
  var topRight=document.querySelector('.topright'),top=document.querySelector('.top');
  var host=topRight||top;
  if(host&&!host.querySelector('[data-also-theme-toggle]')){
   var button=makeButton();
   if(topRight)host.insertBefore(button,host.firstChild);else host.insertBefore(button,host.firstChild);
  }
  if(!loginCard&&!host){
   var floating=makeButton();document.body.appendChild(floating);
   floating.style.position='fixed';floating.style.top='12px';floating.style.right='12px';floating.style.zIndex='1000';
  }
 }
 var saved=readSaved();apply(saved||systemTheme(),false);
 if(window.matchMedia){
  var media=window.matchMedia('(prefers-color-scheme: light)');
  var onSystemChange=function(){if(!readSaved())apply(systemTheme(),false)};
  if(media.addEventListener)media.addEventListener('change',onSystemChange);
  else if(media.addListener)media.addListener(onSystemChange);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();