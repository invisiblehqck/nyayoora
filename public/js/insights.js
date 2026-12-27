(()=>{
const M=matchMedia('(prefers-reduced-motion: reduce)').matches?null:window.Motion;
document.querySelectorAll('.qa').forEach(q=>{
  const b=q.querySelector('button'),p=q.querySelector('[role=region]');let anim;
  b.setAttribute('aria-expanded','false');p.hidden=true;
  b.addEventListener('click',()=>{
    const open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',open);anim?.stop();
    if(!M){p.hidden=!open;return}
    const from=p.hidden?0:p.offsetHeight;p.hidden=false;p.style.height='auto';
    const run=anim=M.animate(p,{height:[from+'px',(open?p.scrollHeight:0)+'px']},{duration:.3,ease:'easeOut'});
    run.finished.then(()=>{if(run!==anim)return;p.hidden=!open;p.style.height=''});
  });
});
const chips=[...document.querySelectorAll('#insights .cats button')],none=document.getElementById('none');
chips.forEach(c=>c.onclick=()=>{
  chips.forEach(x=>x.setAttribute('aria-pressed',x===c));
  const all=[...document.querySelectorAll('.articles article')];let n=0;
  all.forEach(a=>{a.hidden=c.dataset.cat&&a.dataset.cat!==c.dataset.cat;if(!a.hidden)n++});
  if(none)none.textContent=all.length&&!n?'No articles in this category yet.':'';
});
})();
(()=>{
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
const items=[...document.querySelectorAll('.soon>*,.articles article')];
if(window.gsap)items.forEach(el=>gsap.from(el,{opacity:0,duration:.7,clipPath:'inset(8% 0 0 0)',clearProps:'clipPath',scrollTrigger:{trigger:el,start:'top 90%',once:true}}));
const M=window.Motion,cards=[...document.querySelectorAll('.articles article')];
if(M&&cards.length)M.hover(cards,c=>{M.animate(c,{y:-4},{duration:.2});return()=>M.animate(c,{y:0},{duration:.2})});
})();
