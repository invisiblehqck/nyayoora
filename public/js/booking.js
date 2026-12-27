(()=>{
const $=id=>document.getElementById(id),form=$('bk'),body=$('bk-body'),title=$('bk-title'),err=$('bk-err'),next=$('bk-next'),back=$('bk-back');
const S={req:Date.now().toString(36)+Math.random().toString(36).slice(2),mode:'',visit:'',area:'',date:'',time:'',name:'',phone:'',email:'',contact:'',note:''};
const NAMES={'Consumer':'Consumer Protection','Commercial and arbitration':'Commercial & Arbitration','Cheque bounce and recovery':'Cheque Bounce & Recovery'},nm=v=>NAMES[v]||v;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
let cfg,step=0,month=today.slice(0,7),seq=0,sending=false;
async function get(u){const r=await fetch(u);if(!r.ok)throw 0;return r.json()}
const radios=(key,label,list)=>`<fieldset><legend>${label}</legend><div class="opts">${list.map(v=>`<label class="opt"><input type="radio" name="${key}" value="${esc(v)}" ${S[key]===v?'checked':''}>${esc(nm(v))}</label>`).join('')}</div></fieldset>`;
const field=(k,l,t,extra)=>`<label>${l}<input name="${k}" type="${t}" inputmode="${t==='tel'?'tel':t==='email'?'email':'text'}" value="${esc(S[k])}" ${extra}></label>`;
const nice=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-IN',{dateStyle:'full',timeZone:'UTC'});
const titles=['Consultation type','Legal matter','Choose a date','Choose a time','Your details','Review your request'];
function mark(){document.querySelectorAll('.steps li').forEach((l,i)=>i===step?l.setAttribute('aria-current','step'):l.removeAttribute('aria-current'))}
async function render(focus){
  const mine=++seq;err.textContent='';mark();title.textContent=titles[step];back.hidden=!step;next.disabled=false;next.textContent=step===5?'Submit Appointment Request':'Continue';
  if(focus){title.focus();if(window.Motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)window.Motion.animate(body,{opacity:[0,1],x:[14,0]},{duration:.25})}
  document.querySelectorAll('.steps li').forEach((l,i)=>l.classList.toggle('done',i<step));
  if(step===0)body.innerHTML=radios('mode','How would you like to consult?',cfg.types)+radios('visit','Is this your first consultation on the matter?',cfg.visits);
  if(step===1)body.innerHTML=radios('area','Practice area',cfg.areas);
  if(step===4)body.innerHTML=`<p class="ref">${esc(S.mode)} · ${esc(S.visit)} · ${esc(nm(S.area))}<br>${nice(S.date)}, ${S.time} IST</p>`+field('name','Full name','text','maxlength="80" autocomplete="name" required')+field('phone','Phone','tel','autocomplete="tel" required')+field('email','Email','email','autocomplete="email" required')+radios('contact','Preferred communication',cfg.contact)+`<label>Short description (optional)<textarea name="note" maxlength="500">${esc(S.note)}</textarea></label><p>Do not include documents or sensitive details. Your details are used to arrange this appointment. A request does not create an advocate-client relationship.</p>`;
  if(step===5)body.innerHTML='<dl class="review">'+[['Consultation',S.mode+', '+S.visit,0],['Practice area',nm(S.area),1],['Date',nice(S.date),2],['Time',S.time+' IST',3],['Name',S.name,4],['Phone',S.phone,4],['Email',S.email,4],['Contact by',S.contact,4],['Description',S.note||'None',4]].map(([k,v,g])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd><dd><button type="button" class="btn--ghost" data-go="${g}" aria-label="Edit ${k.toLowerCase()}">Edit</button></dd></div>`).join('')+'</dl>';
  if(step===2||step===3){
    body.innerHTML='<p>Checking availability…</p>';next.disabled=true;
    try{
      const data=await get(step===2?'/api/days?month='+month:'/api/slots?all=1&date='+S.date);if(mine!==seq)return;
      next.disabled=false;
      if(step===3){if(!data.some(x=>x.free&&x.time===S.time))S.time='';
        body.innerHTML=`<p>${nice(S.date)} · ${cfg.minutes} minutes · India time (IST)</p>`+(data.some(x=>x.free)?`<fieldset><legend>Times (struck-through times are unavailable)</legend><div class="opts times">${data.map(x=>`<label class="opt"><input type="radio" name="time" value="${x.time}" ${x.free?'':'disabled'} ${S.time===x.time?'checked':''}>${x.time}</label>`).join('')}</div></fieldset>`:'<p>No times remain on this date. Go back and pick another.</p>')}
      else calendar(data);
    }catch{if(mine!==seq)return;body.innerHTML='<p>Availability could not be loaded.</p><button type="button" data-retry>Try again</button>'}
  }
}
function calendar(open){
  const [y,m]=month.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1)),days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const last=cfg.last.slice(0,7);
  let cells='Su Mo Tu We Th Fr Sa'.split(' ').map(d=>`<span aria-hidden="true">${d}</span>`).join('')+'<span></span>'.repeat(first.getUTCDay());
  const focusDay=open.includes(S.date)?S.date:open[0];
  for(let d=1;d<=days;d++){const iso=`${month}-${String(d).padStart(2,'0')}`,ok=open.includes(iso);
    cells+=`<button type="button" data-date="${iso}" aria-label="${nice(iso)}${ok?'':', unavailable'}" aria-disabled="${!ok}" aria-pressed="${S.date===iso}" tabindex="${iso===(focusDay||month+'-01')?0:-1}">${d}</button>`}
  body.innerHTML=`<div class="cal-head"><button type="button" data-month="-1" aria-label="Previous month" ${month<=today.slice(0,7)?'disabled':''}>‹</button><span>${first.toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})}</span><button type="button" data-month="1" aria-label="Next month" ${month>=last?'disabled':''}>›</button></div><div class="cal" role="group" aria-label="Dates. Use arrow keys.">${cells}</div>${open.length?'':'<p>No dates are available this month.</p>'}`;
}
body.addEventListener('input',e=>{if(e.target.name){S[e.target.name]=e.target.value;err.textContent=''}});
body.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.go){step=+b.dataset.go;render(true)}
  else if(b.dataset.month){const [y,m]=month.split('-').map(Number);month=new Date(Date.UTC(y,m-1+ +b.dataset.month,1)).toISOString().slice(0,7);render()}
  else if(b.dataset.date&&b.getAttribute('aria-disabled')==='false'){S.date=b.dataset.date;body.querySelectorAll('[data-date]').forEach(x=>x.setAttribute('aria-pressed',x===b));err.textContent=''}
  else if('retry' in b.dataset)render()});
body.addEventListener('keydown',e=>{const step_={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key],b=e.target.closest('[data-date]');if(!step_||!b)return;e.preventDefault();
  const all=[...body.querySelectorAll('[data-date]')],n=all[all.indexOf(b)+step_];if(n){b.tabIndex=-1;n.tabIndex=0;n.focus()}});
function problem(){
  if(step===0&&!(S.mode&&S.visit))return'Choose how you want to consult and the visit type.';
  if(step===1&&!S.area)return'Choose a practice area.';
  if(step===2&&!S.date)return'Choose an available date.';
  if(step===3&&!S.time)return'Choose an available time.';
  if(step===4){const bad=[['name',S.name.trim().length<2,'Enter your full name.'],['phone',!/^\+?[\d ]{10,15}$/.test(S.phone.trim()),'Enter a phone number of 10 to 15 digits.'],['email',!/^\S+@\S+\.\S+$/.test(S.email.trim()),'Enter a valid email address.']];
    body.querySelectorAll('.ferr').forEach(x=>x.remove());body.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));
    let first;for(const[k,wrong,msg]of bad){if(!wrong)continue;const i=body.querySelector(`[name=${k}]`);i.setAttribute('aria-invalid','true');i.setAttribute('aria-describedby','err-'+k);i.insertAdjacentHTML('afterend',`<span class="ferr" id="err-${k}">${msg}</span>`);first=first||i}
    if(first){first.focus();return'Please correct the highlighted fields.'}
    if(!S.contact)return'Choose how we should contact you.'}
}
back.onclick=()=>{if(!sending){step--;render(true)}};
form.onsubmit=async e=>{e.preventDefault();if(sending||!cfg)return;const p=problem();if(p){err.textContent=p;return}
  if(step<5){step++;render(true);return}
  sending=true;next.disabled=back.disabled=true;next.textContent='Sending…';err.textContent='';
  let r,j;try{r=await fetch('/api/book',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(S)});j=await r.json()}catch{r=null}
  sending=false;back.disabled=false;next.disabled=false;next.textContent='Submit Appointment Request';
  if(r?.status===201&&j.ref){step=6;mark();title.textContent='Your Appointment Request Has Been Received.';form.querySelector('.bk-nav').hidden=true;
    body.innerHTML=`<div class="receipt"><p class="ref">Reference ${esc(j.ref)}</p><dl>${[['Status',j.status+' (awaiting confirmation)'],['Date',nice(S.date)],['Time',S.time+' IST'],['Consultation',S.mode+', '+S.visit],['Matter',nm(S.area)],['Name',S.name],['Contact by',S.contact]].map(([a,b])=>`<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl><p>Please note your reference. Your request is pending until the advocate confirms it. Questions: +91 89206 89976 or +91 88512 48119.</p></div>`;title.focus();return}
  if(r?.status===409&&/no longer available/.test(j.error)){S.time='';step=3;await render(true);err.textContent=j.error;return}
  err.textContent=r&&j?.error||'We could not confirm that your request was saved. Press Submit Appointment Request again (it will not book twice), or call +91 89206 89976.';
};
document.addEventListener('click',e=>{const a=e.target.closest('a[data-area]');if(a&&step<6){S.area=a.dataset.area;if(step===1&&cfg)render()}});
(async function load(){try{cfg=await get('/api/config');render()}catch{body.innerHTML='<p>The booking diary could not be loaded. Please call +91 89206 89976.</p>'}})();
})();
