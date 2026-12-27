const test=require('node:test'),assert=require('node:assert'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),{DatabaseSync}=require('node:sqlite');
const DB=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'rg-')),'t.db'),PW='test-password-123',auth={};
// an old-format database, to exercise the migration
const old=new DatabaseSync(DB);old.exec("CREATE TABLE appt(id INTEGER PRIMARY KEY,ref TEXT UNIQUE,name TEXT,phone TEXT,email TEXT,type TEXT,area TEXT,note TEXT,date TEXT,time TEXT,minutes INT,status TEXT DEFAULT 'Pending',created TEXT DEFAULT CURRENT_TIMESTAMP,updated TEXT);INSERT INTO appt(ref,name,phone,email,type,area,date,time,minutes) VALUES('RG-OLD','Old','9000000000','old@x.co','Online','Consumer','2020-01-01','10:00',30)");old.close();
let servers=[];
const start=port=>new Promise(ok=>{const s=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:port,DB_PATH:DB,ADMIN_PASSWORD:PW,TRUST_PROXY:'1'}});servers.push(s);const wait=()=>fetch(`http://localhost:${port}/api/config`).then(ok,()=>setTimeout(wait,100));wait()});
let n=0;
const call=async(url,method='GET',body,headers={},port=3101)=>{const r=await fetch(`http://localhost:${port}${url}`,{method,headers:{'Content-Type':'application/json','X-Forwarded-For':'10.0.0.'+(++n%250),...headers},body:body&&(typeof body==='string'?body:JSON.stringify(body))});return{s:r.status,j:await r.json(),c:r.headers.get('set-cookie')}};
let date,times;
const person=(i,time)=>({name:'Test '+i,phone:'98765432'+String(10+i),email:`t${i}@example.com`,mode:'Online',visit:'Initial consultation',contact:'Email',area:'Consumer',date,time,req:'r'+i});
test.before(async()=>{await start(3101);await start(3102);auth.Cookie=(await call('/api/admin/login','POST',{password:PW})).c.split(';')[0];for(let i=2;!date;i++){const d=new Date(Date.now()+i*864e5).toISOString().slice(0,10),r=await call('/api/slots?date='+d);if(r.j.length>5){date=d;times=r.j}}});
test.after(()=>servers.forEach(s=>s.kill()));
test('old rows are migrated',async()=>{const r=await call('/api/admin/appointments','GET',null,auth);assert.equal(r.j[0].appointment_reference,'RG-OLD')});
test('20 simultaneous requests for one slot on two processes: exactly one wins',async()=>{
  const r=await Promise.all(Array.from({length:20},(_,i)=>call('/api/book','POST',person(i,times[0]),{},3101+i%2)));
  assert.equal(r.filter(x=>x.s===201).length,1);assert.equal(r.filter(x=>x.s===409).length,19)});
test('validation, retries and duplicates',async()=>{
  assert.equal((await call('/api/book','POST',{...person(30,times[1]),phone:'12'})).s,400);
  assert.equal((await call('/api/book','POST','{bad')).s,400);
  assert.equal((await call('/api/book','POST',person(30,'03:00'))).s,409);
  const a=await call('/api/book','POST',person(31,times[1])),b=await call('/api/book','POST',person(31,times[1]));assert.equal(a.j.ref,b.j.ref);
  assert.equal((await call('/api/book','POST',{...person(31,times[2]),req:'other'})).s,409);
  assert.equal((await call('/api/lookup','POST',{ref:a.j.ref,phone:person(31).phone})).j.status,'Pending');
  assert.equal((await call('/api/lookup','POST',{ref:a.j.ref,phone:'9999999999'})).s,404)});
test('admin needs a password; status, reschedule and cancel follow the rules',async()=>{
  assert.equal((await call('/api/admin/appointments')).s,401);
  const all=(await call('/api/admin/appointments','GET',null,auth)).j,[x,y]=all.filter(a=>a.appointment_date===date),u=`/api/admin/appointments/${x.id}`;
  assert.equal((await call(u,'GET',null,auth)).j.client_name,x.client_name);
  assert.equal((await call(u+'/status','PATCH',{status:'Completed'},auth)).s,409);
  assert.equal((await call(u+'/status','PATCH',{status:'Confirmed'},auth)).j.booking_status,'Confirmed');
  assert.equal((await call(u+'/reschedule','POST',{date,time:y.appointment_time},auth)).s,409);
  assert.equal((await call(u+'/reschedule','POST',{date,time:times[4]},auth)).j.booking_status,'Rescheduled');
  assert.equal((await call(u+'/cancel','POST',{},auth)).j.booking_status,'Cancelled');
  assert.equal((await call(u+'/status','PATCH',{status:'Confirmed'},auth)).s,409)});
test('database itself rejects a partial overlap',()=>{const db=new DatabaseSync(DB);const t=times[1].slice(0,3)+'15';
  assert.throws(()=>db.prepare("INSERT INTO appointments(appointment_reference,client_name,client_email,client_phone,consultation_type,practice_area,appointment_date,appointment_time,appointment_duration) VALUES('Z','z','z','z','z','z',?,?,30)").run(date,t),/overlap/);db.close()});
test('rate limit and private files',async()=>{const h={'X-Forwarded-For':'10.9.9.9'};let last;for(let i=0;i<11;i++)last=await call('/api/book','POST',{},h);assert.equal(last.s,429);
  for(const p of ['/data.db','/server.js','/config.json','/lib/db.js'])assert.equal((await call(p)).s,404)});

test('availability, stats and logout',async()=>{
  const v=(await call('/api/admin/availability','GET',null,auth)).j,put=x=>call('/api/admin/availability','PUT',x,auth);
  assert.equal((await put({...v,start:'20:00',end:'10:00'})).s,400);
  assert.equal((await put({...v,blocked:[date]})).s,200);assert.deepEqual((await call('/api/slots?date='+date)).j,[]);
  assert.equal((await put({...v,days:[],special:[{date,start:'21:00',end:'22:00'}]})).s,200);assert.deepEqual((await call('/api/slots?date='+date)).j,['21:00','21:30']);
  assert.equal((await call('/api/admin/stats','GET',null,auth)).j.total,(await call('/api/admin/appointments','GET',null,auth)).j.length);
  await call('/api/admin/logout','POST',{},auth);assert.equal((await call('/api/admin/stats','GET',null,auth)).s,401)});
