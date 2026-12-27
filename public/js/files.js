(()=>{
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(!window.gsap||calm)return;
document.querySelectorAll('.file details').forEach(d=>d.addEventListener('toggle',()=>{
  if(d.open)gsap.fromTo(d.querySelector('.sheet'),{rotationX:-70,opacity:0,transformOrigin:'top',transformPerspective:700},{rotationX:0,opacity:1,duration:.55,ease:'power3.out',clearProps:'transform'});
  ScrollTrigger.refresh();
}));
gsap.utils.toArray('.file').forEach(el=>gsap.from(el,{opacity:0,y:36,duration:.6,scrollTrigger:{trigger:el,start:'top 88%',once:true}}));
})();
