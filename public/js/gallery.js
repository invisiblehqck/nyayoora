(()=>{
const lb=document.getElementById('lb'),grid=document.querySelector('.masonry');if(!lb||!grid)return;
const M=matchMedia('(prefers-reduced-motion: reduce)').matches?null:window.Motion;
const tiles=[...grid.children],chips=[...document.querySelectorAll('#gallery .cats button')],img=lb.querySelector('img'),cap=lb.querySelector('figcaption');
let list=[],at=0,opener;
function show(i){
  at=(i+list.length)%list.length;const a=list[at],t=a.querySelector('img'),label=`${a.querySelector('span').textContent} (${at+1} of ${list.length})`;
  img.alt=t.alt;cap.textContent='Loading…';
  img.onload=()=>{cap.textContent=label;if(M)M.animate(img,{opacity:[0,1],scale:[.98,1]},{duration:.25})};
  img.onerror=()=>{cap.textContent='This photograph could not be loaded.'};
  img.src=a.getAttribute('href');
}
grid.addEventListener('click',e=>{const a=e.target.closest('a');if(!a||e.ctrlKey||e.metaKey)return;e.preventDefault();
  list=tiles.filter(x=>!x.hidden).map(x=>x.firstElementChild);opener=a;lb.showModal();document.documentElement.style.overflow='hidden';show(list.indexOf(a))});
lb.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;b.dataset.step?show(at+ +b.dataset.step):lb.close()});
lb.addEventListener('keydown',e=>{if(e.key==='ArrowRight')show(at+1);if(e.key==='ArrowLeft')show(at-1)});
lb.addEventListener('close',()=>{document.documentElement.style.overflow='';img.removeAttribute('src');opener?.focus({preventScroll:true})});
chips.forEach(c=>c.addEventListener('click',()=>{
  chips.forEach(x=>x.setAttribute('aria-pressed',x===c));
  tiles.forEach(t=>t.hidden=!!c.dataset.cat&&!t.dataset.cats.split('|').includes(c.dataset.cat));
  if(M)M.animate(tiles.filter(t=>!t.hidden),{opacity:[0,1],y:[14,0]},{delay:M.stagger(.05),duration:.3});
  window.ScrollTrigger?.refresh();
}));
if(window.gsap&&M)tiles.forEach(t=>gsap.from(t.firstElementChild,{opacity:0,y:28,duration:.6,scrollTrigger:{trigger:t,start:'top 92%',once:true}}));
})();
