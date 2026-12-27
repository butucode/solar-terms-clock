const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const C=require('../playback/src/clock.js');
const {root,id}=require('./config.cjs');
test('24 张原始 PNG 及两套无损 WebP 的尺寸与文件头完整',()=>{
  const unique=new Set();
  for(const [i,term] of C.names.entries()){
    const source=fs.readFileSync(path.join(root,'assets/source',id(i)+'.png'));
    assert.equal(source.toString('ascii',1,4),'PNG',term);
    const w=source.readUInt32BE(16),h=source.readUInt32BE(20);
    assert.ok(w>=1600 && Math.abs(w/h-16/9)<.01,term);
    for(const [dir,factor] of [['scenes',1],['scenes-4k',2]]){
      const plate=fs.readFileSync(path.join(root,'assets',dir,id(i)+'.webp'));
      assert.equal(plate.toString('ascii',0,4),'RIFF',term);
      assert.equal(plate.readUInt32LE(4)+8,plate.length,term);
      assert.equal(plate.toString('ascii',8,16),'WEBPVP8L',term);
      assert.equal(plate.readUInt8(20),47,term);
      const size=plate.readUInt32LE(21);
      assert.equal((size&16383)+1,C.width*factor,term);
      assert.equal(((size>>>14)&16383)+1,C.height*factor,term);
      unique.add(plate.subarray(32,128).toString('hex'));
    }
  }
  assert.equal(unique.size,C.names.length*2);
});
test('平坦暗背景经放大、细节增强和缩小后保持原色',()=>{
  const {sample,finish,half}=require('./detail.cjs');
  const w=32,h=16,src=new Uint8ClampedArray(w*h*4),f=new Float32Array(w*h*3);
  const rgb=new Float64Array(3);
  for(let n=0;n<src.length;n+=4)src.set([14,22,31,255],n);
  for(let i=0;i<w*h;i++){
    sample(src,w,h,(i%w)*.5-.25,Math.floor(i/w)*.5-.25,rgb);
    f.set(rgb,i*3);
  }
  const full=finish(f,w,h,12);
  assert.deepEqual(full,src);
  assert.deepEqual(half(full,w,h),src.slice(0,w*h));
});
test('24 个镜头均有独立的景物底图，定格时针位正确',()=>{
  assert.equal(C.count,647);
  assert.equal(new Set(C.names).size,24);
  for(let i=0;i<24;i++){
    const name=path.join(root,'assets/scenes',id(i)+'.webp');
    assert.equal(fs.readFileSync(name).toString('ascii',8,12),'WEBP');
    const s=C.state(C.hold[i]);
    assert.equal(s.term,i);
    assert.equal(s.hand,i);assert.equal(s.cross,1);assert.equal(s.fade,1);
  }
});
test('中途可倒播和逐帧定位，顺播角度单调且不跳回',()=>{
  let prior=0;
  for(let f=0;f<C.count;f+=.125){
    const s=C.state(f);
    assert.ok(s.hand>=prior && s.hand-prior<.15);
    for(const a of [s.fade,s.cross,s.ink,s.light])assert.ok(a>=0&&a<=1);
    prior=s.hand;
  }
  assert.equal(prior,23);
  assert.equal(C.state(365).term,12);
  assert.equal(C.state(365).cross,0);
  assert.ok(C.state(366).hand>11&&C.state(366).hand<12);
  assert.equal(C.state(C.hold[12]).hand,12);
});
test('入场、加速段和尾声',()=>{
  assert.equal(C.state(0).fade,0);
  assert.equal(C.state(646).fade,0);
  assert.equal(C.state(633).ink,0);
  assert.ok(C.state(633).fade>.5);
  for(let i=1;i<24;i++){
    assert.ok(C.state(C.cuts[i]-1).hand>i-1);
    assert.ok(C.state(C.cuts[i]).cross>0);
    assert.equal(C.state(C.cuts[i]+1).cross,1);
    assert.ok(Math.abs(C.cuts[i]-C.cuts[i-1]-(i>=17?15:30))<=2);
  }
});

test('光针穿过切换时刻而非瞬移；原有画面切点和定格保持不变',()=>{
  for(let i=1;i<24;i++){
    const cut=C.cuts[i], p=C.state(cut).hand;
    assert.ok(p>i-1&&p<i,C.names[i]);
    assert.ok(C.state(cut-.5).hand<p&&C.state(cut+.5).hand>p,C.names[i]);
    assert.equal(C.state(C.hold[i]).hand,i);
    assert.equal(C.state(cut+1).cross,1);
  }
});
