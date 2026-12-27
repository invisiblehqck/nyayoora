(()=>{
if(!window.gsap)return;
gsap.matchMedia().add('(prefers-reduced-motion: no-preference)',()=>{
  gsap.from('.line-fill',{scaleY:0,ease:'none',scrollTrigger:{trigger:'.line',start:'top 70%',end:'bottom 70%',scrub:true}});
  gsap.utils.toArray('.stage').forEach(el=>gsap.from(el.children,{opacity:0,x:24,duration:.55,stagger:.1,scrollTrigger:{trigger:el,start:'top 80%',once:true}}));
  gsap.from('.journal li',{opacity:0,y:18,duration:.5,stagger:.06,scrollTrigger:{trigger:'.journal',start:'top 80%',once:true}});
});
})();
