(()=>{
if(!window.gsap)return;
gsap.matchMedia().add('(prefers-reduced-motion: no-preference)',()=>{
  const once=el=>({trigger:el,start:'top 82%',once:true});
  gsap.fromTo('.ab-photo img',{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0% 0)',duration:1,ease:'power3.inOut',clearProps:'clipPath',scrollTrigger:once('.ab-photo')});
  gsap.from('.ab-intro > :not(h2,.ab-line)',{opacity:0,y:18,duration:.6,stagger:.08,ease:'power2.out',scrollTrigger:once('.ab-intro')});
  gsap.from('.ab-line',{scaleX:0,duration:.8,delay:.2,scrollTrigger:once('.ab-intro')});
  gsap.from('.ab-row',{opacity:0,y:18,duration:.5,stagger:.08,scrollTrigger:once('.ab-grid')});
});
})();
