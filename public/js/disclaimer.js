let seen;try{seen=localStorage.getItem('ok')}catch{}
if(!seen)d.showModal();d.oncancel=e=>e.preventDefault();ok.onclick=()=>{try{localStorage.setItem('ok',1)}catch{}d.close()};again.onclick=()=>d.showModal();
