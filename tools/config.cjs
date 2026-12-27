const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const ffmpeg=process.env.FFMPEG_PATH || 'ffmpeg';
const makeDir=folder=>fs.mkdirSync(path.resolve(root,folder),{recursive:true});
const id=i=>String(i+1).padStart(2,'0');
module.exports={root,ffmpeg,makeDir,id};
