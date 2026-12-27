const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let rows=[],timer;
const toast=$('#toast'),dlg=$('#detail'),DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function say(t,keep){const e=toast;(dlg.open?dlg:document.body).append(e);e.textContent=t;clearTimeout(timer);if(!keep)timer=setTimeout(()=>e.textContent='',5000)}
function signedOut(){if(dlg.open)dlg.close();rows=[];$('#rows').innerHTML=$('#stats').innerHTML=dlg.innerHTML='';$('#app').hidden=true;$('#login').hidden=false}
async function api(path,method='GET',body){
  say('Loading…',true);
  try{const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),j=await r.json();
    if(r.status===401&&path!=='/api/admin/login'){signedOut();say('');return null}
    if(!r.ok){say(j.error);return null}say('');return j}
  catch{say('Could not reach the server. Try again.');return null}
}
const tag=s=>`<span class="tag ${esc(s)}">${esc(s)}</span>`;
function draw(){
  const f=Object.fromEntries(new FormData($('#filters')));
  const show=rows.filter(a=>a.client_name.toLowerCase().includes(f.name.toLowerCase())&&(!f.date||a.appointment_date===f.date)&&(!f.status||a.booking_status===f.status)&&(!f.type||a.consultation_type===f.type||a.visit_type===f.type));
  $('#rows').innerHTML=show.map(a=>`<tr><td>${esc(a.appointment_date)}<br>${esc(a.appointment_time)}<td>${esc(a.client_name)}<br><span class="ref">${esc(a.appointment_reference)}</span><td>${esc(a.practice_area)}<br>${esc(a.consultation_type)}<td>${tag(a.booking_status)}<td><button class="btn--ghost" data-id="${a.id}">View</button>`).join('');
  $('#empty').textContent=show.length?'':rows.length?'No appointments match these filters.':'No appointments yet.';
}
async function load(){
  const s=await api('/api/admin/stats');if(!s)return false;
  const list=await api('/api/admin/appointments');if(!list)return false;rows=list;
  $('#login').hidden=true;$('#app').hidden=false;
  $('#stats').innerHTML=Object.entries({total:'Total',today:'Today',pending:'Pending',confirmed:'Confirmed',completed:'Completed',cancelled:'Cancelled',upcoming:'Upcoming'}).map(([k,l])=>`<div><dt>${l}</dt><dd>${s[k]}</dd></div>`).join('');
  draw();return true;
}
async function view(name){
  document.querySelectorAll('#app section').forEach(e=>e.hidden=e.id!==name);
  document.querySelectorAll('[data-view]').forEach(b=>b.dataset.view===name?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  if(name!=='avail')return load();
  const v=await api('/api/admin/availability'),f=$('#hours');if(!v)return;
  $('#days').innerHTML=DAYS.map((d,i)=>`<label><input type="checkbox" value="${i}" ${v.days.includes(i)?'checked':''}>${d}</label>`).join('');
  for(const k of ['start','end','minutes'])f[k].value=v[k];
  f.breaks.value=v.breaks.map(b=>b.join('-')).join('\n');f.holidays.value=v.holidays.join('\n');f.blocked.value=v.blocked.join('\n');f.special.value=v.special.map(x=>`${x.date} ${x.start}-${x.end}`).join('\n');
}
function detail(a){
  const s=a.booking_status,open=!['Completed','Cancelled'].includes(s);
  dlg.innerHTML=`<h3>${esc(a.appointment_reference)}</h3>${tag(s)}<dl>${[['Visitor',a.client_name],['Phone',a.client_phone],['Email',a.client_email],['Prefers',a.preferred_contact],['Date',a.appointment_date],['Time',a.appointment_time+' IST'],['Duration',a.appointment_duration+' min'],['Consultation',[a.consultation_type,a.visit_type].filter(Boolean).join(', ')],['Matter',a.practice_area],['Description',a.appointment_description||'None'],['Requested',a.created_at+' UTC'],['Updated',a.updated_at+' UTC']].map(([k,v])=>`<dt class="ref">${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
  <p class="ref">Emails</p><ul>${(a.notifications||[]).map(n=>`<li>${esc(n.kind)} to ${esc(n.recipient||'nobody')}: ${esc({accepted:'accepted by provider',not_configured:'not sent, email not configured'}[n.status]||n.status)}${n.error?' ('+esc(n.error)+')':''}</li>`).join('')||'<li>None</li>'}</ul>
  ${open?`${s!=='Confirmed'?'<button data-act="Confirmed">Confirm</button>':''}${s!=='Pending'?'<button data-act="Completed">Mark completed</button>':''}<button class="btn--ghost" data-act="Cancelled">Cancel appointment</button><fieldset><legend>Reschedule</legend><label>New date<input type="date" id="rd"></label><label>Available time<select id="rt"></select></label><button type="button" data-act="Rescheduled">Reschedule</button></fieldset>`:''}<button type="button" class="btn--ghost" data-act="close">Close</button>`;
  dlg.dataset.id=a.id;if(!dlg.open)dlg.showModal();
}
dlg.addEventListener('change',async e=>{if(e.target.id!=='rd')return;const t=await api('/api/slots?date='+e.target.value);if(t){$('#rt').innerHTML=t.map(x=>`<option>${esc(x)}</option>`).join('');if(!t.length)say('No free times on that date.')}});
dlg.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,u='/api/admin/appointments/'+dlg.dataset.id;
  if(act==='close')return dlg.close();
  if(act==='Cancelled'&&!confirm('Cancel this appointment? It cannot be reopened.'))return;
  if(act==='Rescheduled'&&!$('#rt').value)return say('Choose a new date and time.');
  b.disabled=true;
  const a=act==='Cancelled'?await api(u+'/cancel','POST',{}):act==='Rescheduled'?await api(u+'/reschedule','POST',{date:$('#rd').value,time:$('#rt').value}):await api(u+'/status','PATCH',{status:act});
  b.disabled=false;if(a){detail(a);await load();say('Saved: '+a.booking_status)}
});
$('#rows').onclick=async e=>{const id=e.target.dataset.id;if(!id)return;const a=await api('/api/admin/appointments/'+id);if(a)detail(a)};
$('#filters').oninput=draw;$('#filters').onsubmit=e=>e.preventDefault();
$('#hours').onsubmit=async e=>{e.preventDefault();const f=e.target,lines=k=>f[k].value.split('\n').map(x=>x.trim()).filter(Boolean);
  const v={days:[...f.querySelectorAll('#days :checked')].map(x=>+x.value),start:f.start.value,end:f.end.value,minutes:+f.minutes.value,breaks:lines('breaks').map(x=>x.split('-')),holidays:lines('holidays'),blocked:lines('blocked'),special:lines('special').map(x=>{const[date,r='']=x.split(/\s+/),[start,end]=r.split('-');return{date,start,end}})};
  if(await api('/api/admin/availability','PUT',v))say('Availability saved.')};
$('#login form').onsubmit=async e=>{e.preventDefault();if(await api('/api/admin/login','POST',{password:e.target.password.value})){e.target.reset();view('overview')}};
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view));
$('#out').onclick=async()=>{if(await api('/api/admin/logout','POST',{}))signedOut()};
view('overview').then(ok=>{if(!ok)$('#login').hidden=false});
