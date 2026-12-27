(()=>{
const $=s=>document.querySelector(s),head=$('header.nav'),nav=$('#site-nav'),btn=$('#nav-toggle'),links=[...nav.querySelectorAll('a')];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,M=calm?null:window.Motion;
document.documentElement.classList.add('js');
function menu(open,refocus){
  nav.classList.toggle('open',open);btn.setAttribute('aria-expanded',open);btn.textContent=open?'Close':'Menu';
  document.querySelectorAll('main,footer').forEach(e=>e.inert=open);document.body.style.overflow=open?'hidden':'';
  if(open&&M)M.animate(links,{opacity:[0,1],x:[-16,0]},{delay:M.stagger(.04),duration:.25});
  if(refocus)btn.focus();
}
btn.onclick=()=>menu(!nav.classList.contains('open'));
addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open'))menu(false,true)});
nav.addEventListener('click',e=>{if(e.target.closest('a'))menu(false)});
matchMedia('(min-width:1101px)').addEventListener('change',()=>menu(false));
if(M){M.hover(links,el=>{M.animate(el,{y:-2},{duration:.15});return()=>M.animate(el,{y:0},{duration:.15})});
  M.press([...links,btn],el=>{M.animate(el,{scale:.96},{duration:.1});return()=>M.animate(el,{scale:1},{duration:.1})})}
const home=location.pathname==='/',ids=['home','about','areas','services','insights','book','contact'];
function spy(){
  head.classList.toggle('solid',scrollY>10);
  let cur='';
  if(home){for(const id of ids){const s=document.getElementById(id);if(s&&s.getBoundingClientRect().top<innerHeight*.4)cur='/#'+id}
    if(innerHeight+scrollY>=document.documentElement.scrollHeight-4)cur='/#contact'}
  else if(location.pathname==='/book')cur='/#book';
  links.forEach(a=>a.getAttribute('href')===cur?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
}
addEventListener('scroll',spy,{passive:true});addEventListener('resize',spy);spy();
const dlg=document.getElementById('d'),again=$('#again');if(dlg&&again)again.hidden=false;
})();
