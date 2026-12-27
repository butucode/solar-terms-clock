'use strict';

// Lanczos-3 in source pixels. Normalizing each phase preserves constant colors.
function sinc(x){
  return x===0 ? 1 : Math.sin(Math.PI*x)/(Math.PI*x);
}
function filter(count,center,scale){
  const f=Array.from({length:count},(_,k)=>{
    const x=(k-center)/scale;
    return sinc(x)*sinc(2*x*scale/count);
  });
  const sum=f.reduce((a,b)=>a+b,0);
  return f.map(x=>x/sum);
}
const lut=new Float64Array(1025*6);
for(let p=0;p<=1024;p++)lut.set(filter(6,2+p/1024,1),6*p);
const bound=(a,lo,hi)=>Math.max(lo,Math.min(a,hi));

// Confine ringing to the immediate color envelope of each interpolation cell.
// A white stalk on a black background must not acquire a luminous outline.
function limited(src,off,stride,val){
  const a=src[off], b=src[off+4], c=src[off+stride], d=src[off+stride+4];
  return bound(val,Math.min(a,b,c,d)-1,Math.max(a,b,c,d)+1);
}
function sample(src,w,h,x,y,out){
  const u=Math.floor(x), v=Math.floor(y);
  const ax=Math.round((x-u)*1024)*6,ay=Math.round((y-v)*1024)*6;
  const edge=u<2||u>w-4||v<2||v>h-4;
  let r=0,g=0,b=0;
  for(let j=0;j<6;j++){
    const row=w*(edge?bound(v+j-2,0,h-1):v+j-2);
    const wy=lut[ay+j];
    let cr=0,cg=0,cb=0;
    for(let k=0;k<6;k++){
      const o=4*(row+(edge?bound(u+k-2,0,w-1):u+k-2)),wx=lut[ax+k];
      cr+=wx*src[o];cg+=wx*src[o+1];cb+=wx*src[o+2];
    }
    r+=wy*cr;g+=wy*cg;b+=wy*cb;
  }
  const o=4*(bound(v,0,h-2)*w+bound(u,0,w-2));
  out[0]=limited(src,o,w*4,r);
  out[1]=limited(src,o+1,w*4,g);
  out[2]=limited(src,o+2,w*4,b);
}

// Undecimated binomial filters at two scales, with replicated boundaries.
function blur(src,tmp,dst,w,h,d){
  for(let y=0;y<h;y++){
    const row=y*w,end=row+w-1;
    for(let i=row;i<=end;i++){
      tmp[i]=(src[Math.max(row,i-2*d)]+src[Math.min(end,i+2*d)]+
        4*(src[Math.max(row,i-d)]+src[Math.min(end,i+d)])+6*src[i])/16;
    }
  }
  for(let y=0;y<h;y++){
    const a=Math.max(0,y-2*d)*w,b=Math.max(0,y-d)*w,
          c=Math.min(h-1,y+d)*w,e=Math.min(h-1,y+2*d)*w;
    for(let x=0,i=y*w;x<w;x++,i++){
      dst[i]=(tmp[a+x]+tmp[e+x]+4*(tmp[b+x]+tmp[c+x])+6*tmp[i])/16;
    }
  }
}

// Local luminance detail only. Restrict gain on smooth sky, shadows and
// high-contrast silhouettes. No generated textures and no global grade.
function finish(src,w,h,index){
  const count=w*h, out=new Uint8ClampedArray(count*4);
  const y=new Float32Array(count),temp=new Float32Array(count),
        fine=new Float32Array(count),mid=new Float32Array(count);
  for(let i=0,k=0;i<count;i++,k+=3)y[i]=.2126*src[k]+.7152*src[k+1]+.0722*src[k+2];
  blur(y,temp,fine,w,h,1);
  blur(fine,temp,mid,w,h,2);
  const gain=[
    1.00,1.12,.88,1.15,1.06,1.03,1.06,.84, .86,1.00,1.04,.92,
    .86,.84,1.10,1.00,.95,.94,.85,.92,1.05,1.00,.90,1.04
  ][index];
  for(let i=0,k=0,n=0;i<count;i++,k+=3,n+=4){
    const a=y[i]-fine[i],b=fine[i]-mid[i];
    const energy=a*a+.45*b*b;
    const gate=energy/(energy+2.3);
    // Opposite signs are predominantly the shoulders of an edge.
    const detail=.98*a+(a*b<0 ? .09 : .38)*b;
    const limit=Math.max(.01,Math.min(15,y[i]*.27,(255-y[i])*.28));
    let lift=gain*gate*detail/Math.sqrt(1+detail*detail/(limit*limit));
    // A severe step (a twig against snow, for example) is already legible.
    // Fade the sharpening near it, especially on the flat side of the edge.
    if(i>=2*w && i<count-2*w && i%w>=2 && i%w<w-2 && Math.abs(lift)>1){
      const lo=Math.min(y[i-2],y[i+2],y[i-w*2],y[i+w*2]);
      const hi=Math.max(y[i-2],y[i+2],y[i-w*2],y[i+w*2]);
      const contrast=bound((hi-lo-36)/80,0,1);
      const room=Math.max(0,lift>0 ? hi-y[i] : y[i]-lo);
      lift*=1-contrast*(.38+.52/(1+room*.28));
    }
    out[n]=src[k]+lift;out[n+1]=src[k+1]+lift;out[n+2]=src[k+2]+lift;out[n+3]=255;
  }
  return out;
}

// Low-pass at the half-pixel phase before decimation. Avoid softening the
// 1080p version with a second, browser-dependent resizing step.
function half(src,w,h){
  const taps=filter(12,5.5,2),stride=w/2;
  const tmp=new Float32Array(stride*h*3),dst=new Uint8ClampedArray(w*h);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x+=2,i+=3){
    let r=0,g=0,b=0;
    for(let j=0;j<12;j++){
      const off=(y*w+bound(x+j-5,0,w-1))*4;
      r+=src[off]*taps[j];g+=src[off+1]*taps[j];b+=src[off+2]*taps[j];
    }
    tmp[i]=r;tmp[i+1]=g;tmp[i+2]=b;
  }
  for(let y=0,n=0;y<h;y+=2)for(let x=0;x<stride;x++,n+=4){
    let r=0,g=0,b=0;
    for(let j=0;j<12;j++){
      const off=(bound(y+j-5,0,h-1)*stride+x)*3;
      r+=tmp[off]*taps[j];g+=tmp[off+1]*taps[j];b+=tmp[off+2]*taps[j];
    }
    dst[n]=r;dst[n+1]=g;dst[n+2]=b;dst[n+3]=255;
  }
  return dst;
}
module.exports={sample,finish,half};
