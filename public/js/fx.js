(()=>{
const calm=matchMedia('(prefers-reduced-motion: reduce)'),M=window.Motion,ac=new AbortController(),on={signal:ac.signal},frames=new Set(),observers=[];
/* flashlight */
document.querySelectorAll('[data-torch]').forEach(el=>{
  const veil=document.createElement('div'),btn=document.createElement('button');veil.className='torch';veil.setAttribute('aria-hidden','true');btn.type='button';btn.className='torch-btn';el.append(veil,btn);
  const set=v=>{el.classList.toggle('lit',v&&!calm.matches);btn.setAttribute('aria-pressed',v);btn.textContent=v?'Torch: on':'Torch: off'};
  set(el.dataset.torch!=='off'&&matchMedia('(pointer: fine)').matches&&(navigator.hardwareConcurrency||8)>4);
  let x,y,id=0;
  const move=e=>{if(!el.classList.contains('lit'))return;x=e.clientX;y=e.clientY;if(id)return;
    id=requestAnimationFrame(()=>{frames.delete(id);id=0;const r=el.getBoundingClientRect();el.style.setProperty('--x',x-r.left+'px');el.style.setProperty('--y',y-r.top+'px')});frames.add(id)};
  el.addEventListener('pointermove',move,{...on,passive:true});el.addEventListener('pointerdown',move,{...on,passive:true});
  btn.addEventListener('click',()=>set(btn.getAttribute('aria-pressed')!=='true'),on);
  calm.addEventListener('change',()=>set(!calm.matches&&btn.getAttribute('aria-pressed')==='true'),on);
});
/* scroll transitions */
let mm;
if(window.gsap){mm=gsap.matchMedia();mm.add('(prefers-reduced-motion: no-preference)',()=>{
  gsap.utils.toArray('main section:not(.ch) h2').forEach(h=>gsap.fromTo(h,{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)',duration:.9,ease:'power3.inOut',clearProps:'clipPath',scrollTrigger:{trigger:h,start:'top 88%',once:true}}));
  gsap.utils.toArray('#areas,#work').forEach(s=>gsap.fromTo(s,{clipPath:'inset(0% 4% 0% 4%)'},{clipPath:'inset(0% 0% 0% 0%)',ease:'none',scrollTrigger:{trigger:s,start:'top bottom',end:'top 35%',scrub:true}}));
  const t={trigger:'.cta-sec',start:'top 72%',once:true};
  gsap.from('.cta-sec p, .cta-sec .btn',{opacity:0,y:24,stagger:.12,duration:.6,scrollTrigger:t});
  gsap.from('.cta-sec svg .ink',{strokeDashoffset:1,duration:1.4,stagger:.15,ease:'power2.inOut',scrollTrigger:t});
})}
/* hover and tap */
if(M&&!calm.matches){document.documentElement.classList.add('mfx');
  const els=[...document.querySelectorAll('main .btn,.site-foot .btn,.cats button')].filter(e=>!e.closest('.ch,.diary'));
  const to=(e,v)=>M.animate(e,v,{type:'spring',stiffness:420,damping:24});
  if(els.length){observers.push(M.hover(els,e=>{to(e,{y:-3});return()=>to(e,{y:0})}),M.press(els,e=>{to(e,{scale:.96});return()=>to(e,{scale:1})}))}}
/* booking modal: moves the one real form in and out, so progress is kept */
const dlg=document.getElementById('bk-modal'),open=document.getElementById('bk-open'),diary=document.querySelector('#book .diary');
if(dlg&&open&&diary){
  const home=diary.parentNode,mark=document.createComment('diary');let anim,opener;
  const animate=(a,b)=>M&&!calm.matches?(anim=M.animate(dlg,{opacity:[a,b],y:[a?0:32,b?0:32]},{duration:.25,ease:'easeOut'})).finished:Promise.resolve();
  const restore=()=>{if(!dlg.contains(diary))return;mark.replaceWith(diary);home.style.minHeight='';document.documentElement.style.overflow='';opener?.focus({preventScroll:true})};
  const close=()=>animate(1,0).then(()=>{dlg.close();restore()});
  open.addEventListener('click',e=>{e.preventDefault();opener=open;home.style.minHeight=home.offsetHeight+'px';diary.before(mark);dlg.append(diary);document.documentElement.style.overflow='hidden';dlg.showModal();animate(0,1)},on);
  dlg.querySelector('[data-close]').addEventListener('click',close,on);
  dlg.addEventListener('cancel',e=>{e.preventDefault();close()},on);dlg.addEventListener('close',restore,on);
}
addEventListener('pagehide',e=>{if(e.persisted)return;ac.abort();frames.forEach(cancelAnimationFrame);observers.forEach(stop=>stop());mm?.revert()});
})();
