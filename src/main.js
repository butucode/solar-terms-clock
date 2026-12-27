(() => {
  'use strict';
  const C = SolarClock, canvas = document.querySelector('#dial'), ctx = canvas.getContext('2d');
  const arm=document.querySelector('#hand'),plates=document.querySelector('#plates'),ambient=document.querySelector('#ambient'),weather=document.querySelector('#weather'),airContext=weather.getContext('2d');
  const layer = document.querySelector('#labels'), loading = document.querySelector('#loading'), live = document.querySelector('#announcement');
  const words = Array.from({length:12}, () => layer.appendChild(document.createElement('span')));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), crop = matchMedia('(max-aspect-ratio:4/3)');
  const wrap = x => ((x % C.names.length) + C.names.length) % C.names.length;
  let scale = 1, level = 'scenes', hand = 0, wanted = 0, speed = 0, raf = 0, last = 0, lastPaint = 0, lifeTime = 0, ready = false;
  const cache = new Map(), pending = new Map(), failed = new Set();
  const key = (i,l=level) => l+'/'+String(i+1).padStart(2,'0')+'.webp';
  const picture = i => cache.get(key(i)) || cache.get(key(i,'scenes')) || cache.get(key(i,'scenes-4k'));
  let neighborhood = new Set();
  let cacheCenter=NaN, cacheTarget=NaN, cacheLevel='';
  function refreshCache(){
    const center=Math.floor(hand),end=Math.round(wanted);
    if(center===cacheCenter&&end===cacheTarget&&level===cacheLevel)return;
    cacheCenter=center;cacheTarget=end;cacheLevel=level;
    const local=[center-2,center-1,center,center+1,center+2,center+3].map(wrap);
    neighborhood=new Set([...local,wrap(end-1),wrap(end),wrap(end+1)]);
    for(const k of cache.keys()){
      const i=parseInt(k.split('/')[1],10)-1;
      if(!neighborhood.has(i)){const discarded=cache.get(k);cache.delete(k);if(discarded!==plateA&&discarded!==plateB)retire(discarded);}
    }
    // HD neighbours start first. Decode higher resolution only near the dial.
    for(const i of [wrap(center),wrap(center+1),...local,wrap(end),wrap(end-1),wrap(end+1)])load(i,'scenes');
    if(level==='scenes-4k')for(const i of [wrap(center),wrap(center+1),wrap(center-1),wrap(center+2)])load(i,level);
    if(fillAmbient)for(const i of neighborhood)requestAmbient(String(i+1).padStart(2,'0')+'.webp');
  }
  function load(i,l=level){
    const k=key(i,l);
    if(failed.has(k)){if(l==='scenes-4k')load(i,'scenes');return;}
    if(cache.has(k)||pending.has(k))return;
    const img=new Image(); img.decoding='async'; pending.set(k,img);
    img.onload=async()=>{
      try{await img.decode();}catch{/* The loaded image can still be used. */}
      pending.delete(k);
      if(neighborhood.has(i) && (l===level || l==='scenes')){cache.set(k,img);primePlate(img);}
      maybeReady();schedule();
    };
    img.onerror=()=>{
      pending.delete(k);failed.add(k);
      if(l==='scenes-4k'){load(i,'scenes');return}
      if(i===wrap(Math.round(hand))||i===wrap(wanted)){loading.textContent='画面未能载入：'+C.names[i]+'（请检查 assets/scenes/ 并刷新）';loading.hidden=false;}
    };
    img.src='assets/'+k;
  }
  function fit(){
    const b=canvas.getBoundingClientRect(), ratio=window.devicePixelRatio||1;
    scale=(crop.matches?Math.max:Math.min)(b.width/C.width,b.height/C.height);
    const units=Math.min(240,Math.max(1,Math.ceil(scale*ratio*C.height/9)));
    if(canvas.width!==units*16){canvas.width=units*16;canvas.height=units*9;}
    // Weather is a sparse, soft light layer; it does not need full 4K fill.
    const softWidth=Math.min(canvas.width,1280);
    weather.width=softWidth;weather.height=Math.round(softWidth*9/16);lastAir=-Infinity;
    const ix=Math.max(0,(b.width-C.width*scale)/2),iy=Math.max(0,(b.height-C.height*scale)/2);
    plates.style.clipPath='inset('+iy+'px '+ix+'px '+iy+'px '+ix+'px)';
    configureAmbient(b,ix,iy);
    for(const img of plates.children){img.style.width=(C.width*scale)+'px';img.style.height=(C.height*scale)+'px';}
    arm.style.setProperty('--hand-length',349*scale+'px');arm.style.setProperty('--hand-width',Math.max(.7,1.15*scale)+'px');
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
  // Separate 480×270 source photographs provide the backdrop. The
  // foreground always uses the original HD/4K plates, at its original scale.
  let fillAmbient=false,ambientA=null,ambientB=null,ambientCross=1;
  const ambientCache=new Map();
  function maybeReady(){
    if(ready||!picture(0)||!(picture(1)||failed.has(key(1,'scenes')))||!(picture(23)||failed.has(key(23,'scenes'))))return;
    if(fillAmbient){
      const first=requestAmbient('01.webp');
      if(!first.dataset.ready&&!first.dataset.failed)return;
    }
    ready=true;loading.hidden=true;announce(0);showHint();
  }
  function requestAmbient(name){
    if(ambientCache.has(name))return ambientCache.get(name);
    const img=new Image();img.decoding='async';img.alt='';img.draggable=false;
    img.dataset.scene=name;img.style.opacity='0';ambientCache.set(name,img);
    img.onload=async()=>{
      try{await img.decode();}catch{/* Native load succeeded. */}
      if(!fillAmbient||ambientCache.get(name)!==img)return;
      img.dataset.ready='1';maybeReady();
      if(plateA)showAmbient(plateA,plateB,ambientCross);schedule();
    };
    img.onerror=()=>{
      if(ambientCache.get(name)!==img)return;
      img.dataset.failed='1';maybeReady();schedule();
    };
    img.src='assets/scenes-blur/'+name;return img;
  }
  function configureAmbient(b,ix,iy){
    const view=ambient.parentElement.getBoundingClientRect();
    const gapX=Math.max(0,b.left-view.left+ix,view.right-b.right+ix);
    const gapY=Math.max(0,b.top-view.top+iy,view.bottom-b.bottom+iy);
    const enabled=gapX>1||gapY>1;
    if(!enabled){
      if(fillAmbient){ambient.hidden=true;ambient.replaceChildren();ambientCache.clear();ambientA=ambientB=null;}
      fillAmbient=false;
      plates.style.removeProperty('mask-image');plates.style.removeProperty('mask-composite');
      maybeReady();return;
    }
    // Blend only the true contact edges between the sharp photo and its
    // independent full-screen low-resolution counterpart. A smoothstep
    // alpha ramp avoids the visible start/end lines of a simple linear fade.
    // The pointer and text live on separate layers and remain untouched.
    const radius=Math.max(14,Math.min(38,Math.min(view.width,view.height)*.023));
    const masks=[];
    function edgeMask(axis,length,inset,gap){
      const span=length-2*inset;
      const feather=Math.min(92,span*.09,gap*1.5+16,2.5*radius+gap*.07);
      const stops=[],steps=[0,.2,.4,.6,.8,1];
      const cssStop=(a,x)=>'rgba(0,0,0,'+a.toFixed(3)+') '+x.toFixed(2)+'px';
      for(const t of steps)stops.push(cssStop(t*t*(3-2*t),inset+t*feather));
      for(const t of [...steps].reverse())stops.push(cssStop(t*t*(3-2*t),length-inset-t*feather));
      return 'linear-gradient(to '+axis+','+stops.join(',')+')';
    }
    if(gapX>1)masks.push(edgeMask('right',b.width,ix,gapX));
    if(gapY>1)masks.push(edgeMask('bottom',b.height,iy,gapY));
    plates.style.maskImage=masks.join(',');
    plates.style.maskComposite='intersect';
    fillAmbient=true;ambient.hidden=false;
    const centre=Math.floor(hand);
    for(const i of new Set([wrap(centre),wrap(centre+1),wrap(centre-1),wrap(wanted),...neighborhood])){
      requestAmbient(String(i+1).padStart(2,'0')+'.webp');
    }
    if(plateA)showAmbient(plateA,plateB,ambientCross);
  }
  function showAmbient(imgA,imgB,cross){
    if(!fillAmbient||!imgA)return;
    let a=requestAmbient(imgA.src.split('/').pop()),b=imgB?requestAmbient(imgB.src.split('/').pop()):null;
    if(b===a)b=null;
    // If storage ever delays the new thumbnail, keep an already decoded
    // landscape visible until the new one arrives, instead of flashing black.
    if(!a.dataset.ready){
      if(b&&b.dataset.ready){a=b;b=null;}
      else return;
    }
    if(b&&!b.dataset.ready)b=null;
    if(ambientA!==a||ambientB!==b){
      const previous=[ambientA,ambientB],hadFrame=!!ambientA;ambientA=a;ambientB=b;
      if(!a.isConnected){ambient.appendChild(a);if(hadFrame)getComputedStyle(a).opacity;}
      if(b&&!b.isConnected){ambient.appendChild(b);if(hadFrame)getComputedStyle(b).opacity;}
      for(const item of previous)if(item&&item!==a&&item!==b){
        item.style.opacity='0';
        setTimeout(()=>{if(item!==ambientA&&item!==ambientB)item.remove();},145);
      }
    }
    a.style.opacity=b?1-cross:1;
    if(b)b.style.opacity=cross;
  }
  // Browser compositor owns the two big photographs. Moving the needle no
  // longer requires scaling and redrawing two megapixel images into the canvas.
  let plateA,plateB,lastAir=-Infinity;
  let plan=null, animation=null, startedAt=0;
  const fine=[.28,.25,.10,.15,.23,.29,.23,.39,.53,.14,.19,.14,.32,.61,.25,.27,.23,.28,.08,.43,.36,.28,.44,.25];
  function retire(img){setTimeout(()=>{if(img!==plateA&&img!==plateB&&!Array.from(cache.values()).includes(img))img.remove();},140);}
  function primePlate(img){
    if(!img.isConnected){
      img.style.opacity=0;img.style.zIndex=0;
      img.style.width=(C.width*scale)+'px';img.style.height=(C.height*scale)+'px';
      img.style.transform='translate(-50%,-50%)';
      img.draggable=false;plates.appendChild(img);
    }
  }
  function composite(imgA,imgB,from,to,cross,time){
    const incoming=imgA===imgB?null:imgB;
    if(plateA!==imgA||plateB!==incoming){
      const old=[plateA,plateB];plateA=imgA;plateB=incoming;
      for(const img of old){if(img&&img!==imgA&&img!==incoming){img.style.opacity=0;img.style.zIndex=0;if(!Array.from(cache.values()).includes(img))retire(img);}}
      primePlate(plateA);if(plateB)primePlate(plateB);
      plateA.style.zIndex=1;if(plateB)plateB.style.zIndex=2;
      lastAir=-Infinity;
    }
    function show(img,i,alpha){
      if(!img)return;
      img.style.opacity=alpha;
      img.style.transform='translate(-50%,-50%) scale('+C.zoomFor(i,time)+')';
    }
    show(plateA,from,plateB?1-cross:1);show(plateB,to,cross);
    ambientCross=plateB?cross:1;showAmbient(plateA,plateB,ambientCross);
    const now=performance.now();
    if(now-lastAir>=1000/30){C.air(airContext,from,to,cross,time);lastAir=now;}
  }
  const smooth01=x=>Math.max(0,Math.min(1,x))**2*(3-2*Math.max(0,Math.min(1,x)));
  function brightness(p,v){
    const i=Math.floor(p), f=smooth01((p-i-.38)/.44);
    const base=fine[wrap(i)]+(fine[wrap(i+1)]-fine[wrap(i)])*f;
    return base+(.83-base)*Math.min(1,Math.abs(v)*.36);
  }
  function frameStyle(point){
    return {transform:'rotate('+point.p*30+'deg)',opacity:brightness(point.p,point.v)};
  }
  function syncHand(point){
    hand=point.p;speed=point.v;if(!animation)Object.assign(arm.style,frameStyle(point));
  }
  // The same unwrapped, critically damped trajectory drives CSS compositor
  // keyframes AND the scene crossfade. The pointer keeps moving even when a
  // photo upload or canvas halo briefly occupies the main thread.
  function sampleMotion(){
    if(!plan)return;
    const t=Math.max(0,animation?.currentTime??(performance.now()-startedAt));
    if(t>=plan.at(-1).t){
      const end=plan.at(-1);Object.assign(arm.style,frameStyle(end));
      animation?.cancel();animation=null;plan=null;syncHand(end);return;
    }
    const n=Math.min(plan.length-2,Math.floor(t/12)),x=plan[n],y=plan[n+1];
    const f=Math.max(0,Math.min(1,(t-x.t)/(y.t-x.t)));
    syncHand({p:x.p+(y.p-x.p)*f,v:x.v+(y.v-x.v)*f});
  }
  function steer(){
    sampleMotion();
    animation?.cancel();animation=null;plan=null;
    if(reduced.matches){
      syncHand({p:wanted,v:0});schedule();return;
    }
    const omega=18,dt=.012;
    let p=hand,v=speed;
    const points=[{t:0,p,v}];
    while(Math.abs(wanted-p)>.004||Math.abs(v)>.075){
      const goal=p+Math.max(-1.16,Math.min(1.16,wanted-p)),x=p-goal,c=v+omega*x,decay=Math.exp(-omega*dt);
      p=goal+(x+c*dt)*decay;v=(v-omega*c*dt)*decay;
      points.push({t:points.length*12,p,v});
      if(points.length>10000)break;
    }
    points.push({t:points.length*12,p:wanted,v:0});
    plan=points;startedAt=performance.now();
    Object.assign(arm.style,frameStyle(points[0]));
    if(arm.animate){
      const duration=points.at(-1).t;
      animation=arm.animate(points.map(point=>({...frameStyle(point),offset:point.t/duration})),{duration,easing:'linear',fill:'both'});
    }
    schedule();
  }
  let announced=0;
  function tick(now){
    raf=0;if(!ready || document.hidden){last=0;return;}
    const dt=last?Math.min(64,now-last)/1000:0;last=now;
    if(!reduced.matches)lifeTime+=dt;
    const was=hand,traveling=!!plan;
    sampleMotion();if(traveling||was!==hand)refreshCache();
    if(hand===wanted && speed===0 && announced!==wanted){
      announced=wanted;announce(wanted);loading.hidden=true;
    }
    const left=Math.floor(hand),progress=hand-left,moving=progress!==0;
    const a=wrap(left), b=wrap(moving?left+1:left);
    const picA=picture(a)||plateA,picB=picture(b)||picA;
    const changed=was!==hand,paintInterval=(moving||traveling?1000/60:1000/24)-1;
    if(picA&&picB&&((changed&&!moving)||now-lastPaint>=paintInterval||reduced.matches)){
      C.draw(ctx,picA,picB,a,b,moving?1:0,moving?progress:1,lifeTime,label,speed,composite);lastPaint=now;
    }
    if(plan||!reduced.matches)schedule(); else last=0;
  }
  // A real single clock-winding step, edited from a CC0 recording.
  // Native local media playback avoids file:// fetch/CORS issues. One voice,
  // no automatic playback, and repeated inputs never layer or cut it harshly.
  const switchSound=new Audio('assets/switch.wav');
  switchSound.preload='auto';switchSound.loop=false;switchSound.volume=.85;
  function click(){
    if(document.hidden||(!switchSound.paused&&!switchSound.ended))return;
    try{
      switchSound.currentTime=0;
      switchSound.play().catch(()=>{});
    }catch{/* Sound is optional; navigation always continues. */}
  }
  function move(d,e){
    if(!ready)return;
    wanted+=d; document.body.classList.remove('guide'); if(e.isTrusted)click();
    refreshCache(); steer();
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
  document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){cancelAnimationFrame(raf);raf=0;switchSound.pause();}else schedule();});
  window.addEventListener('resize',fit); reduced.addEventListener('change',()=>{last=0;lastPaint=-Infinity;steer();});
  Object.assign(arm.style,frameStyle({p:0,v:0}));
  if(ctx)fit(); else loading.textContent='当前浏览器未提供 Canvas 2D，请换用现代浏览器。';
})();
