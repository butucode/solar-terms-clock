// Interactive adaptation of the original dial; coordinates stay in its native 1920 × 1080 space.
(() => {
  'use strict';
  const width=1920,height=1080;
  const names = '立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒'.split(' ');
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
    const set=(s.light>.6?s.next:s.from)>=12?12:0;
    for(let k=0;k<12;k++){
      const a=k*step;
      let emphasis=0, label=names[set+k];
      if(k===s.next%12){
        emphasis=s.light;
        if(s.light>.25)label=names[s.next];
      }else if(s.moving && k===s.from%12){
        emphasis=1-smooth(-3.08,-1.65,s.d);if(emphasis>.25)label=names[s.from];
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
  function sweep(g,s) {
    const unit=s.hand*step;
    const energy=smooth(-3.25,-1.6,s.d)*(1-smooth(-.6,3.55,s.d));
    g.save();
    g.globalAlpha=s.ink;
    g.lineCap='round';
    // Each streak remembers an earlier angular position, not the last
    // browser draw. The tail has the same silhouette at 30, 60 and 120 Hz.
    if(s.moving && s.d>-3.3 && s.d<8.1){
      const a0=s.from*step, delta=s.direction*step;
      const start=a0+delta*smooth(-1.9,1.95,s.d);
      const end=unit;
      const span=Math.abs(end-start);
      if(span>0.0001 && energy>0){
        g.save();g.rotate(start);g.scale(s.direction,1);g.globalCompositeOperation='lighter';
        // Overlapping fan layers feather the leading edge in angular space.
        for(let m=0;m<9;m++){
          const band=8-m;
          const r=348-band*1.6;
          const grd=g.createRadialGradient(0,0,0,0,0,r);
          const opacity=energy*.022;
          grd.addColorStop(0,'rgba(255,248,229,'+opacity*.46+')');
          grd.addColorStop(.58,'rgba(250,242,220,'+opacity+')');
          grd.addColorStop(.92,'rgba(238,243,255,'+opacity*.42+')');
          grd.addColorStop(1,'rgba(255,255,255,0)');
          g.beginPath();g.moveTo(0,0);g.arc(0,0,r,-Math.PI/2+span*m/11,-Math.PI/2+span);g.closePath();
          g.fillStyle=grd;g.fill();
        }
        g.restore();
      }
      const tail=1-smooth(-.35,7.2,s.d);
      const wake=smooth(-2.9,-1.75,s.d);
      // Long, separated filaments appear only during the hand-off.
      tick(g,a0,1,349,.46*tail*wake,1.08);
      tick(g,a0+.035*delta,2,348,.23*tail*wake,1);
      tick(g,a0+delta*smooth(-2.14,-.07,s.d)*.66,1,344,.64*tail*wake,1.05);
      tick(g,a0+delta*smooth(-2.34,-.36,s.d)*.94,0,351,.40*tail*wake,1.03);
      if(s.d<.25)tick(g,unit,0,351,.73*energy,1.3);
    }
    // Resting needle is deliberately hair-thin. A strong physical ray
    // or specular edge needs less artificial light than dark timber.
    const fine=[.28,.25,.10,.15,.23,.29,.23,.39,.53,.14,.19,.14,.32,.61,.25,.27,.23,.28,.08,.43,.36,.28,.44,.25];
    const weight=mix(fine[s.from],fine[s.next],s.light);
    const tip=point(unit,349);
    const thread=g.createLinearGradient(0,0,...tip);
    const alpha=weight+(.98-weight)*energy;
    thread.addColorStop(0,'rgba(255,255,249,'+alpha+')');
    thread.addColorStop(.7,'rgba(255,255,250,'+alpha*.93+')');
    thread.addColorStop(1,'rgba(255,255,255,'+alpha*.73+')');
    stroke(g,0,0,...tip,thread,1.02+.45*energy);
    const pulse=Math.exp(-Math.pow((s.dt-1.4)/2.42,2))*(s.moving?1:0);
    haze(g,0,0,17+pulse*34,'255,238,200',.26+pulse*.21);
    if(pulse>.01)circle(g,0,0,4+19*pulse,'rgba(255,251,234,'+pulse*.23+')');
    g.beginPath();g.arc(0,0,4.8,0,tau);g.lineWidth=1.1;g.strokeStyle='rgba(255,255,252,.84)';g.stroke();
    circle(g,0,0,2.5,'rgba(255,255,243,.97)');
    g.restore();
  }
  const seed=n=>{const y=Math.sin(n*56.73+1.2)*41591.092;return y-Math.floor(y)};
  // Scene-specific moving light and air, in the same space as the still.
  // Continuous local phase; staying on a term never schedules another page.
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
      // Broken narrow highlights through the reflected moon.
      for(let j=0;j<37;j++){
        const y=143+j*10+seed(j)*4;
        const w=4+seed(54+j)*29, x=(seed(j)-.5)*32+4*Math.sin(15*t+j);
        const a=(.5+.5*Math.sin(t*10+j*4))*.16;
        stroke(g,x-w,y,x+w,y,'rgba(254,210,150,'+a+')',.5+seed(j+90)*2);
      }
    }else if(i===21){
      haze(g,0,0,60,'218,240,255',.17*(1-p));
    }
    g.restore();
  }

  function landscape(g,img,i,t,opacity){
    const phase=.5-.5*Math.cos(t*.64+i*.41+1.42);
    const speed=i===23?.024:i===11?.041:i===10?.021:.031;
    const zoom=1.003+speed*(.45+.30*Math.sin(t*.13));
    g.save();g.scale(zoom,zoom);g.globalAlpha=opacity;
    g.drawImage(img,-width/2,-height/2,width,height);
    nature(g,i,phase,t);g.restore();
  }
  function draw(g,imgA,imgB,from,next,direction,progress,t,label){
    const moving=direction!==0, fast=next>=17;
    // Same sweep, pulse, exposure hand-off and angular trail curves, mirrored on left steps.
    const d=moving?mix(-3.25,8.45,progress):100,dt=d*(fast?.67:1);
    const light=moving?smooth(-2.22,-.72,d):1, hand=from+direction*smooth(-2.85,-.18,d);
    const cross=moving?smooth(fast?-.94:-.82,fast?1:.74,dt):1;
    const s={from,next,direction,moving,d,dt,light,hand,ink:1,label};
    g.save();g.setTransform(g.canvas.width/width,0,0,g.canvas.height/height,0,0);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.translate(width/2,height/2);
    if(cross<1)landscape(g,imgA,from,t,1);
    if(cross>0)landscape(g,imgB,next,t,cross);
    drawLabels(g,s);sweep(g,s);g.restore();
  }
  window.SolarClock={width,height,names,draw};
})();
