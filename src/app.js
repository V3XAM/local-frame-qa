(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const a=$('reference'),b=$('candidate'), table=$('results'), progress=$('progress');
  const deck=$('preview'), filesByKey=new Map();
  let results=[], urls=[], running=false, stop=false, dataset='user', reportTolerance=2, partial=false;
  const limit=24*1024*1024, pixels=32000000;
  const cols=['key','status','reference','candidate','reference_size','candidate_size','reference_dimensions','candidate_dimensions','aspect_error_pct','edge_recall_pct','edge_precision_pct','mean_luma_difference','normalized_width','normalized_height','sha256','note'];
  function clearPreview(){for(const url of urls)URL.revokeObjectURL(url);urls=[];deck.replaceChildren();}
  function reset(){
    results=[];filesByKey.clear();clearPreview();table.replaceChildren();$('json').disabled=true;$('csv').disabled=true;
  }
  function text(el,value){el.textContent=String(value??'—');return el;}
  function row(r){
    const tr=document.createElement('tr');
    for(const k of ['key','status','reference_dimensions','candidate_dimensions','edge_recall_pct','edge_precision_pct','note']){
      const td=text(document.createElement('td'),r[k]);if(k==='status')td.className=r.status.toLowerCase();tr.append(td);
    }
    const td=document.createElement('td'),p=filesByKey.get(r.key);
    if(p){const btn=text(document.createElement('button'),'Inspect');btn.type='button';btn.addEventListener('click',()=>preview(p));td.append(btn);}
    tr.append(td);table.append(tr);
  }
  function render(){table.replaceChildren();for(const result of results)row(result);}
  function preview(p){
    clearPreview();
    for(const [caption,file] of [['Reference',p.reference[0]],['Candidate',p.candidate[0]]]){
      const fig=document.createElement('figure');fig.append(text(document.createElement('figcaption'),caption));
      if(file){const img=document.createElement('img');img.alt=caption+' '+file.name;const url=URL.createObjectURL(file);urls.push(url);img.src=url;fig.append(img);}
      deck.append(fig);
    }
    deck.scrollIntoView({block:'nearest'});
  }
  async function checkHeader(file){
    if(file.size===0||file.size>limit)throw new Error('Empty image or file larger than 24 MiB');
    const x=new Uint8Array(await file.slice(0,12).arrayBuffer());
    if(x[0]===137&&x[1]===80&&x[2]===78&&x[3]===71&&x[4]===13&&x[5]===10&&x[6]===26&&x[7]===10)return;
    if(x[0]===255&&x[1]===216&&x[2]===255)return;
    if(String.fromCharCode(...x.slice(0,4))==='RIFF'&&String.fromCharCode(...x.slice(8,12))==='WEBP')return;
    if(x[0]===66&&x[1]===77)return;
    throw new Error('Unsupported or damaged image header');
  }
  async function openImage(file){
    await checkHeader(file);
    const img=await createImageBitmap(file);
    if(img.width*img.height>pixels){img.close();throw new Error('Image exceeds 32 megapixels');}
    return img;
  }
  function rgba(img,w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=true;
    ctx.drawImage(img,0,0,w,h);const out=ctx.getImageData(0,0,w,h).data;c.width=c.height=0;return out;
  }
  async function digest(file){
    if(!globalThis.crypto?.subtle)return null;
    const d=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());return [...new Uint8Array(d)].map(n=>n.toString(16).padStart(2,'0')).join('');
  }
  function metric(n){return n===null?null:Math.round(n*1000)/10;}
  async function analyze(p,tolerance){
    const r={key:p.key,status:'REVIEW',note:'',reference:p.reference.map(f=>f.name).join('; '),candidate:p.candidate.map(f=>f.name).join('; ')};
    if(p.pairing!=='matched'){r.status='FAIL';r.note=p.pairing;return r;}
    const orig=p.reference[0],newf=p.candidate[0];r.reference_size=orig.size;r.candidate_size=newf.size;
    let x,y;
    try{
      x=await openImage(orig);y=await openImage(newf);
      filesByKey.set(p.key,p);
      r.reference_dimensions=x.width+' × '+x.height;r.candidate_dimensions=y.width+' × '+y.height;
      r.sha256=await digest(newf);
      const g=FrameQA.geometry(x.width,x.height,y.width,y.height);
      r.aspect_error_pct=Math.round(g.ratioError*100)/100;
      if(!g.compatible){r.status='FAIL';r.note='Aspect ratio differs by more than 1%';return r;}
      const m=FrameQA.compare(rgba(x,g.width,g.height),rgba(y,g.width,g.height),g.width,g.height,tolerance);
      r.status=FrameQA.classify(m);r.normalized_width=g.width;r.normalized_height=g.height;
      r.edge_recall_pct=metric(m.recall);r.edge_precision_pct=metric(m.precision);
      r.mean_luma_difference=Math.round(m.meanLumaDifference*100)/100;
      if(r.status==='REVIEW')r.note=m.recall===null||m.precision===null?'Insufficient edges; inspect manually':'Edge agreement below heuristic thresholds';
      if(!r.sha256)r.note+=(r.note?'; ':'')+'SHA-256 unavailable in this browser context';
    }catch(e){r.status='FAIL';r.note=String(e?.message||e);}
    finally{if(x)x.close();if(y)y.close();}
    return r;
  }
  async function audit(ref,cand,kind='user'){
    if(running)return;if(!ref.length&&!cand.length){text(progress,'Select reference and/or candidate images first.');return;}
    if(ref.length+cand.length>2000){text(progress,'Limit: 2,000 files total per audit.');return;}
    reset();dataset=kind;partial=false;
    running=true;stop=false;$('run').disabled=$('demo').disabled=a.disabled=b.disabled=$('tol').disabled=true;$('cancel').disabled=false;
    const tolerance=Number($('tol').value);reportTolerance=tolerance;
    const {pairs,unsupported}=FrameQA.pairFiles(ref,cand);
    const digestGroups=new Map();
    try{
      for(const u of unsupported){results.push({key:u.name,status:'FAIL',note:'Unsupported extension ('+u.side+')'});}
      let i=0;
      for(const p of pairs){
        if(stop)break;
        text(progress,'Analyzing '+(++i)+' / '+pairs.length+' — '+p.key);
        const r=await analyze(p,tolerance);results.push(r);row(r);
        if(r.sha256){if(!digestGroups.has(r.sha256))digestGroups.set(r.sha256,[]);digestGroups.get(r.sha256).push(r);}
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      for(const group of digestGroups.values())if(group.length>1)for(const r of group){
        if(r.status!=='FAIL')r.status='REVIEW';
        r.note+=(r.note?'; ':'')+'Byte-identical candidate in another pair';
      }
      partial=stop;render();
      const counts=results.reduce((m,r)=>(m[r.status]=(m[r.status]||0)+1,m),{});
      text(progress,(stop?'Stopped; partial report. ':'Audit complete. ')+results.length+' records. '+Object.entries(counts).map(([k,v])=>v+' '+k).join(' · '));
    }catch(e){partial=true;render();text(progress,'Audit stopped: '+String(e.message||e));}
    finally{running=false;$('run').disabled=$('demo').disabled=a.disabled=b.disabled=$('tol').disabled=false;$('cancel').disabled=true;$('json').disabled=$('csv').disabled=!results.length;}
  }
  function makeDemo(name,offset=0){
    return new Promise((resolve,reject)=>{
      const c=document.createElement('canvas');c.width=480;c.height=360;const ctx=c.getContext('2d');
      ctx.fillStyle='#19263b';ctx.fillRect(0,0,480,360);ctx.fillStyle='#d9e8ef';ctx.fillRect(70+offset,55,180,240);
      ctx.strokeStyle='#4b6f93';ctx.lineWidth=7;ctx.strokeRect(300+offset,100,100,125);
      c.toBlob(blob=>blob?resolve(new File([blob],name,{type:'image/png'})):reject(new Error('Could not generate demo')),'image/png');
    });
  }
  function save(content,type,name){
    const url=URL.createObjectURL(new Blob([content],{type})),link=document.createElement('a');
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  $('run').addEventListener('click',()=>audit([...a.files],[...b.files]));
  $('cancel').addEventListener('click',()=>{stop=true;text(progress,'Stopping after the current pair…');});
  $('demo').addEventListener('click',async()=>{
    try{const ref=[await makeDemo('aligned.png'),await makeDemo('shifted.png'),await makeDemo('missing.png')],cand=[await makeDemo('aligned.png'),await makeDemo('shifted.png',32)];await audit(ref,cand,'synthetic-demo');}
    catch(e){text(progress,String(e.message||e));}
  });
  $('json').addEventListener('click',()=>save(JSON.stringify({schema:'local-frame-qa/1',version:'0.1.0',dataset,tolerance:reportTolerance,partial,results},null,2),'application/json','frame-qa.json'));
  $('csv').addEventListener('click',()=>save('\uFEFF'+FrameQA.csv(results,cols),'text/csv;charset=utf-8','frame-qa.csv'));
  window.addEventListener('pagehide',clearPreview);
})();
