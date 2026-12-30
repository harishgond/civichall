import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

let query, transaction;
if (process.env.DATABASE_URL) {
  const {Pool} = await import('@neondatabase/serverless');
  const pool = new Pool({connectionString:process.env.DATABASE_URL});
  const convert = sql => sql.split('?').map((part,i)=>(i?'$'+i:'')+part).join('');
  query = async (sql,args=[]) => (await pool.query(convert(sql),args)).rows;
  transaction = async fn => {
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      const result=await fn(async (sql,args=[]) => (await client.query(convert(sql),args)).rows);
      await client.query('COMMIT');return result;
    } catch(e) {await client.query('ROLLBACK');throw e} finally {client.release()}
  };
} else {
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(process.env.DB_PATH || 'civichall.db');
  const raw=(sql,args=[])=>db.prepare(sql).all(...args);
  let queue=Promise.resolve();
  const serial=fn=>{const task=queue.then(fn);queue=task.catch(()=>{});return task};
  query=(sql,args=[])=>serial(()=>raw(sql,args));
  transaction=fn=>serial(async()=>{
    db.exec('BEGIN');
    try {const result=await fn(raw);db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
  });
}
await query('CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,hall TEXT,day TEXT,slot TEXT,event TEXT,email TEXT,status TEXT)');
await query('CREATE TABLE IF NOT EXISTS slots(hall TEXT,day TEXT,slot TEXT,id TEXT,PRIMARY KEY(hall,day,slot))');
await query('CREATE TABLE IF NOT EXISTS booking_updates(id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL)');
const halls=[['V.V. Pura Cultural Auditorium','V.V. Puram',650,28000,'Stage audio · Central AC · Green rooms'],['BIT Alumni Seminar Hall','K.R. Road',240,12500,'Projector · Wi-Fi · Central AC'],['K.R. Road Grand Banquet Hall','K.R. Road',800,35000,'Kitchen · Parking · Dining hall'],['South End Community Center','Jayanagar',350,15000,'Courtyard · PA system · Ramp']].map(([name,area,capacity,price,features],i)=>({id:String(i+1),name,area,capacity,price,features}));
createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost'),p=u.pathname;
 const send=(n,v)=>{res.writeHead(n,{'Content-Type':'application/json'});res.end(JSON.stringify(v))};
 try {
 if(p==='/api/live-updates' && req.method==='GET'){
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});
  let last='', closed=false, timer;
  const tick=async()=>{
    if(closed)return;
    try{
      const rows=await query('SELECT id,status,created_at FROM booking_updates ORDER BY created_at DESC,id DESC LIMIT 10');
      if(closed)return;
      const data=JSON.stringify(rows);
      if(data!==last){res.write('event: updates\ndata: '+data+'\n\n');last=data}
      else res.write(': keepalive\n\n');
    }catch{if(!closed)res.write(': retry\n\n')}
    if(!closed)timer=setTimeout(tick,3000);
  };
  res.on('close',()=>{closed=true;clearTimeout(timer)});
  await tick();return;
 }
 if(p==='/api/halls' && req.method==='GET')return send(200,halls);
 if(p==='/api/availability' && req.method==='GET')return send(200,await query('SELECT slot,status FROM bookings WHERE hall=? AND day=? AND status<>?',[u.searchParams.get('hall'),u.searchParams.get('day'),'Rejected']));
 let b={};if(req.method==='POST'){let s='';for await(const c of req){s+=c;if(s.length>12000)throw Error()}b=JSON.parse(s)}
 if(p==='/api/book' && req.method==='POST'){
 if(!halls.some(h=>h.id===b.hall)||!['Morning','Evening','Full Day'].includes(b.slot)||!/^\d{4}-\d{2}-\d{2}$/.test(b.day)||!Number.isFinite(Date.parse(b.day))||b.day<new Date().toISOString().slice(0,10)||typeof b.event!=='string'||!b.event.trim()||b.event.length>160||typeof b.email!=='string'||!b.email.includes('@')||b.email.length>254)return send(400,{error:'Check booking details'});
 const id=randomUUID();
 try {
 await transaction(async q=>{
 for(const slot of b.slot==='Full Day'?['Morning','Evening']:[b.slot])await q('INSERT INTO slots(hall,day,slot,id) VALUES(?,?,?,?)',[b.hall,b.day,slot,id]);
 await q('INSERT INTO bookings(id,hall,day,slot,event,email,status) VALUES(?,?,?,?,?,?,?)',[id,b.hall,b.day,b.slot,b.event,b.email,'Pending']);
 await q('INSERT INTO booking_updates(id,booking_id,status,created_at) VALUES(?,?,?,?)',[randomUUID(),id,'Pending',new Date().toISOString()]);
 });
 } catch(e){if(e.code==='23505'||String(e.message).includes('UNIQUE constraint'))return send(409,{error:'Slot already reserved'});throw e}
 return send(201,{id,status:'Pending'});
 }
 if(p==='/api/track' && req.method==='POST'){const [r]=await query('SELECT id,hall,day,slot,event,status FROM bookings WHERE id=? AND email=?',[String(b.id||''),String(b.email||'')]);return send(r?200:404,r||{error:'Booking not found'})}
 if(p.startsWith('/api/admin')){
 if(!process.env.ADMIN_TOKEN||req.headers.authorization!=='Bearer '+process.env.ADMIN_TOKEN)return send(403,{error:'Admin token required'});
 if(p==='/api/admin' && req.method==='GET')return send(200,await query('SELECT * FROM bookings ORDER BY day DESC'));
 if(p==='/api/admin/status' && req.method==='POST'){
 if(!['Approved','Rejected'].includes(b.status))return send(400,{error:'Invalid status'});
 const changed=await transaction(async q=>{
 const rows=await q("UPDATE bookings SET status=? WHERE id=? AND status='Pending' RETURNING id",[b.status,String(b.id)]);
 if(!rows.length)return false;
 if(b.status==='Rejected')await q('DELETE FROM slots WHERE id=?',[String(b.id)]);
 await q('INSERT INTO booking_updates(id,booking_id,status,created_at) VALUES(?,?,?,?)',[randomUUID(),String(b.id),b.status,new Date().toISOString()]);
 return true;
 });
 return changed?send(200,{ok:true}):send(409,{error:'Not pending'});
 }
 }
 if(p.startsWith('/api/'))return send(404,{error:'Not found'});
 const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/team.js':'team.js'};
 if(!files[p]||req.method!=='GET')return send(404,{error:'Not found'});
 const f=files[p];res.writeHead(200,{'Content-Type':f.endsWith('html')?'text/html':f.endsWith('css')?'text/css':'text/javascript'});res.end(readFileSync(new URL('./public/'+f,import.meta.url)));
 }catch(e){console.error(e.message);send(400,{error:'Unable to process request'})}
}).listen(process.env.PORT||3000,()=>console.log('CivicHall listening on '+(process.env.PORT||3000)));
