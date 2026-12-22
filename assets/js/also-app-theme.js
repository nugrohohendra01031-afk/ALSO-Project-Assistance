/* ALSO Project Assistant — persistent light/dark theme switch. */
(function(){
 'use strict';
 var KEY='also.project-assistant.theme';
 var root=document.documentElement;
 function saved(){try{var v=localStorage.getItem(KEY);return v==='dark'||v==='light'?v:null}catch(e){return null}}
 function current(){return root.getAttribute('data-also-theme')||'dark'}
 function paint(theme){
  root.setAttribute('data-also-theme',theme);
  document.querySelectorAll('[data-also-theme-toggle]').forEach(function(b){
   var next=theme==='dark'?'light':'dark';
   b.innerHTML='<span aria-hidden="true">'+(theme==='dark'?'☼':'☾')+'</span><span class="also-theme-label">'+(next==='light'?'Switch to light theme':'Switch to dark theme')+'</span>';
   b.setAttribute('aria-label',next==='light'?'Switch to light theme':'Switch to dark theme');
   b.setAttribute('title',next==='light'?'Switch to light theme':'Switch to dark theme');
   b.setAttribute('aria-pressed',String(theme==='light'));
  });
  try{localStorage.setItem(KEY,theme)}catch(e){}
 }
 function makeButton(className){
  var b=document.createElement('button');b.type='button';b.className='also-theme-toggle '+className;b.setAttribute('data-also-theme-toggle','');b.addEventListener('click',function(){paint(current()==='dark'?'light':'dark')});return b;
 }
 function mount(){
  paint(saved()||'light');
  var host=document.querySelector('.topright');
  if(host&&!host.querySelector('[data-also-theme-toggle]'))host.appendChild(makeButton(''));
  else if(!host){
   var top=document.querySelector('header.top');
   if(top&&!top.querySelector('[data-also-theme-toggle]')){var logout=document.getElementById('logout');top.insertBefore(makeButton(''),logout||null)}
  }
  var loginVisual=document.querySelector('#login .visual');if(loginVisual&&!loginVisual.querySelector('[data-also-theme-toggle]'))loginVisual.appendChild(makeButton('also-login-theme'));
  paint(current());
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
