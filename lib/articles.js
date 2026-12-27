const {db}=require('./db'),{Fail}=require('./appointments');
const CATS=['Legal Updates','Important Judgments','Case Analysis','Legal Awareness','Practical Legal Guidance'];
const COLS='id,title,summary,category,author,published_on,reading_minutes,body,status,cover IS NOT NULL has_cover';
const str=(v,max)=>typeof v==='string'&&v.length<=max?v.trim():null;
function image(data){ // accept only real JPEG, PNG or WebP bytes
  const b=Buffer.from(String(data).replace(/^data:[^,]*,/,''),'base64');
  const type=b.subarray(0,3).toString('hex')==='ffd8ff'?'image/jpeg':b.subarray(0,4).toString('hex')==='89504e47'?'image/png':b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP'?'image/webp':null;
  if(!type||b.length>2e6)throw new Fail(400,'The cover must be a JPEG, PNG or WebP image under 2 MB.');return[b,type];
}
function save(input,id){
  const a={title:str(input.title,150),summary:str(input.summary,300),category:input.category,author:str(input.author,80),published_on:str(input.published_on,10),body:str(input.body,60000),status:input.status};
  const day=a.published_on&&/^\d{4}-\d\d-\d\d$/.test(a.published_on)&&!isNaN(new Date(a.published_on))&&new Date(a.published_on).toISOString().startsWith(a.published_on);
  if(!a.title||!CATS.includes(a.category)||!['Draft','Published'].includes(a.status)||a.summary===null||a.author===null||a.body===null||(a.published_on&&!day))throw new Fail(400,'Check the title, category, status, date and text lengths.');
  if(a.status==='Published'&&!(a.summary&&a.author&&day&&a.body))throw new Fail(400,'To publish, add the description, author, publication date and content.');
  const mins=Number(input.reading_minutes)||Math.max(1,Math.ceil(a.body.split(/\s+/).length/200));
  if(!Number.isInteger(mins)||mins<1||mins>240)throw new Fail(400,'Reading time must be 1 to 240 minutes.');
  const cover=input.cover?image(input.cover):null;
  if(id&&!get(id))throw new Fail(404,'Article not found');
  const vals=[a.title,a.summary,a.category,a.author,a.published_on||'',mins,a.body,a.status];
  if(id)db.prepare('UPDATE articles SET title=?,summary=?,category=?,author=?,published_on=?,reading_minutes=?,body=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(...vals,id);
  else id=Number(db.prepare('INSERT INTO articles(title,summary,category,author,published_on,reading_minutes,body,status) VALUES(?,?,?,?,?,?,?,?)').run(...vals).lastInsertRowid);
  if(cover||input.remove_cover)db.prepare('UPDATE articles SET cover=?,cover_type=? WHERE id=?').run(cover?.[0]??null,cover?.[1]??null,id);
  return get(id);
}
const get=id=>db.prepare(`SELECT ${COLS} FROM articles WHERE id=?`).get(id);
const list=()=>db.prepare(`SELECT ${COLS} FROM articles ORDER BY id DESC`).all();
const published=()=>db.prepare(`SELECT ${COLS} FROM articles WHERE status='Published' ORDER BY published_on DESC,id DESC`).all();
const cover=id=>db.prepare("SELECT cover,cover_type FROM articles WHERE id=? AND status='Published' AND cover IS NOT NULL").get(id);
const remove=id=>{if(!db.prepare('DELETE FROM articles WHERE id=?').run(id).changes)throw new Fail(404,'Article not found');return{ok:true}};
module.exports={CATS,save,get,list,published,cover,remove};
