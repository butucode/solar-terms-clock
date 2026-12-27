// Register the 24 source PNGs on one common dial. No video input.
'use strict';
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const {root,makeDir,ffmpeg,id}=require('./config.cjs');
const {names,width:W,height:H}=require('../playback/src/clock.js');
const {sample,finish,half}=require('./detail.cjs');
const {rebuildVariants}=require('./variants.cjs');

// Coordinates measured on a 1672 x 941 reference grid. Each row consists of
// pivot (x,y), a second point along the ray (u,v), scale, gain, vignette, saturation.
const shots=[
  [834,471,831,140,1.12,.91,.43,.95], // 立春 枝与水面的交点
  [824.5,511,1054,104,1.17,1,.04,1], // 雨水 水珠中心至断续雨痕
  [816,490,1087,382,1.495,.976,.26,1], // 惊蛰 云层中的闪光沿电弧伸向两点
  [831,458,1170,451,1.20,.92,.30,.91],
  [823,462,1480,831,1.19,.99,.13,.88], // 清明 远景孤舟，缆绳指向四点
  [818,490,957,790,1.04,.89,.42,.87],
  [836,466,836,877,.83,.96,.32,.89],
  [820,465,637,798,.61,.96,.25,.77],
  'aligned', // 芒种 已完成调色和轴心定位的全高清麦田
  [835,470,400,470,1.16,.99,.26,.93],
  [856,484,520,350,1.06,1,.22,.99], // 小暑 竹节、虫尾与十点方向
  [843,593,695,287,1.12,.86,.37,.74],
  [837,514,840,200,.96,1,.24,.93], // 立秋 首版芦苇，推进后仍保留完整穗尖
  [810,470,1009,176,1.17,.85,.54,.79],
  [832,473,1160,299,1.04,.96,.34,.88],
  [796,470,1210,470,1.16,1.04,.22,.96],
  [727,439,1078,602,1.19,.84,.47,.80], // 寒露 碎冰之下的枯叶中脉
  [800,428,955,743,1.15,1,.21,.88], // 霜降 枝尖略离轴心，留出一线暗隙
  [836,471,836,832,1.16,1,.18,.94],
  [776,469,562,747,1.27,.90,.35,.90],
  [833,470,416,708,.76,.71,.50,.63], // 大雪 站定的人与脚下断续的雪印
  [836,469,434,470,1.16,1.06,.22,.92],
  [845,502,530,339,1.16,1,.21,.90],
  [839,477,669,218,1.283,1,0,1] // 大寒 枝梢在圆心，梅枝从十一点方向出画
];

// Soft transitions and deterministic texture for the reed and the wheat.
function smooth(lo,hi,x){
  const k=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));
  return k*k*(3-2*k);
}
function hash(x,y){
  let n=Math.imul(x,99371)+Math.imul(y,450713);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/2147483648-1;
}
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=smooth(0,1,x-i),v=smooth(0,1,y-j);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
}

