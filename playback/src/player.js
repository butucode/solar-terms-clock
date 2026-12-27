(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const C = window.SolarClock, ctx=$('film').getContext('2d',{alpha:false});
  const music=$('music'), chapters=$('chapters');
  const pics=[],settings={label:placeLabel,needle:false};
  const arm=$('hand');
  const layer=$('labels');
  const words=Array.from({length:12},()=>layer.appendChild(document.createElement('span')));
  let displayScale=1;
  function placeLabel(k,name,x,y,light){
    const word=words[k];
    if(word.textContent===name && word.light===light && word.scale===displayScale)return;
    if(word.textContent!==name)word.textContent=name;
    word.light=light;word.scale=displayScale;
    word.classList.toggle('lit',light>.35);
    const style=word.style;
    style.left='calc(50% + '+(x*displayScale)+'px)';
    style.top='calc(50% + '+(y*displayScale)+'px)';
    style.fontSize=(23+10*light)*displayScale+'px';
    style.opacity=.405+.595*light;
  }
  // All HD frames are available for immediate seeks. On larger displays
  // decode just the current neighborhood at 4K, including the outgoing shot.
  const hd=[],pending=new Map(),failed=new Set();
  let wanted=[],anchor=-2;
  // Avoid parsing multi-megabyte data URLs on the animation thread at a cut.
  // Keep encoded bytes for later loops while decoded bitmaps rotate out.
  const embedded=new Map();
  async function detailBitmap(key){
    const block=$(key);
    if(block && typeof createImageBitmap==='function' && Uint8Array.fromBase64){
      if(!embedded.has(key)){
        const data=block.textContent;
        const bytes=Uint8Array.fromBase64(data.slice(data.indexOf(',')+1));
        embedded.set(key,new Blob([bytes],{type:'image/webp'}));
        block.textContent='';
      }
      return createImageBitmap(embedded.get(key));
    }
    const img=await load(key);
    await img.decode?.().catch(()=>{});
    return bitmapOf(img);
  }
  async function loadDetail(i){
    const key='../assets/scenes-4k/'+pad(i+1)+'.webp';
    try{
      const bitmap=await detailBitmap(key);
      if(!wanted.includes(i)){bitmap.close?.();return}
      pics[i]=bitmap;
      if(ready&&!playing)C.draw(ctx,pics,frame,settings);
    }catch{
      // A missing optional high-resolution file must not interrupt playback.
      failed.add(i);
    }
  }
  function fill(){
    for(const i of wanted){
      if(pending.size>=2)break;
      if(pics[i]!==hd[i]||pending.has(i)||failed.has(i))continue;
      pending.set(i,loadDetail(i).finally(()=>{pending.delete(i);fill()}));
    }
  }
  function prepare(f){
    const i=ctx.canvas.width>C.width ? C.locate(f) : -1;
    if(i===anchor)return;
    anchor=i;
    const count=hd.length;
    const next=i<0 ? [] : [0,1,2,-1].map(d=>(i+d+count)%count);
    for(const j of wanted){
      if(!next.includes(j)&&pics[j]!==hd[j]){
        pics[j].close?.();
        pics[j]=hd[j];
      }
    }
    wanted=next;
    if(ready && playing && pics[i]!==hd[i]){
      // The next two shots are already available at the cut. Schedule new
      // prefetch work just after the hand-off, outside this animation frame.
      setTimeout(fill,95);
    }else fill();
  }
  const icons={
    play:'<path fill="currentColor" d="M6 4 20 12 6 20Z"/>',
    pause:'<path fill="currentColor" d="M6 4h3v16H6zM15 4h3v16h-3z"/>',
    previous:'<path d="M5 5v14M19 5 8 12l11 7Z"/>',
    next:'<path d="M19 5v14M5 5l11 7-11 7Z"/>',
    volume:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    muted:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5"/>',
    loop:'<path d="M16 3l4 4-4 4M4 11V9a2 2 0 0 1 2-2h14M8 21l-4-4 4-4m12 0v2a2 2 0 0 1-2 2H4"/>',
    expand:'<path d="M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5"/>',
    shrink:'<path d="M3 9h6V4m6 0v5h6m0 6h-6v5m-6 0v-5H3"/>'
  };
  function icon(id,name){
    $(id).innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">'+icons[name]+'</svg>';
  }
  for(const id of ['play','next','previous','loop','expand','volume'])icon(id,id);
  const speeds=[1,.5,.25], entries=[];
  let frame=0, playing=false, ready=false, loop=true, speed=1, frameAtStart=0, started=0,usingAudio=false;
  let lastTerm=-1, showTimer, dragPlay=false, resumeAfterMenu=false, ticket=0, raf=0;
  const pad=n=>String(n).padStart(2,'0');
  const timestamp=f=>(f/C.fps).toFixed(2).padStart(5,'0');
  // Scale the dial and the HTML labels for high-DPI displays. The image
  // stays in its original aspect ratio and the crop is a CSS viewport only.
  function fit(){
    const film=ctx.canvas, ratio=window.devicePixelRatio||1;
    const cropped=matchMedia('(max-aspect-ratio: 4/3)').matches;
    const height=cropped?film.clientHeight:Math.min(film.clientHeight,film.clientWidth*9/16);
    const units=Math.max(120,Math.min(240,Math.ceil(height*ratio/9)));
    const rect=film.getBoundingClientRect();
    displayScale=(cropped?Math.max:Math.min)(rect.width/C.width,rect.height/C.height);
    arm.style.setProperty('--hand-length',349*displayScale+'px');arm.style.setProperty('--hand-width',Math.max(.7,1.15*displayScale)+'px');
    if(film.width!==units*16){
      film.width=units*16;film.height=units*9;
    }
    if(ready)draw(frame);
  }
  // A fractional-frame timeline for one compositor-animated needle. Its
  // keyframes come from the exact same deterministic state as the landscape;
  // any seek/pause/rate change pins or resynchronises to the existing clock.
  let handMotion=null;
  const handValues=s=>({transform:'rotate('+s.hand*30+'deg)',opacity:C.needleStyle(s).alpha*s.ink*s.fade});
  function alignHand(s,force=false){
    const time=s.f/C.fps*1000;
    if(!handMotion&&arm.animate){
      const end=C.count-1,keys=[];
      for(let n=0;n<=end*2;n++){const f=n/2;keys.push({...handValues(C.state(f)),offset:f/end});}
      handMotion=arm.animate(keys,{duration:end/C.fps*1000,easing:'linear',fill:'both'});
      handMotion.pause();
    }
    if(!handMotion){Object.assign(arm.style,handValues(s));return;}
    if(!playing){
      if(handMotion.playState==='running')handMotion.pause();
      handMotion.currentTime=time;return;
    }
    if(handMotion.playbackRate!==speed)handMotion.updatePlaybackRate(speed);
    if(force||handMotion.playState!=='running'||Math.abs((handMotion.currentTime??0)-time)>45)handMotion.currentTime=time;
    if(handMotion.playState!=='running'&&s.f<C.count-1)handMotion.play();
  }
  window.addEventListener('resize',fit);
  function draw(f){
    frame=Math.min(C.count-1,Math.max(0,f));
    prepare(frame);
    const s=C.draw(ctx,pics,frame,settings);alignHand(s);
    layer.style.opacity=s.ink*s.fade;
    if(s.term!==lastTerm){
      lastTerm=s.term;
      $('current').textContent=C.names[lastTerm];
      $('film').setAttribute('aria-label','二十四节气 · '+C.names[lastTerm]);
      entries.forEach((el,i)=>el.setAttribute('aria-current',String(i===lastTerm)));
    }
    $('seek').value=String(Math.round(frame));
    if(document.body.classList.contains('quiet'))return;
    updateControls();
  }
  function updateControls(){
    $('seek').setAttribute('aria-valuetext',C.names[lastTerm]+' '+timestamp(frame)+' 秒');
    $('rail').style.setProperty('--p',(100*frame/(C.count-1))+'%');
    $('time').textContent=timestamp(frame)+'   /   '+C.duration.toFixed(2)+' s';
  }
  function resetOrigin(){
    started=performance.now();frameAtStart=frame;
  }
  function mediaIcons(){
    icon('play',playing?'pause':'play');
    $('play').setAttribute('aria-label',playing?'暂停':'播放');
    icon('volume',music.muted?'muted':'volume');
    $('volume').setAttribute('aria-label',music.muted?'开启声音':'静音');
    $('loop').setAttribute('aria-pressed',String(loop));
    $('rate').textContent=speed+'×';
  }
  function wake(){
    if(!ready)return;
    if(document.body.classList.contains('quiet')){
      document.body.classList.remove('quiet');
      updateControls();
    }
    clearTimeout(showTimer);
    if(playing && chapters.hidden)showTimer=setTimeout(()=>document.body.classList.add('quiet'),2100);
  }
  function tick(){
    if(!playing)return;
    const f=usingAudio && !music.ended ? music.currentTime*C.fps :
      usingAudio ? C.count : frameAtStart+(performance.now()-started)*speed*C.fps/1000;
    if(f>=C.count-.01){
      if(!loop){pause();draw(C.count-1);return}
      frame=0;draw(0);startMedia();
    }else draw(f);
    raf=requestAnimationFrame(tick);
  }
  function startMedia(){
    const id=++ticket;
    usingAudio=false;resetOrigin();
    if(music.error || music.muted) {music.pause();return}
    music.currentTime=frame/C.fps;music.playbackRate=speed;
    music.play().then(()=>{
      if(id===ticket&&playing)usingAudio=true;
    }).catch(()=>{
      if(id===ticket){music.muted=true;mediaIcons()}
    });
  }
  function play(quiet=false){
    if(!ready||playing)return;
    if(frame>=C.count-1)draw(0);
    playing=true;startMedia();mediaIcons();
    if(!quiet)wake();
    raf=requestAnimationFrame(tick);
  }
  function pause(){
    ticket++;cancelAnimationFrame(raf);music.pause();playing=false;usingAudio=false;
    alignHand(C.state(frame),true);mediaIcons();wake();
  }
  function move(f){
    if(!ready)return;
    draw(f);resetOrigin();alignHand(C.state(frame),true);
    if(playing)startMedia();
    wake();
  }
  function jump(d){
    if(!ready)return;
    move(C.hold[(lastTerm+d+24)%24]);
  }
  function closeMenu(resume=true){
    if(chapters.hidden)return;
    chapters.hidden=true;$('catalogue').setAttribute('aria-expanded','false');
    if(resume&&resumeAfterMenu)play();
    wake();
  }
  function toggleMenu(){
    if(!ready)return;
    if(!chapters.hidden){closeMenu();return}
    resumeAfterMenu=playing;pause();
    $('catalogue').setAttribute('aria-expanded','true');
    chapters.hidden=false;
  }
  function toggle(){
    if(!chapters.hidden){closeMenu();return}
    if(playing)pause();else play();
  }
  for(let j=0;j<4;j++){
    const row=document.createElement('div');
    const season=document.createElement('em');season.textContent='春夏秋冬'[j];row.appendChild(season);
    for(let i=j*6;i<j*6+6;i++){
      const b=document.createElement('button');
      b.type='button';b.textContent=C.names[i];b.title=timestamp(C.hold[i])+' 秒';
      b.onclick=()=>{closeMenu(false);move(C.hold[i]);$('catalogue').focus({preventScroll:true})};
      entries.push(b);row.appendChild(b);
      const mark=document.createElement('i');mark.style.left=(100*C.cuts[i]/(C.count-1))+'%';
      $('marks').appendChild(mark);
    }
    chapters.appendChild(row);
  }
  $('play').onclick=toggle;
  $('film').onclick=toggle;
  $('previous').onclick=()=>{closeMenu(false);jump(-1)};
  $('next').onclick=()=>{closeMenu(false);jump(1)};
  $('catalogue').onclick=toggleMenu;
  $('loop').onclick=()=>{loop=!loop;mediaIcons();wake()};
  $('volume').onclick=()=>{
    music.muted=!music.muted;
    if(playing)startMedia();
    mediaIcons();wake();
  };
  $('rate').onclick=()=>{
    speed=speeds[(speeds.indexOf(speed)+1)%speeds.length];
    music.playbackRate=speed;resetOrigin();alignHand(C.state(frame),true);mediaIcons();wake();
  };
  $('expand').onclick=async()=>{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
  };
  document.addEventListener('fullscreenchange',()=>{
    icon('expand',document.fullscreenElement?'shrink':'expand');
    $('expand').setAttribute('aria-label',document.fullscreenElement?'退出全屏':'全屏');wake();
  });
  $('seek').onpointerdown=()=>{closeMenu(false);dragPlay=playing;pause()};
  $('seek').oninput=()=>move(Number($('seek').value));
  function finishSeek(){if(dragPlay){dragPlay=false;play()}}
  window.addEventListener('pointerup',finishSeek);
  window.addEventListener('pointercancel',finishSeek);
  $('seek').onpointermove=e=>{
    const r=$('seek').getBoundingClientRect(),x=e.clientX-r.left;
    const i=C.locate(x/r.width*(C.count-1));
    $('hint').textContent=C.names[i];
    $('hint').style.left=Math.min(r.width-31,Math.max(31,x))+'px';$('hint').hidden=false;
  };
  $('seek').onpointerleave=()=>{$('hint').hidden=true};
  window.addEventListener('pointermove',wake);
  window.addEventListener('pointerdown',wake);
  window.addEventListener('keydown',e=>{
    if(!ready||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='Space'&&!chapters.hidden&&e.target.tagName==='BUTTON')return;
    const key=e.key.toLowerCase();
    const actions={' ':toggle,arrowleft:()=>jump(-1),arrowright:()=>jump(1),f:()=>$('expand').click(),
      m:()=>$('volume').click(),j:toggleMenu,l:()=>$('loop').click(),escape:()=>closeMenu(),
      home:()=>move(0),end:()=>{pause();move(C.count-1)},
      ',':()=>{pause();move(Math.round(frame)-1)},'.':()=>{pause();move(Math.round(frame)+1)}};
    if(actions[key]){
      e.preventDefault();wake();
      if(['arrowleft','arrowright',',','.','home','end'].includes(key))closeMenu(false);
      actions[key]();
    }
  });
  const load=url=>new Promise((resolve,reject)=>{
    const img=new Image();
    img.decoding='async';
    img.onload=()=>{img.onload=img.onerror=null;resolve(img)};
    img.onerror=()=>reject(new Error(url));
    img.src=$(url)?.textContent||url;
  });
  async function bitmapOf(img){
    if(typeof createImageBitmap==='function'){
      try{return await createImageBitmap(img)}catch{/* DOM image works as well. */}
    }
    return img;
  }
  async function init(){
    fit();
    let completed=0;
    const font=document.fonts.load('500 23px DialSong',C.names.join('')).catch(()=>{});
    const images=C.names.map(async(_,i)=>{
      const img=await load('../assets/scenes/'+pad(i+1)+'.webp');
      await img.decode?.().catch(()=>{});
      $('loading').style.setProperty('--progress',100*(++completed)/C.names.length+'%');
      return bitmapOf(img);
    });
    const [, ...pictures]=await Promise.all([font,...images]);
    hd.push(...pictures);
    pics.push(...pictures);
    prepare(0);
    if(pending.has(0))await pending.get(0);
    // Prime the canvas while the opaque loading screen is visible. Each
    // pre-roll frame exercises a different blend, scale or glyph opacity.
    for(const at of [610.5,62,31,32,17,6]){
      C.draw(ctx,pics,at,settings);
      await new Promise(requestAnimationFrame);
    }
    draw(0);
    $('loading').hidden=true;
    ready=true;play(true);
  }
  init().catch(e=>{$('loading').textContent='画面载入失败 · '+e.message;console.error(e)});
})();
