import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'civichall-live-'));
const port=32987;
const child=spawn(process.execPath,['server.js'],{cwd:process.cwd(),env:{...process.env,DATABASE_URL:'',DB_PATH:join(dir,'test.db'),PORT:String(port)},stdio:'ignore'});
const abort=new AbortController();
const timeout=setTimeout(()=>abort.abort(),12000);
try {
 const base='http://localhost:'+port;
 let ready=false;
 for(let i=0;i<80;i++){try{const r=await fetch(base+'/api/halls');if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 if(!ready)throw Error('Server did not start');
 const stream=await fetch(base+'/api/live-updates',{signal:abort.signal});
 if(!stream.ok)throw Error('Stream failed');
 const reader=stream.body.getReader(),decoder=new TextDecoder();
 let first=decoder.decode((await reader.read()).value);
 console.log('Subscriber initial:',first.trim());
 const day=new Date(Date.now()+86400000*30).toISOString().slice(0,10);
 const response=await fetch(base+'/api/book',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hall:'1',day,slot:'Morning',event:'Live test',email:'test@example.test'})});
 console.log('Insert HTTP status:',response.status);
 if(response.status!==201)throw Error('Insert failed');
 let received='';
 while(!received.includes('Pending')){const chunk=await reader.read();if(chunk.done)break;received+=decoder.decode(chunk.value)}
 console.log('Subscriber received:',received.trim());
 if(!received.includes('Pending'))throw Error('Update not received');
 await reader.cancel();
} finally {clearTimeout(timeout);abort.abort();child.kill();setTimeout(()=>{try{rmSync(dir,{recursive:true,force:true})}catch{}},500).unref()}
