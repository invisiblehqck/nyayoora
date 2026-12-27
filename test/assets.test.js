const test=require('node:test'),assert=require('node:assert'),fs=require('fs');
test('every gallery photo shown on the site exists',()=>{
  const g=JSON.parse(fs.readFileSync('content/gallery.json')),items=Array.isArray(g)?g:Object.values(g).find(Array.isArray);
  for(const p of items.filter(x=>x.show))for(const f of[`public/ph-${p.id}.webp`,`public/ph-${p.id}-s.webp`])assert.ok(fs.existsSync(f),f+' is missing');
});
test('pages contain no inline scripts, which the security policy blocks',()=>{
  const files=['lib/pages.js','lib/article-pages.js',...fs.readdirSync('public').filter(f=>f.endsWith('.html')).map(f=>'public/'+f),...fs.readdirSync('partials').map(f=>'partials/'+f)];
  for(const f of files)assert.doesNotMatch(fs.readFileSync(f,'utf8'),/<script>[^<]/,f);
});
test('the article filter is limited to the articles section',()=>{
  assert.match(fs.readFileSync('public/js/insights.js','utf8'),/querySelectorAll\('#insights \.cats button'\)/);
});
