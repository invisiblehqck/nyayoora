const test=require('node:test'),assert=require('node:assert'),http=require('http'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const DB=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'rg-')),'n.db'),sent=[];let fail=1,server,fake,cookie,date,slots;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const call=async(u,method='GET',body)=>{const r=await fetch('http://localhost:3121'+u,{method,headers:{'Content-Type':'application/json',Cookie:cookie||''},body:body&&JSON.stringify(body)});return{s:r.status,j:await r.json(),c:r.headers.get('set-cookie')}};
test.before(async()=>{
  fake=http.createServer(async(q,r)=>{let b='';for await(const c of q)b+=c;if(fail-->0){r.writeHead(422);return r.end('{}')}sent.push({key:q.headers['idempotency-key'],...JSON.parse(b)});r.end(JSON.stringify({id:'m'+sent.length}))}).listen(3122);
  server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:3121,DB_PATH:DB,ADMIN_PASSWORD:'test-password-123',RESEND_API_KEY:'test',MAIL_FROM:'a@example.com',ADVOCATE_EMAIL:'adv@example.com',EMAIL_API_URL:'http://localhost:3122',MAIL_INTERVAL_MS:200,REMINDER_HOURS:2000}});
  for(;;){try{await call('/api/config');break}catch{await wait(100)}}
  cookie=(await call('/api/admin/login','POST',{password:'test-password-123'})).c.split(';')[0];
  for(let i=2;!date;i++){const d=new Date(Date.now()+i*864e5).toISOString().slice(0,10),r=await call('/api/slots?date='+d);if(r.j.length>4){date=d;slots=r.j}}});
test.after(()=>{server.kill();fake.close()});
test('each event sends once; failures are not reported as sent',async()=>{
  const body={name:'Test <i>',phone:'9000000001',email:'v@example.com',mode:'Online',visit:'Initial consultation',contact:'Email',area:'Consumer',date,time:slots[0],req:'x'};
  await call('/api/book','POST',body);await call('/api/book','POST',body);await wait(700);
  const id=(await call('/api/admin/appointments')).j[0].id,u='/api/admin/appointments/'+id;
  await call(u+'/status','PATCH',{status:'Confirmed'});await call(u+'/status','PATCH',{status:'Confirmed'});await wait(900);
  await call(u+'/reschedule','POST',{date,time:slots[2]});await wait(900);
  await call(u+'/cancel','POST',{});await call(u+'/cancel','POST',{});await wait(900);
  const h=(await call(u)).j.notifications,count=k=>h.filter(n=>n.kind===k).length;
  for(const k of ['advocate','received','confirmed','rescheduled','cancelled'])assert.equal(count(k),1,k);
  assert.equal(h.filter(n=>n.status==='failed').length,1);
  assert.equal(h.filter(n=>n.status==='accepted').length,sent.length);
  assert.equal(new Set(sent.map(m=>m.key)).size,sent.length);
  assert.ok(count('reminder')>=1);assert.ok(sent.every(m=>m.text.includes('IST')&&!m.html.includes('<i>')))});
