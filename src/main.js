(() => {
  'use strict';
  const C = SolarClock, canvas = document.querySelector('#dial'), ctx = canvas.getContext('2d',{alpha:false});
  const layer = document.querySelector('#labels'), loading = document.querySelector('#loading'), live = document.querySelector('#announcement');
  const words = Array.from({length:12}, () => layer.appendChild(document.createElement('span')));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), crop = matchMedia('(max-aspect-ratio:4/3)');
  const wrap = x => ((x % C.names.length) + C.names.length) % C.names.length;
  let scale = 1, level = 'scenes', settled = 0, wanted = 0, arc = null, raf = 0, last = 0, lastPaint = 0, lifeTime = 0, ready = false;
  const cache = new Map(), pending = new Map(), failed = new Set();
  const key = (i,l=level) => l+'/'+String(i+1).padStart(2,'0')+'.webp';
  const picture = i => cache.get(key(i)) || cache.get(key(i,'scenes'));
  let neighborhood = new Set();
  function refreshCache(){
    const origin=arc?arc.a:settled, end=arc?arc.b:settled;
    neighborhood = new Set([origin-1,origin,origin+1,end-1,end,end+1,wanted].map(wrap));
    for(const k of cache.keys()){
      const i=parseInt(k.split('/')[1],10)-1;
      if(!neighborhood.has(i)||(level==='scenes'&&k.startsWith('scenes-4k/')))cache.delete(k);
    }
    for(const i of [wrap(settled),wrap(end),wrap(wanted),...neighborhood])load(i);
  }
  function load(i,l=level){
    const k=key(i,l);
    if(failed.has(k)){if(l==='scenes-4k')load(i,'scenes');return;}
    if(cache.has(k)||pending.has(k))return;
    const img=new Image(); img.decoding='async'; pending.set(k,img);
    img.onload=()=>{
      pending.delete(k);
      if(neighborhood.has(i) && (l===level || l==='scenes'))cache.set(k,img);
      if(!ready&&i===0){ready=true; loading.hidden=true; announce(0); showHint();}
      schedule();
    };
    img.onerror=()=>{
      pending.delete(k);failed.add(k);
      if(l==='scenes-4k'){load(i,'scenes');return}
      if(i===wrap(settled)||i===wrap(wanted)){loading.textContent='画面未能载入：'+C.names[i]+'（请检查 assets/scenes/ 并刷新）';loading.hidden=false;}
    };
    img.src='assets/'+k;
  }
  function fit(){
    const b=canvas.getBoundingClientRect(), ratio=window.devicePixelRatio||1;
    scale=(crop.matches?Math.max:Math.min)(b.width/C.width,b.height/C.height);
    const units=Math.min(240,Math.max(1,Math.ceil(scale*ratio*C.height/9)));
    if(canvas.width!==units*16){canvas.width=units*16;canvas.height=units*9;}
    level=canvas.width>C.width?'scenes-4k':'scenes';
    refreshCache(); schedule();
  }
  function label(k,name,x,y,light){
    const w=words[k];
    if(w.textContent===name && w._scale===scale && w._light===light)return;
    w._scale=scale;w._light=light;
    if(w.textContent!==name)w.textContent=name;
    w.style.left='calc(50% + '+x*scale+'px)'; w.style.top='calc(50% + '+y*scale+'px)';
    w.style.fontSize=(23+10*light)*scale+'px'; w.style.opacity=.405+.595*light;
    w.classList.toggle('lit',light>.35);
  }
  function announce(pos){
    const i=wrap(pos);
    canvas.setAttribute('aria-label','二十四节气 · '+C.names[i]);live.textContent=C.names[i]+'，第 '+(i+1)+' 节气';
  }
  function showHint(){document.body.classList.add('guide');setTimeout(()=>document.body.classList.remove('guide'),4800);}
  function schedule(){if(!raf && !document.hidden)raf=requestAnimationFrame(tick);}
  function tick(now){
    raf=0;if(!ready || document.hidden){last=0;return;}
    const dt=last?Math.min(60,now-last):0;last=now;
    if(!reduced.matches)lifeTime+=dt/1000;
    if(!arc && wanted!==settled){
      const b=settled+Math.sign(wanted-settled);
      if(picture(wrap(b))){
        arc={a:settled,b,p:0,direction:Math.sign(b-settled)};
        loading.hidden=true;refreshCache();
      }
    }
    if(arc){
      const forward=Math.sign(wanted-arc.a)===arc.direction;
      const backlog=Math.abs(wanted-(forward?arc.b:arc.a));
      const fast=wrap(arc.b)>=17, duration=reduced.matches?1:(fast?273:390);
      const boost=1+Math.min(10,backlog)*1.55;
      arc.p=reduced.matches?(forward?1:0):Math.max(0,Math.min(1,arc.p+(forward?1:-1)*dt*boost/duration));
      if((forward&&arc.p>=1)||(!forward&&arc.p<=0)){
        settled=forward?arc.b:arc.a;arc=null;announce(settled);refreshCache();
      }
    }
    const a=arc?wrap(arc.a):wrap(settled), b=arc?wrap(arc.b):a, picA=picture(a),picB=picture(b);
    if(picA&&picB){if(arc||now-lastPaint>=1000/24||reduced.matches||wanted!==settled){
      C.draw(ctx,picA,picB,a,b,arc?.direction||0,arc?.p??1,lifeTime,label);lastPaint=now;
    }}
    if(arc || wanted!==settled || !reduced.matches)schedule(); else last=0;
  }
  // A short, filtered wooden click. Only a real navigation gesture unlocks the output;
  // no oscillators, persistent sound or decoded music tracks.
  let ac, clickBuffer, voice, intent=0;
  function click(){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    try{
      if(!ac){
        ac=new AC({latencyHint:'interactive'});
        const n=Math.ceil(ac.sampleRate*.057); clickBuffer=ac.createBuffer(1,n,ac.sampleRate);
        const ch=clickBuffer.getChannelData(0); let r=6124,v=0;
        for(let j=0;j<n;j++){
          r=(Math.imul(1664525,r)+1013904223)>>>0; const t=j/ac.sampleRate;
          v=.55*v+.45*(2*r/4294967296-1);
          ch[j]=v*Math.min(1,t/.0025)*Math.exp(-t/.008)*.24*(1-j/n);
        }
      }
      const id=++intent;
      const ring=()=>{
        if(id!==intent||ac.state!=='running'||document.hidden)return;
        if(voice){try{voice.stop();}catch{}}
        const node=ac.createBufferSource();voice=node;node.buffer=clickBuffer;node.connect(ac.destination);
        node.onended=()=>{node.disconnect();if(voice===node)voice=null;};node.start();
      };
      if(ac.state==='running')ring();else ac.resume().then(ring).catch(()=>{});
    }catch{/* Sound is optional; blocked or unavailable audio never stops navigation. */}
  }
  function move(d,e){
    if(!ready)return;
    wanted+=d; document.body.classList.remove('guide'); if(e.isTrusted)click();
    refreshCache(); schedule();
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing || (e.key!=='ArrowLeft'&&e.key!=='ArrowRight'))return;
    e.preventDefault(); move(e.key==='ArrowLeft'?-1:1,e);
  });
  let touch;
  const stage=document.querySelector('#theatre');
  stage.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&e.isPrimary)touch={id:e.pointerId,x:e.clientX,y:e.clientY};});
  stage.addEventListener('pointercancel',()=>{touch=null;});
  stage.addEventListener('pointerup',e=>{
    if(!touch||touch.id!==e.pointerId)return;
    const dx=e.clientX-touch.x,dy=e.clientY-touch.y;touch=null;
    if(Math.abs(dx)>=44&&Math.abs(dx)>1.4*Math.abs(dy))move(dx<0?1:-1,e);
  });
  document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){cancelAnimationFrame(raf);raf=0;intent++;}else schedule();});
  window.addEventListener('resize',fit); reduced.addEventListener('change',()=>{last=0;lastPaint=-Infinity;schedule();});
  if(ctx)fit(); else loading.textContent='当前浏览器未提供 Canvas 2D，请换用现代浏览器。';
})();
