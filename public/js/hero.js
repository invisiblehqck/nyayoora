(()=>{
if(!window.gsap)return;
const q=s=>document.querySelector(s);
gsap.registerPlugin(ScrollTrigger);
gsap.matchMedia().add('(prefers-reduced-motion: no-preference)',()=>{
  const tl=gsap.timeline({paused:true,defaults:{ease:'power3.out'}})
    .from('.ch-court',{opacity:0,duration:1})
    .from('.ch-word',{opacity:0,x:-60,duration:1},'-=.6')
    .fromTo('.ch-figure img',{clipPath:'inset(100% 0 0 0)'},{clipPath:'inset(0% 0 0 0)',duration:1.1,ease:'power4.inOut'},'-=.8')
    .from('.ch h1 b',{yPercent:105,duration:.8,stagger:.12},'-=.5')
    .from('.ch-role, .ch-copy>.ref, .ch-copy>p',{opacity:0,y:16,stagger:.1,duration:.5},'-=.3')
    .from('.ch-note li',{opacity:0,x:12,stagger:.08,duration:.3},'-=.3')
    .from('.ch-cta',{opacity:0,y:20,duration:.5},'-=.3');
  const d=q('#d');d&&d.open?d.addEventListener('close',()=>tl.play(),{once:true}):tl.play();
  const st={trigger:'.ch',start:'top top',end:'bottom top',scrub:true};
  gsap.to('.ch-word',{yPercent:35,ease:'none',scrollTrigger:st});
  gsap.to('.ch-figure',{yPercent:6,ease:'none',scrollTrigger:st});
});
const M=window.Motion;
if(M&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const b=[...document.querySelectorAll('.ch-cta a')],to=(e,v)=>M.animate(e,v,{type:'spring',stiffness:400,damping:22});
  M.hover(b,e=>{to(e,{y:-3});return()=>to(e,{y:0})});
  M.press(b,e=>{to(e,{scale:.95});return()=>to(e,{scale:1})});
}
})();
