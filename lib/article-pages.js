const A=require('./articles');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const meta=a=>`<p class="ref">${esc(a.category)} | <time datetime="${esc(a.published_on)}">${new Date(a.published_on+'T00:00:00Z').toLocaleDateString('en-IN',{dateStyle:'long',timeZone:'UTC'})}</time> | ${a.reading_minutes} min read<br>By ${esc(a.author)}</p>`;
const img=a=>a.has_cover?`<img class="cover" src="/article-cover/${a.id}" alt="" loading="lazy" width="1200" height="675">`:'';
const books='<svg viewBox="0 0 320 260" aria-hidden="true"><g stroke="#C5A15B" stroke-width="2"><rect x="40" y="200" width="240" height="34" fill="#34251D"/><rect x="56" y="164" width="214" height="36" fill="#681F28"/><rect x="48" y="132" width="220" height="32" fill="#111110"/><rect x="72" y="100" width="180" height="32" fill="#34251D"/><path fill="none" d="M66 200v34M84 164v36M76 132v32M100 100v32M254 200v34M160 100V34M118 46h84M118 46l-20 34h40zM202 46l-20 34h40z"/><circle cx="160" cy="30" r="6" fill="#C5A15B"/></g></svg>';
function section(){
  const l=A.published();
  const head='<div class="masthead"><h2>Legal Insights &amp; Articles</h2><p>Thoughtful perspectives on legal developments, rights, responsibilities, and the Indian legal system.</p></div>';
  if(!l.length)return head+`<div class="soon">${books}<div><p class="badge">Coming Soon</p><h3>Knowledge. Clarity. Legal Awareness.</h3><p>We’re preparing informative legal articles and insights. Our collection will be available here soon.</p><a class="btn btn--seal" href="/#book">Book a Consultation</a></div></div>`;
  return head+`<div class="cats" role="group" aria-label="Filter by category">${['All',...A.CATS.filter(c=>l.some(a=>a.category===c))].map((c,i)=>`<button type="button" aria-pressed="${!i}" data-cat="${i?esc(c):''}">${esc(c)}</button>`).join('')}</div><div class="articles">${l.map(a=>`<article data-cat="${esc(a.category)}">${img(a)}${meta(a)}<h3>${esc(a.title)}</h3><p>${esc(a.summary)}</p><a href="/articles/${a.id}">Read more<span class="sr"> about ${esc(a.title)}</span></a></article>`).join('')}</div>`;
}
function page(id){
  const a=A.get(id);if(!a||a.status!=='Published')return null;
  const body=a.body.split(/\r?\n\s*\r?\n/).map(p=>p.startsWith('## ')?`<h2>${esc(p.slice(3))}</h2>`:`<p>${esc(p).replace(/\r?\n/g,'<br>')}</p>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(a.title).replace(/\$/g,'&#36;')} | NYAYOORA</title><link rel="stylesheet" href="/css/system.css"><link rel="stylesheet" href="/css/site.css"><link rel="stylesheet" href="/css/shell.css"><link rel="stylesheet" href="/css/insights.css"></head><body><!--header--><main id="main"><section class="read"><p><a href="/#insights">← All articles</a></p>${meta(a)}<h1>${esc(a.title)}</h1><p class="lead">${esc(a.summary)}</p>${img(a)}${body}<p class="ref">General information, not legal advice.</p></section></main><!--footer--></body></html>`;
}
module.exports={section,page};
