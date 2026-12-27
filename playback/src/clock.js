// Shared by the browser and the frame-accurate exporter. The only clock
// is a fractional source frame, so dragging backwards is deterministic.
(function (root, build) {
  const clock = build();
  if (typeof module === 'object') module.exports = clock;
  else root.SolarClock = clock;
})(globalThis, function () {
  'use strict';
  const fps = 30, count = 647, width = 1920, height = 1080;
  const names = '立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒'.split(' ');
  const cuts = [0,32,62,93,123,154,184,214,244,275,305,336,366,396,426,457,487,502,518,533,548,563,578,593];
  const hold = [17,46,77,108,138,169,199,229,259,289,320,351,381,411,441,472,495,510,525,540,555,570,585,604];
  // Angle zero points north. Clockwise is the positive direction.
  const step = Math.PI / 6, tau = Math.PI * 2;
  const clamp = t => Math.min(1, Math.max(0,t));
  const mix = (a,b,t) => a + (b-a)*t;
  const ramp = (a,b,t) => clamp((t-a)/(b-a));
  function smooth(a,b,t) {
    const f = ramp(a,b,t);
    return f*f*(3-2*f);
  }
  function point(angle,radius) {
    return [Math.sin(angle)*radius,-Math.cos(angle)*radius];
  }
  function locate(frame) {
    let i=0;
    while (i<23 && cuts[i+1]<=frame) i++;
    return i;
  }
  // Match two overlapping clocks: the moving light goes first, the cut follows.
  function state(frame) {
    const f = Math.min(count-1,Math.max(0,frame));
    const base = locate(f);
    const next = base<23 && f>=cuts[base+1]-4 ? base+1 : base;
    const dt = f-cuts[next];
    const first = !next;
    const fast = next>=17;
    const speed = fast ? 0.67 : 1;
    const d = first ? 100 : dt/speed;
    // Keep a single 30° rotation across the whole visible hand-off, rather
    // than a 2-3-frame jump hidden by several ghost needles.
    const u=ramp(-3.85,7.10,d);
    const turn=u*u*u*(10+u*(-15+6*u));
    const hand = Math.max(0,next-1+turn);
    const cross = first ? 1 : smooth(fast ? -.94 : -.82,fast ? 1.0 : .74,dt);
    const light = smooth(-2.22,-.72,d);
    const term = first ? 0 : next-(light<.5?1:0);
    const fade = ramp(0,11,f)*(1-ramp(626,646,f));
    const ink = 1-smooth(607,632,f);
    return {f,base,next,dt,d,turn,hand,cross,light,term,fade,ink,fast};
  }
  function stroke(g,x1,y1,x2,y2,color,w) {
    g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);
    g.lineWidth=w;g.strokeStyle=color;g.stroke();
  }
  function circle(g,x,y,r,paint) {
    if(r<=0)return;
    g.fillStyle=paint;g.beginPath();g.arc(x,y,r,0,tau);g.fill();
  }
  function haze(g,x,y,r,rgb,power) {
    if(power<.001)return;
    const c=g.createRadialGradient(x,y,0,x,y,r);
    c.addColorStop(0,'rgba('+rgb+','+Math.min(1,power)+')');
    c.addColorStop(.28,'rgba('+rgb+','+power*.41+')');
    c.addColorStop(.63,'rgba('+rgb+','+power*.12+')');
    c.addColorStop(1,'rgba('+rgb+',0)');
    g.fillStyle=c;g.fillRect(x-r,y-r,2*r,2*r);
  }
  function tick(g,angle,r1,r2,alpha,w=1) {
    if(alpha<.002)return;
    stroke(g,...point(angle,r1),...point(angle,r2),'rgba(255,255,253,'+alpha+')',w);
  }
  function drawLabels(g,s) {
    g.save();
    g.globalAlpha=s.ink;
    g.strokeStyle='rgba(226,228,224,0.094)';
    g.lineWidth=.98;g.beginPath();g.arc(0,0,350,0,tau);g.stroke();
    const set=s.f>=cuts[12]-.32?12:0;
    for(let k=0;k<12;k++){
      const a=k*step;
      let emphasis=0, label=names[set+k];
      if(k===s.next%12){
        emphasis=s.light;
        if(s.next===12 && s.light>.25)label=names[12];
      }else if(s.next>0 && k===(s.next-1)%12){
        emphasis=1-smooth(-3.08,-1.65,s.d);
      }
      const [x,y]=point(a,mix(393,388.8,emphasis));
      tick(g,a,349,k%3===0?364:360,.28+emphasis*.68,1+emphasis*.84);
      if(emphasis>.025){
        // Soften the local reflection behind the lit word, especially on
        // the moon path, bright feather shaft and frost crystals.
        const glare=[.32,.48,.33,.62,.32,.51,.40,.45,.49,.65,.46,.42,
                     .53,.36,.56,.42,.60,.62,.79,.72,.38,.63,.67,.46];
        g.save();g.translate(x,y);g.scale(1,.66);
        const veil=g.createRadialGradient(0,0,11,0,0,65);
        const strength=glare[names.indexOf(label)]*emphasis;
        veil.addColorStop(0,'rgba(4,9,16,'+strength+')');
        veil.addColorStop(.39,'rgba(4,9,16,'+strength*.81+')');
        veil.addColorStop(1,'rgba(4,9,16,0)');
        circle(g,0,0,65,veil);g.restore();
        const halo=g.createRadialGradient(x,y,0,x,y,62);
        halo.addColorStop(0,'rgba(253,253,248,'+.178*emphasis+')');
        halo.addColorStop(.47,'rgba(234,236,233,'+.079*emphasis+')');
        halo.addColorStop(.83,'rgba(235,236,237,'+.051*emphasis+')');
        halo.addColorStop(1,'rgba(230,236,240,0)');
        circle(g,x,y,62,halo);
      }
      s.label?.(k,label,x,y,emphasis);
    }
    g.restore();
  }
  function needleStyle(s){
    const energy=s.next?Math.sin(Math.PI*s.turn):0;
    const fine=[.28,.25,.10,.15,.23,.29,.23,.39,.53,.14,.19,.14,.32,.61,.25,.27,.23,.28,.08,.43,.36,.28,.44,.25];
    const weight=mix(fine[Math.max(0,s.next-1)],fine[s.next],s.light);
    return {alpha:weight+(.83-weight)*energy,width:1.02+.32*energy};
  }
  function needle(g,s,drawShaft=true) {
    g.save();g.globalAlpha=s.ink;g.lineCap='round';
    if(drawShaft){
      const style=needleStyle(s),tip=point(s.hand*step,349);
      const thread=g.createLinearGradient(0,0,...tip),alpha=style.alpha;
      thread.addColorStop(0,'rgba(255,255,249,'+alpha+')');
      thread.addColorStop(.7,'rgba(255,255,250,'+alpha*.93+')');
      thread.addColorStop(1,'rgba(255,255,255,'+alpha*.73+')');
      // One shaft in the deterministic canvas/export path; browser renders
      // the same shaft on a dedicated composited layer, never twice.
      stroke(g,0,0,...tip,thread,style.width);
    }
    const pulse=Math.exp(-Math.pow((s.dt-1.4)/2.42,2))*(s.next?1:0);
    haze(g,0,0,17+pulse*34,'255,238,200',.26+pulse*.21);
    if(pulse>.01)circle(g,0,0,4+19*pulse,'rgba(255,251,234,'+pulse*.23+')');
    g.beginPath();g.arc(0,0,4.8,0,tau);g.lineWidth=1.1;g.strokeStyle='rgba(255,255,252,.84)';g.stroke();
    circle(g,0,0,2.5,'rgba(255,255,243,.97)');
    g.restore();
  }
  const seed=n=>{const y=Math.sin(n*56.73+1.2)*41591.092;return y-Math.floor(y)};
  // Scene-specific moving light and air, in the same space as the still.
  // No randomly accumulated deltas. Sub-frame scrubbing is reversible.
  function nature(g,i,p,t){
    g.save();g.globalCompositeOperation='screen';
    if(i===0){
      for(let j=0;j<2;j++){
        const u=(p*.71+.49*j+.12)%1;
        const r=18+94*u;
        g.lineWidth=.95;
        for(let side=0;side<2;side++){
          const a=side*Math.PI;
          g.beginPath();g.ellipse(0,0,r,r*.38,0,a+.22,a+2.83);
          g.strokeStyle='rgba(195,217,225,'+Math.sin(u*Math.PI)*(side?.098:.16)+')';g.stroke();
        }
      }
    }else if(i===2){
      const flash=.11*Math.exp(-Math.pow((p-.13)/.11,2))+.042*Math.exp(-Math.pow((p-.26)/.047,2));
      haze(g,0,0,530,'188,184,255',flash);
      haze(g,330,-194,400,'192,189,255',flash*.7);
    }else if([1,3,5,6,14,22].includes(i)){
      const settings={1:[-16,-10],3:[274,-98],5:[31,27],6:[-44,-24],14:[18,50],22:[-143,-87]};
      const [x,y]=settings[i];
      const intensity=1-Math.cos(p*tau);
      haze(g,x,y,19,'214,243,255',.13*intensity);
      haze(g,x,y,4.8,'241,250,255',.29*intensity);
    }else if(i===16||i===17){
      // A short glint along a few tiny ice facets, away from the bare twig tip.
      const facets=i===16?[[248,-25],[141,254],[346,-134]]:[[56,129],[123,181],[165,237]];
      facets.forEach(([x,y],j)=>{
        const shine=Math.exp(-Math.pow((p-.24-.21*j)/.14,2));
        haze(g,x,y,9,'190,220,254',.14*shine);
        stroke(g,x-1.6,y+1.1,x+2.1,y-1.5,'rgba(234,247,255,'+.55*shine+')',.77);
      });
    }else if(i===10){
      // Warm abdomen, and a secondary reflection just below it on the bamboo.
      const f=.5-.5*Math.cos(p*tau);
      haze(g,2,-6,48,'255,174,61',.29*f);
      haze(g,-16,1,21,'245,184,77',.11*f);
    }else if(i===11||i===9){
      const f=.52-.46*Math.cos(p*tau);
      haze(g,0,0,i===11?121:47,'255,187,85',f*.105);
    }else if(i===18){
      // The lake begins below y=180 in this scene (720 in the source photo).
      // Keep the moving moon reflection strictly below the shoreline, in the
      // same native coordinates and zoom transform as the image.
      g.beginPath();g.rect(-width/2,184,width,height/2-184);g.clip();
      // Broken narrow highlights through the reflected moon.
      for(let j=0;j<37;j++){
        const y=143+j*10+seed(j)*4;
        const w=4+seed(54+j)*29, x=(seed(j)-.5)*32+4*Math.sin(15*t+j);
        const a=(.5+.5*Math.sin(t*10+j*4))*.16*smooth(184,214,y);
        stroke(g,x-w,y,x+w,y,'rgba(254,210,150,'+a+')',.5+seed(j+90)*2);
      }
    }else if(i===21){
      haze(g,0,0,60,'218,240,255',.17*(1-p));
    }
    g.restore();
  }
  function landscape(g,images,i,s,opacity,life){
    const end=cuts[i+1]||count;
    const t=(s.f-cuts[i])/(end-cuts[i]);
    const speed=i===23?.024:i===11?.041:i===10?.021:.031;
    const zoom=1.003+speed*clamp(t);
    g.save();g.scale(zoom,zoom);
    g.globalAlpha=opacity;
    g.drawImage(images[i],-width/2,-height/2,width,height);
    if(life)nature(g,i,clamp(t),s.f/fps);
    g.restore();
  }
  function draw(g,images,frame,options={}) {
    const s=state(frame);
    s.label=options.label;
    g.save();
    g.setTransform(g.canvas.width/width,0,0,g.canvas.height/height,0,0);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.translate(width/2,height/2);
    if(s.cross<1)landscape(g,images,s.next-1,s,1,options.life!==false);
    if(s.cross>0)landscape(g,images,s.next,s,s.cross,options.life!==false);
    if(options.dial!==false && s.ink>0){
      drawLabels(g,s);
      needle(g,s,options.needle!==false);
    }
    if(s.fade<1){
      g.fillStyle='rgba(0,0,0,'+(1-s.fade)+')';
      g.fillRect(-width/2,-height/2,width,height);
    }
    g.restore();
    return s;
  }
  return {width,height,fps,count,duration:count/fps,cuts,names,hold,state,draw,point,locate,needleStyle};
});