// The clock always uses 1920 x 1080 scene coordinates. Sample the original
// PNG at the center of each UHD pixel, without rasterizing the rotation first.
function register(src,w,h,i) {
  const out=new Float32Array(W*2*H*2*3);
  const rgb=new Float64Array(3);
  if(shots[i]==='aligned'){
    if(w!==W || h!==H)throw Error(names[i]+' requires an aligned '+W+'x'+H+' PNG');
    for(let y=0,n=0;y<2*H;y++)for(let x=0;x<2*W;x++,n+=3){
      sample(src,w,h,x*.5-.25,y*.5-.25,rgb);
      out[n]=rgb[0];out[n+1]=rgb[1];out[n+2]=rgb[2];
    }
    return finish(out,W*2,H*2,i);
  }
  const [cx,cy,ux,uy,scale,gain,vignette,sat]=shots[i];
  const a=i*Math.PI/6-Math.PI/2-Math.atan2(uy-cy,ux-cx);
  const c=Math.cos(a)/scale, s=Math.sin(a)/scale;
  const sx=w/1672,sy=h/941;
  const top=cy-3,bottom=938-cy,left=cx-3,right=1669-cx;
  const knee=(i===2||i===4||i===23) ? .989 : .875;
  for(let y=.25-H/2,n=0;y<H/2;y+=.5){
    const leafLight=.59+.44*Math.exp(-Math.pow(y/66,2));
    for(let x=.25-W/2;x<W/2;x+=.5,n+=3){
      let dx=x*c+y*s,dy=y*c-x*s;
      if(i===20){
        // Keep the standing figure at the pivot. Let the flat snow absorb
        // the change in scale so the alternating footfalls remain visible.
        const k=.594+.406/Math.sqrt(1+(x*x+y*y)/8100);
        const trail=-.8660254*x+.5*y,side=.5*x+.8660254*y;
        // Scale normal to the track independently so that the dragged
        // powder stays a constant width even at the distant end.
        const cross=side*(1.1-k)*smooth(29,126,trail)*(1-smooth(22,138,Math.abs(side)));
        dx=dx*k+cross*(.5*c+.8660254*s);
        dy=dy*k+cross*(.8660254*c-.5*s);
      }
      // Ease the outer background into the window. Scaling both axes
      // together keeps the rope, stalk and other straight radii aligned.
      const m=Math.max(dx/(dx<0?-left:right),dy/(dy<0?-top:bottom));
      if(i===7||i===12){
        // Hold the upper half at true scale. Bend the sampling distance
        // only along the lower straight stalk so it clears the window.
        if(i===7 && dy>245){
          const z=(dy-245)/(bottom-245);
          const k=(245+(bottom-245)*z/Math.sqrt(1+z*z))/dy;
          dx*=k;dy*=k;
        }
        dx=Math.max(-left,Math.min(right,dx));
        dy=Math.max(-top,Math.min(bottom,dy));
      }else if(m>knee) {
        const z=m-knee;
        const k=(knee+z/Math.sqrt(1+z*z/((1-knee)*(1-knee))))/m;
        dx*=k;dy*=k;
      }
      sample(src,w,h,(cx+dx)*sx-.5,(cy+dy)*sy-.5,rgb);
      let r=rgb[0],g=rgb[1],b=rgb[2];
      const rad=x*x/1123600+y*y/435600;
      let light=gain*(1-vignette*Math.min(1.2,rad));
      if(i===0) light*=1-.33*Math.exp(-x*x/96000-(y+397)*(y+397)/21100);
      if(i===3){light*=leafLight;r*=.79;b*=1.37}
      if(i===16){
        // The shaded part of the leaf recedes to black above the illuminated ridge.
        const falloff=smooth(-450,155,x+.22*y);
        light*=.41+.64*falloff;
        // Bring out neutral, silvery facets while keeping the warm brown leaf dark.
        const frost=smooth(46,154,b)*(1-smooth(31,85,r-b));
        g+=21*frost;b+=37*frost;
        light*=1+.24*frost;
      }
      if(i===20){
        // Lift the relief of the uneven tracks without outlining the soles.
        const dist=Math.abs(.5*x+.8660254*y);
        const scuff=smooth(13,54,y)*(1-smooth(12,25,dist));
        const shadow=smooth(4,54,218-50*rad-g);
        light*=1-scuff*shadow*.14;
      }
      if(i===7||i===12){
        // Feather only the defocused field. The warm straw and reed keep
        // their fine edges and the local noise has no hard rectangular join.
        const grain=i===7;
        const u=Math.abs(x/scale)/790,v=Math.abs(y/scale)/(y<0?cy:941-cy);
        const edge=smooth(.21,.94,Math.hypot(u,v));
        const bright=smooth(15,45,r-b);
        const keep=bright*(1-smooth(.965,1.005,-y/(cy*scale)));
        const mix=edge*(1-keep);
        const blur=3.3*noise(x/215,y/125)+1.5*noise(x/110,y/69)+.7*noise(x/38,y/37);
        const lightTop=smooth(325,-520,y);
        const base=(grain?11:2.6)+blur*.76;
        r=r*(1-mix)+mix*(base+(grain?3:7)*lightTop);
        g=g*(1-mix)+mix*(base+(grain?3:16)*lightTop);
        b=b*(1-mix)+mix*(base+(grain?-5:26)*lightTop);
      }
      if(i===11){
        // Cool the penumbra, keeping the bright filament golden.
        const cool=Math.max(0,1-r/214);
        r*=1-.27*cool;g*=1-.19*cool;b+=27*cool;
      }
      if(i===12){
        const mist=Math.exp(-x*x/456000-(y+245)*(y+245)/155000);
        r+=27*mist;g+=23*mist;b+=30*mist;
      }
      const grey=(.2126*r+.7152*g+.0722*b)*(1-sat);
      out[n]=(r*sat+grey)*light;
      out[n+1]=(g*sat+grey)*light;
      out[n+2]=(b*sat+grey)*light;
    }
  }
  return finish(out,2*W,2*H,i);
}

async function rebuild(i){
  const name=id(i);
  const pic=await loadImage('assets/source/'+name+'.png');
  const {width:w,height:h}=pic;
  if(w<1600 || Math.abs(w/h-16/9)>.01)throw Error('Check resolution and aspect ratio for '+name);
  const g=createCanvas(w,h).getContext('2d');
  g.drawImage(pic,0,0);
  const bytes=register(g.getImageData(0,0,w,h).data,w,h,i);
  encode(name,'scenes-4k',2*W,2*H,bytes);
  encode(name,'scenes',W,H,half(bytes,2*W,2*H));
  rebuildVariants(i);
}
function encode(name,dir,w,h,bytes){
  // The WebP muxer seeks back to fill the RIFF length after the image payload.
  const temp='build/plate-'+name+'-'+process.pid+'.webp';
  const result=spawnSync(ffmpeg,['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',w+'x'+h,
    '-i','pipe:0','-frames:v','1','-c:v','libwebp','-lossless','1','-compression_level','3',
    '-pix_fmt','bgra',temp],{input:Buffer.from(bytes.buffer),windowsHide:true});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error('WebP '+name+': '+result.stderr);
  const data=fs.readFileSync(temp);
  if(data.readUInt32LE(4)+8!==data.length || data.toString('ascii',12,16)!=='VP8L')throw Error('Invalid lossless WebP '+name);
  fs.renameSync(temp,'assets/'+dir+'/'+name+'.webp');
  console.log(name,names[Number(name)-1],w+'x'+h,Math.round(data.length/1024)+' KiB');
}
async function main(){
  process.chdir(root);makeDir('assets/scenes');makeDir('assets/scenes-4k');makeDir('build');
  const args=process.argv.slice(2),list=args.length?args.map(n=>Number(n)-1):shots.map((_,i)=>i);
  if(list.some(i=>!Number.isInteger(i)||!shots[i])) throw Error('Use scene numbers from 1 to 24');
  for(const i of list)await rebuild(i);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={shots,register};
