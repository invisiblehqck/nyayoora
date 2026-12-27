// Email through Resend's HTTP API. Rows are queued in the same transaction as the booking change.
const {db}=require('./db');
const env=process.env,URL_=env.EMAIL_API_URL||'https://api.resend.com/emails';
const configured=()=>!!(env.RESEND_API_KEY&&env.MAIL_FROM);
const PHONES='+91 89206 89976, +91 88512 48119';
const CONTACT=env.CONTACT_EMAIL||'guptarashmi246@gmail.com';
const COPY={
 advocate:['New appointment request','A visitor has requested an appointment.','Review and confirm it in the admin dashboard.'],
 received:['We received your request','Your appointment request has been received. It is not yet confirmed.','The chamber will confirm the time. This request does not create an advocate-client relationship.'],
 confirmed:['Appointment confirmed','Your appointment is confirmed.','Please be ready a few minutes early and keep relevant papers with you. Call or email if you cannot attend.'],
 cancelled:['Appointment cancelled','This appointment has been cancelled.','Call or email if you would like another time.'],
 rescheduled:['Appointment rescheduled','Your appointment has a new date or time, shown below.','If the new time does not suit you, please call or email.'],
 reminder:['Appointment reminder','This is a reminder of your upcoming appointment.','Keep your reference and relevant papers with you. Call or email if you cannot attend.']};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function render(kind,a){
  const[title,intro,next]=COPY[kind],to=kind==='advocate';
  const date=new Date(a.appointment_date+'T00:00:00+05:30').toLocaleDateString('en-IN',{dateStyle:'full',timeZone:'Asia/Kolkata'});
  const rows=[['Reference',a.appointment_reference],['Date',date],['Time',a.appointment_time+' IST (Asia/Kolkata)'],['Duration',a.appointment_duration+' minutes'],['Consultation',[a.consultation_type,a.visit_type].filter(Boolean).join(', ')],['Matter',a.practice_area],...(to?[['Visitor',a.client_name],['Phone',a.client_phone],['Email',a.client_email],['Prefers',a.preferred_contact||'Not stated']]:[])];
  const hello=to?'':`Dear ${a.client_name},`,foot=`NYAYOORA | Rashmi Gupta, Advocate | ${PHONES} | ${CONTACT}`;
  return{subject:`${title} (${a.appointment_reference})`,
    text:[hello,intro,'',...rows.map(r=>r.join(': ')),'',next,'',foot].join('\n'),
    html:`<div style="max-width:560px;margin:auto;font-family:Arial,sans-serif;color:#292725;background:#F5F1E8;border:1px solid #C5A15B"><div style="background:#111110;color:#C5A15B;padding:20px;text-align:center;border-bottom:4px solid #C5A15B">${env.SITE_URL?`<img src="${esc(env.SITE_URL.replace(/\/$/,''))}/brand-email.png" width="280" alt="NYAYOORA" style="max-width:100%;height:auto">`:`<div style="font:bold 28px Georgia,serif;letter-spacing:5px">NYAYOORA</div>`}<div style="font:12px Arial,sans-serif;color:#F5F1E8;letter-spacing:2px;margin-top:6px">JUSTICE &bull; GUIDANCE &bull; SOLUTIONS</div><div style="font:14px Georgia,serif;color:#F5F1E8;margin-top:8px">Rashmi Gupta, Advocate</div></div><div style="padding:20px"><h2 style="font-family:Georgia,serif;color:#681F28">${title}</h2><p>${esc(hello)}</p><p>${intro}</p><table cellpadding="6">${rows.map(([k,v])=>`<tr><td><b>${k}</b></td><td>${esc(v)}</td></tr>`).join('')}</table><p>${next}</p><hr><p style="font-size:13px">${foot}</p></div></div>`};
}
// kinds used in the database: advocate, received, confirmed, cancelled, rescheduled, reminder
function enqueue(a,kind){
  if(kind!=='reminder'&&kind!=='advocate'&&kind!=='received'&&!['confirmed','cancelled','rescheduled'].includes(kind))return;
  const to=kind==='advocate'?env.ADVOCATE_EMAIL:a.client_email,slot=a.appointment_date+' '+a.appointment_time;
  const seq=['advocate','received','reminder'].includes(kind)?'':db.prepare('SELECT COUNT(*) n FROM notifications WHERE appointment_id=?').get(a.id).n;
  db.prepare('INSERT OR IGNORE INTO notifications(appointment_id,kind,recipient,dedupe,scheduled_for,status) VALUES(?,?,?,?,?,?)')
    .run(a.id,kind,to||'',`${kind}:${a.id}:${slot}:${seq}`,slot,configured()&&to?'pending':'not_configured');
}
const current=(n,a)=>n.kind==='advocate'||n.kind==='received'||(n.scheduled_for===a.appointment_date+' '+a.appointment_time&&{confirmed:['Confirmed'],cancelled:['Cancelled'],rescheduled:['Rescheduled','Confirmed'],reminder:['Confirmed','Rescheduled']}[n.kind].includes(a.booking_status));
const later=min=>new Date(Date.now()+min*6e4).toISOString().slice(0,19).replace('T',' ');
let busy=false;
async function flush(){
  if(busy||!configured())return;busy=true;
  try{
    for(const n of db.prepare("SELECT * FROM notifications WHERE status IN('pending','sending') AND next_at<=CURRENT_TIMESTAMP ORDER BY id LIMIT 20").all()){
      // claim the row so that a second process cannot send it too
      if(!db.prepare("UPDATE notifications SET status='sending',attempts=attempts+1,next_at=? WHERE id=? AND status IN('pending','sending') AND next_at<=CURRENT_TIMESTAMP").run(later(10),n.id).changes)continue;
      const done=(status,id,error,wait=0)=>db.prepare("UPDATE notifications SET status=?,provider_id=?,error=?,next_at=?,sent_at=CASE WHEN ?='accepted' THEN CURRENT_TIMESTAMP END WHERE id=?").run(status,id,error,later(wait),status,n.id);
      const a=db.prepare('SELECT * FROM appointments WHERE id=?').get(n.appointment_id);
      if(!current(n,a)){done('superseded',null,null);continue}
      let code=0,id;
      try{const r=await fetch(URL_,{method:'POST',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':`${a.appointment_reference}/${n.dedupe}`},body:JSON.stringify({from:env.MAIL_FROM,to:n.recipient.split(','),reply_to:CONTACT,...render(n.kind,a)})});
        code=r.status;if(r.ok)id=(await r.json()).id}catch{}
      if(id)done('accepted',id,null);
      else if((!code||code===429||code>=500)&&n.attempts<4)done('pending',null,'HTTP '+code,[1,5,30,120][n.attempts]);
      else{done('failed',null,'HTTP '+code);console.error('email failed: notification',n.id,'HTTP',code)}
    }
  }finally{busy=false}
}
function reminders(){
  const hours=+(env.REMINDER_HOURS??24);if(!configured()||!hours)return;
  const ist=ms=>new Date(ms+19800000).toISOString().slice(0,16).replace('T',' ');
  for(const a of db.prepare("SELECT * FROM appointments WHERE booking_status IN('Confirmed','Rescheduled') AND appointment_date||' '||appointment_time>? AND appointment_date||' '||appointment_time<=?").all(ist(Date.now()),ist(Date.now()+hours*36e5)))enqueue(a,'reminder');
}
const kick=()=>setImmediate(()=>flush().catch(e=>console.error(e.message)));
function tick(){try{reminders()}catch(e){console.error(e.message)}kick()}
setImmediate(tick);setInterval(tick,+env.MAIL_INTERVAL_MS||30000).unref();
const history=id=>db.prepare('SELECT kind,recipient,status,attempts,error,sent_at FROM notifications WHERE appointment_id=? ORDER BY id').all(id);
module.exports={enqueue,kick,history,configured};
