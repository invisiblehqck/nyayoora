const test=require('node:test'),assert=require('node:assert'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const DB=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'p-')),'p.db'),U='http://localhost:3500';
const start=async()=>{const s=spawn(process.execPath,['server.js'],{env:{PATH:process.env.PATH,PORT:3500,DB_PATH:DB,ADMIN_PASSWORD:'test-password-123'}});for(;;){try{await fetch(U+'/api/config');return s}catch{await new Promise(r=>setTimeout(r,100))}}};
const stop=s=>new Promise(r=>{s.on('exit',r);s.kill()});
test('bookings survive a restart; headers, compression, private files and admin routes',async()=>{
  let s=await start(),date,time;
  try{
    for(let i=2;!date;i++){const d=new Date(Date.now()+i*864e5).toISOString().slice(0,10),t=await(await fetch(U+'/api/slots?date='+d)).json();if(t.length){date=d;time=t[0]}}
    const r=await fetch(U+'/api/book',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Persist',phone:'9999999999',email:'p@example.com',mode:'Online',visit:'Initial consultation',contact:'Email',area:'Consumer',date,time})});assert.equal(r.status,201);
    await stop(s);s=await start();
    assert.ok(!(await(await fetch(U+'/api/slots?date='+date)).json()).includes(time));
    const home=await fetch(U+'/');assert.equal(home.headers.get('content-encoding'),'gzip');assert.match(home.headers.get('content-security-policy'),/frame-ancestors 'none'/);
    assert.ok((await fetch(U+'/js/gsap.min.js')).headers.get('etag'));
    assert.equal((await fetch(U+'/',{method:'HEAD'})).status,200);
    for(const p of ['/styleguide','/rashmi.jpg','/.env','/data.db','/server.js','/config.json'])assert.equal((await fetch(U+p)).status,404,p);
    for(const[m,p]of[['GET','stats'],['GET','appointments'],['PATCH','appointments/1/status'],['POST','appointments/1/cancel'],['POST','appointments/1/reschedule'],['PUT','availability']])
      assert.equal((await fetch(U+'/api/admin/'+p,{method:m,headers:{'Content-Type':'application/json'},body:m==='GET'?undefined:'{}'})).status,401,p);
  }finally{await stop(s)}
});
