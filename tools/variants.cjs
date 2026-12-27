// Derive lightweight display assets from the registered 1080p scene.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {root,makeDir,ffmpeg,id}=require('./config.cjs');

function rebuildVariants(i){
  if(!Number.isInteger(i)||i<0||i>=24)throw Error('Use scene numbers from 1 to 24');
  const name=id(i),input=path.join(root,'assets','scenes',name+'.webp');
  makeDir('build');
  for(const [dir,w,h,quality] of [['scenes-preview',960,540,62],['scenes-blur',480,270,56]]){
    makeDir('assets/'+dir);
    const temporary=path.join(root,'build',dir+'-'+name+'-'+process.pid+'.webp');
    const result=spawnSync(ffmpeg,['-v','error','-y','-i',input,'-vf','scale='+w+':'+h+':flags=lanczos','-frames:v','1','-c:v','libwebp','-lossless','0','-quality',String(quality),temporary],{windowsHide:true});
    if(result.error)throw result.error;
    if(result.status!==0)throw Error(dir+'/'+name+': '+result.stderr);
    const data=fs.readFileSync(temporary);
    if(data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP'||data.readUInt32LE(4)+8!==data.length)throw Error('Invalid WebP '+temporary);
    fs.renameSync(temporary,path.join(root,'assets',dir,name+'.webp'));
    console.log(name,dir,w+'x'+h,Math.round(data.length/1024)+' KiB');
  }
}
if(require.main===module){
  const args=process.argv.slice(2);
  try{for(const i of args.length?args.map(n=>Number(n)-1):Array.from({length:24},(_,i)=>i))rebuildVariants(i);}
  catch(e){console.error(e);process.exitCode=1;}
}
module.exports={rebuildVariants};
