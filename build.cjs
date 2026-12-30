const fs=require('node:fs');const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'src',f),'utf8');
let s=read('template.html');
for(const [marker,file] of [['/*STYLE*/','style.css'],['/*CORE*/','core.js'],['/*APP*/','app.js']]){
 if(!s.includes(marker))throw new Error('Missing build marker: '+marker);
 s=s.replace(marker,()=>read(file));
}
fs.mkdirSync(path.join(__dirname,'dist'),{recursive:true});
fs.writeFileSync(path.join(__dirname,'dist','Local-Frame-QA.html'),s);
