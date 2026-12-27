// Optional local-only HTTP preview. Both HTML entries work without a server.
const http=require('node:http');
const path=require('node:path');
const fs=require('node:fs');
const {root}=require('./config.cjs');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.m4a':'audio/mp4','.wav':'audio/wav','.webp':'image/webp'};
const port=Number(process.env.PORT||4173);
http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  if(name==='/playback'){res.writeHead(302,{Location:'/playback/'}).end();return;}
  const file=name==='/'?'index.html':name==='/playback/'||name==='/playback'?'playback/index.html':name.slice(1);
  if(!/^(index\.html|playback\/index\.html|src\/(clock|layout|main)\.js|src\/dial\.css|playback\/src\/(clock\.js|player\.(css|js))|assets\/(scenes(-4k|-preview|-blur)?\/\d{2}\.webp|mark\.svg|soundtrack\.m4a|switch\.wav))$/.test(file)){
    res.writeHead(404).end();return;
  }
  fs.readFile(path.join(root,file),(err,data)=>{
    if(err){res.writeHead(404).end();return;}
    const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const headers={'Content-Type':types[path.extname(file)],'Accept-Ranges':'bytes'};
    if(range){
      const a=Number(range[1]),b=Math.min(Number(range[2]||data.length-1),data.length-1);
      if(a>b){res.writeHead(416).end();return;}
      headers['Content-Range']='bytes '+a+'-'+b+'/'+data.length;
      data=data.subarray(a,b+1);
    }
    headers['Content-Length']=data.length;
    res.writeHead(range?206:200,headers);res.end(req.method==='HEAD'?undefined:data);
  });
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/ (interactive) /playback/ (playback)'));
