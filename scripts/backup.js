// Consistent copy of the database, safe to run while the server is up.
const fs=require('fs'),path=require('path'),{DatabaseSync}=require('node:sqlite');
const src=process.env.DB_PATH||'data.db',dir=process.env.BACKUP_DIR||'backups';
if(!fs.existsSync(src)){console.error('No database at '+src);process.exit(1)}
fs.mkdirSync(dir,{recursive:true,mode:0o700});
const out=path.join(dir,'data-'+new Date().toISOString().replace(/[:.]/g,'-')+'.db');
new DatabaseSync(src).prepare('VACUUM INTO ?').run(out);fs.chmodSync(out,0o600);
const check=new DatabaseSync(out).prepare('PRAGMA integrity_check').get();
console.log(out,Object.values(check)[0]);
