const test=require('node:test');
const assert=require('node:assert/strict');
const qa=require('../src/core.js');
const files=(...names)=>names.map(name=>({name}));
const raster=(w,h,rect,delta=0)=>{const a=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=(x>=rect[0]&&x<rect[2]&&y>=rect[1]&&y<rect[3]?200:30)+delta;const i=(y*w+x)*4;a.set([v,v,v,255],i);}return a;};
test('name pairing ignores case and supported extensions',()=>{
 const r=qa.pairFiles(files('Frame01.PNG','two.webp'),files('frame01.jpg','three.png'));
 assert.deepEqual(r.pairs.map(x=>[x.key,x.pairing]),[['frame01','matched'],['three','missing_reference'],['two','missing_candidate']]);
});
test('ambiguous duplicates are not silently assigned',()=>assert.equal(qa.pairFiles(files('a.jpg','A.webp'),files('a.png')).pairs[0].pairing,'ambiguous'));
test('unsupported formats are explicitly reported',()=>assert.deepEqual(qa.pairFiles(files('photo.svg'),[]).unsupported,[{side:'reference',name:'photo.svg'}]));
test('normalization preserves aspect ratio and is bounded',()=>assert.deepEqual(qa.geometry(1920,1080,3840,2160),{width:480,height:270,ratioError:0,compatible:true}));
test('distorted aspect ratio flagged',()=>assert.equal(qa.geometry(800,600,1280,720).compatible,false));
test('invalid dimensions rejected',()=>assert.throws(()=>qa.geometry(0,600,800,600)));
test('same raster has perfect bidirectional edge agreement',()=>{
 const a=raster(64,48,[12,12,40,33]); const r=qa.compare(a,a,64,48);
 assert.equal(r.recall,1);assert.equal(r.precision,1);assert.equal(r.meanLumaDifference,0);assert.equal(qa.classify(r),'OK');
});
test('uniform brightness change preserves edges',()=>{
 const r=qa.compare(raster(64,48,[12,12,40,33]),raster(64,48,[12,12,40,33],12),64,48);
 assert.equal(r.recall,1);assert.equal(r.precision,1);assert.ok(Math.abs(r.meanLumaDifference-12)<1e-4);
});
test('one-pixel translation accepted within tolerance',()=>{
 const r=qa.compare(raster(64,48,[12,12,40,33]),raster(64,48,[13,12,41,33]),64,48,2);
 assert.equal(r.recall,1);assert.equal(r.precision,1);
});
test('large translation flags review',()=>{
 const r=qa.compare(raster(64,48,[12,12,40,33]),raster(64,48,[24,12,52,33]),64,48,2);
 assert.ok(r.recall<0.85);assert.equal(qa.classify(r),'REVIEW');
});
test('edge-free images are inconclusive, not OK',()=>{
 const a=raster(32,32,[0,0,0,0]);const r=qa.compare(a,a,32,32);
 assert.equal(r.recall,null);assert.equal(qa.classify(r),'REVIEW');
});
test('missing new edges cannot pass',()=>{
 const r=qa.compare(raster(32,32,[5,6,25,26]),raster(32,32,[0,0,0,0]),32,32);
 assert.equal(r.recall,0);assert.equal(r.precision,null);assert.equal(qa.classify(r),'REVIEW');
});
test('distance map agrees with known Manhattan distances',()=>{
 assert.deepEqual([...qa.distances(new Uint8Array([0,0,0,0,1,0,0,0,0]),3,3)],[2,1,2,1,0,1,2,1,2]);
});
test('CSV escapes formula-like names, quotes and newlines',()=>{
 assert.equal(qa.csv([{name:'=1+1',detail:'a"b\nc',n:-2}],['name','detail','n']),'"name","detail","n"\r\n"\'=1+1","a""b\nc","-2"\r\n');
});
test('transparent RGB noise does not affect composited luminance',()=>{
 const a=new Uint8Array([255,0,0,0]),b=new Uint8Array([0,0,255,0]);assert.deepEqual(qa.luminance(a,1,1),qa.luminance(b,1,1));
});
