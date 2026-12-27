(()=>{
const f=$('#art'),box=$('#art-list');let all=[],cover='';
const reset=()=>{f.reset();f.dataset.id='';cover='';$('#art-title').textContent='New article';$('#art-del').hidden=true;$('#art-cover').textContent=''};
function edit(a){reset();f.dataset.id=a.id;for(const k of ['title','summary','category','author','published_on','reading_minutes','body','status'])f.elements[k].value=a[k];
  $('#art-title').textContent='Edit article';$('#art-del').hidden=false;$('#art-cover').textContent=a.has_cover?'A cover image is saved.':'';f.scrollIntoView()}
async function load(){const l=await api('/api/admin/articles');if(!l)return;all=l;
  box.innerHTML=l.length?l.map(a=>`<li><span class="tag ${a.status==='Published'?'Confirmed':'Pending'}">${esc(a.status)}</span> ${esc(a.title)} <button type="button" class="btn--ghost" data-edit="${a.id}">Edit</button></li>`).join(''):'<li>No articles yet.</li>'}
box.addEventListener('click',e=>{const a=all.find(x=>x.id==e.target.dataset.edit);if(a)edit(a)});
f.elements.file.addEventListener('change',async e=>{const file=e.target.files[0];cover='';if(!file)return;
  try{const b=await createImageBitmap(file),c=document.createElement('canvas'),w=Math.min(1200,b.width),h=Math.round(w*9/16);c.width=w;c.height=h;
    const s=Math.max(w/b.width,h/b.height);c.getContext('2d').drawImage(b,(w-b.width*s)/2,(h-b.height*s)/2,b.width*s,b.height*s);
    cover=c.toDataURL('image/webp',.82);$('#art-cover').textContent='Cover ready. It is cropped to 16:9.'}
  catch{say('That file is not an image this browser can read.')}});
f.addEventListener('submit',async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f));delete v.file;v.cover=cover;v.remove_cover=f.elements.remove_cover.checked;
  const id=f.dataset.id,a=await api('/api/admin/articles'+(id?'/'+id:''),id?'PUT':'POST',v);if(a){edit(a);await load();say(a.status==='Published'?'Published. It is now public.':'Saved as draft. It is not public.')}});
$('#art-new').addEventListener('click',reset);
$('#art-del').addEventListener('click',async()=>{if(!confirm('Delete this article permanently?'))return;if(await api('/api/admin/articles/'+f.dataset.id,'DELETE')){reset();await load();say('Article deleted.')}});
document.querySelector('[data-view=articles]').addEventListener('click',()=>{reset();load()});
})();
