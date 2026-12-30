/* Local Frame QA - dependency-free, deterministic analysis.
 * See LICENSE in distribution. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FrameQA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const EXT = /\.(png|jpe?g|webp|bmp)$/i;
  const keyOf = name => EXT.test(name) ? name.replace(EXT, '').normalize('NFC').toLowerCase() : null;
  function pairFiles(reference, candidate) {
    const groups = new Map(), unsupported = [];
    for (const [side, files] of [['reference', reference], ['candidate', candidate]]) {
      for (const file of files) {
        const key = keyOf(file.name);
        if (!key) { unsupported.push({side, name:file.name}); continue; }
        if (!groups.has(key)) groups.set(key, {key, reference:[], candidate:[]});
        groups.get(key)[side].push(file);
      }
    }
    const pairs = [...groups.values()].sort((a,b)=>a.key.localeCompare(b.key)).map(p => ({
      ...p, pairing: p.reference.length > 1 || p.candidate.length > 1 ? 'ambiguous' :
        p.reference.length === 0 ? 'missing_reference' : p.candidate.length === 0 ? 'missing_candidate' : 'matched'
    }));
    return {pairs, unsupported};
  }
  function geometry(w1,h1,w2,h2,max=480) {
    if (![w1,h1,w2,h2,max].every(x=>Number.isSafeInteger(x)&&x>0)) throw new TypeError('Invalid dimensions');
    const ratio=w1/h1, ratioError=Math.abs((w2/h2)/ratio-1)*100;
    const k=Math.min(1,max/Math.max(w1,h1));
    return {width:Math.max(1,Math.round(w1*k)),height:Math.max(1,Math.round(h1*k)),ratioError, compatible:ratioError<=1};
  }
  function luminance(rgba,w,h) {
    if (!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||rgba.length!==w*h*4) throw new RangeError('Invalid RGBA');
    const out=new Float32Array(w*h);
    for(let i=0;i<out.length;i++){
      const p=i*4, alpha=rgba[p+3]/255;
      out[i]=(0.2126*rgba[p]+0.7152*rgba[p+1]+0.0722*rgba[p+2])*alpha+127*(1-alpha);
    }
    return out;
  }
  // Central-difference gradient, deliberately insensitive to uniform brightness changes.
  function edges(gray,w,h,threshold=26) {
    const result=new Uint8Array(w*h);
    for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){
      const i=y*w+x;
      if(Math.hypot(gray[i+1]-gray[i-1],gray[i+w]-gray[i-w])>=threshold) result[i]=1;
    }
    return result;
  }
  // Exact Manhattan distance on a rectangular 4-neighbour grid.
  function distances(mask,w,h) {
    const d=new Uint32Array(mask.length), inf=w+h+1;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=y*w+x;
      d[i]=mask[i]?0:Math.min(inf,x?d[i-1]+1:inf,y?d[i-w]+1:inf);
    }
    for(let y=h-1;y>=0;y--) for(let x=w-1;x>=0;x--){
      const i=y*w+x;
      d[i]=Math.min(d[i],x<w-1?d[i+1]+1:inf,y<h-1?d[i+w]+1:inf);
    }
    return d;
  }
  function overlap(from,to,w,h,tolerance) {
    const d=distances(to,w,h); let count=0, matched=0;
    for(let i=0;i<from.length;i++) if(from[i]) {count++;if(d[i]<=tolerance)matched++;}
    return {count, rate:count?matched/count:null};
  }
  function compare(a,b,w,h,tolerance=2) {
    if (!Number.isInteger(tolerance)||tolerance<0||tolerance>10) throw new RangeError('Invalid tolerance');
    const x=luminance(a,w,h),y=luminance(b,w,h),ea=edges(x,w,h),eb=edges(y,w,h);
    const recall=overlap(ea,eb,w,h,tolerance), precision=overlap(eb,ea,w,h,tolerance);
    let absolute=0;
    for(let i=0;i<x.length;i++) absolute+=Math.abs(x[i]-y[i]);
    return {referenceEdges:recall.count,candidateEdges:precision.count,recall:recall.rate,precision:precision.rate,meanLumaDifference:absolute/x.length,tolerance,width:w,height:h};
  }
  function classify(m) {
    if (m.recall===null||m.precision===null) return 'REVIEW';
    return m.recall>=0.85&&m.precision>=0.70?'OK':'REVIEW';
  }
  function csv(rows, columns) {
    const cell = v => {
      if(v===null||v===undefined)return '';
      let s=String(v);
      // Protect spreadsheet readers against formula injection from filenames.
      if(typeof v==='string' && /^[\s]*[=+\-@\t\r]/.test(s)) s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    };
    return [columns.map(cell).join(','),...rows.map(r=>columns.map(c=>cell(r[c])).join(','))].join('\r\n')+'\r\n';
  }
  return {keyOf,pairFiles,geometry,luminance,edges,distances,compare,classify,csv};
});
