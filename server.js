import {normalizeSlot,occupied} from './public/availability.js';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

function databaseErrorCategory(error){
 const message=String(error?.message||'').toLowerCase();
 if(message.includes('password authentication failed'))return 'database login rejected';
 if(message.includes('does not exist') && message.includes('database'))return 'database name not found';
 if(message.includes('endpoint id')||message.includes('endpoint is not'))return 'Neon endpoint not recognized';
 if(message.includes('permission denied'))return 'database operation not permitted';
 if(message.includes('timeout')||message.includes('timed out')||message.includes('abort'))return 'database request timed out';
 if(message.includes('fetch failed')||message.includes('connect')||message.includes('network'))return 'database connection failed';
 if(message.includes('syntax'))return 'database SQL error';
 return 'unclassified database error';
}
let query, batch;
if(process.env.DATABASE_URL){
  const {neon}=await import('@neondatabase/serverless');
  const sql=neon(process.env.DATABASE_URL);
  const convert=text=>text.split('?').map((part,i)=>(i?'$'+i:'')+part).join('');
  query=(text,args=[])=>sql.query(convert(text),args);
  batch=statements=>sql.transaction(statements.map(([text,args])=>sql.query(convert(text),args)));
}else{
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(process.env.DB_PATH || 'civichall.db');
  const raw=(text,args=[])=>db.prepare(text).all(...args);
  let queue=Promise.resolve();
  const serial=fn=>{const task=queue.then(fn);queue=task.catch(()=>{});return task};
  query=(text,args=[])=>serial(()=>raw(text,args));
  batch=statements=>serial(()=>{
    db.exec('BEGIN');
    try{const rows=statements.map(([text,args])=>raw(text,args));db.exec('COMMIT');return rows}
    catch(e){db.exec('ROLLBACK');throw e}
  });
}
let initialization;
function ensureDatabase(){
 if(!initialization){
  initialization=(async()=>{
await query('CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,hall TEXT,day TEXT,slot TEXT,event TEXT,email TEXT,status TEXT)');
if(process.env.DATABASE_URL)await query('ALTER TABLE bookings ADD COLUMN IF NOT EXISTS phone TEXT');
 else if(!(await query('PRAGMA table_info(bookings)')).some(c=>c.name==='phone'))await query('ALTER TABLE bookings ADD COLUMN phone TEXT');
 await query('CREATE TABLE IF NOT EXISTS booking_refs(reference TEXT PRIMARY KEY,booking_id TEXT NOT NULL UNIQUE)');
await query('CREATE TABLE IF NOT EXISTS slots(hall TEXT,day TEXT,slot TEXT,id TEXT,PRIMARY KEY(hall,day,slot))');
await query('CREATE TABLE IF NOT EXISTS hall_blocks(id TEXT PRIMARY KEY,hall TEXT NOT NULL,day TEXT NOT NULL,slot TEXT NOT NULL,reason TEXT NOT NULL)');
await query('CREATE TABLE IF NOT EXISTS booking_updates(id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL)');
while(true){
 const legacy=await query('SELECT b.id FROM bookings b LEFT JOIN booking_refs r ON r.booking_id=b.id WHERE r.booking_id IS NULL LIMIT 100');
 if(!legacy.length)break;
 await batch(legacy.map(b=>['INSERT INTO booking_refs(reference,booking_id) VALUES(?,?) ON CONFLICT DO NOTHING',['CH-'+randomUUID().replace(/-/g,'').slice(0,8).toUpperCase(),b.id]]));
}
  })().catch(e=>{initialization=undefined;throw e});
 }
 return initialization;
}
function validDay(day){return typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day}
const halls=[['V.V. Pura Cultural Auditorium','V.V. Puram',650,28000,'Stage audio · Central AC · Green rooms'],['BIT Alumni Seminar Hall','K.R. Road',240,12500,'Projector · Wi-Fi · Central AC'],['K.R. Road Grand Banquet Hall','K.R. Road',800,35000,'Kitchen · Parking · Dining hall'],['South End Community Center','Jayanagar',350,15000,'Courtyard · PA system · Ramp'],['Basavanagudi Community Hall','Basavanagudi',420,18000,'Stage · Dining area · Parking'],['Malleshwaram Community Pavilion','Malleshwaram',300,16000,'Courtyard · Central AC · Catering'],['Indiranagar Civic Hall','Indiranagar',500,24000,'Stage audio · Lift access · Green rooms']].map(([name,area,capacity,price,features],i)=>({id:String(i+1),name,area,capacity,price,features,sample:i>=4}));
createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost'),p=u.pathname;
 const send=(n,v)=>{res.writeHead(n,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(v))};
 try {
 if(p==='/api/live-updates' && req.method==='GET'){
  await ensureDatabase();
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
 if(p.startsWith('/api/'))await ensureDatabase();
 if(p==='/api/db-status' && req.method==='GET'){await query('SELECT 1');return send(200,{database:'connected'})}
 if(p==='/api/availability-range' && req.method==='GET'){
  const start=u.searchParams.get('start'),end=u.searchParams.get('end');
  if(!validDay(start)||!validDay(end)||end<start||Date.parse(end)-Date.parse(start)>62*86400000)return send(400,{error:'Choose a date range of up to 63 days'});
  const rows=await query("SELECT hall,day,slot,status FROM bookings WHERE day>=? AND day<=? AND status<>'Rejected' UNION ALL SELECT hall,day,slot,'Maintenance' AS status FROM hall_blocks WHERE day>=? AND day<=?",[start,end,start,end]);
  return send(200,rows.map(r=>({...r,slot:normalizeSlot(r.slot)})));
 }
 if(p==='/api/availability' && req.method==='GET'){
  const rows=await query("SELECT slot,status FROM bookings WHERE hall=? AND day=? AND status<>'Rejected' UNION ALL SELECT slot,'Maintenance' AS status FROM hall_blocks WHERE hall=? AND day=?",[u.searchParams.get('hall'),u.searchParams.get('day'),u.searchParams.get('hall'),u.searchParams.get('day')]);
  return send(200,rows.map(r=>({...r,slot:normalizeSlot(r.slot)})));
 }
 let b={};if(req.method==='POST'){let s='';for await(const c of req){s+=c;if(s.length>12000)throw Error()}b=JSON.parse(s)}
 if(p==='/api/book' && req.method==='POST'){
 if(!halls.some(h=>h.id===b.hall)||!['Morning','Evening','Full Day'].includes(b.slot)||!/^\d{4}-\d{2}-\d{2}$/.test(b.day)||!Number.isFinite(Date.parse(b.day))||b.day<new Date().toISOString().slice(0,10)||typeof b.event!=='string'||!b.event.trim()||b.event.length>160||typeof b.email!=='string'||!b.email.includes('@')||b.email.length>254)return send(400,{error:'Check booking details'});
 if(b.phone!=null&&(typeof b.phone!=='string'||b.phone.length>30||!/^[+0-9 ()-]*$/.test(b.phone)))return send(400,{error:'Check the phone number'});
 const existing=await query("SELECT slot FROM bookings WHERE hall=? AND day=? AND status<>'Rejected' UNION ALL SELECT slot FROM hall_blocks WHERE hall=? AND day=?",[b.hall,b.day,b.hall,b.day]);
 if(existing.some(r=>occupied(r,b.slot)))return send(409,{error:'Slot already reserved'});
 const id=randomUUID();
 let reference;
 for(let attempt=0;attempt<5;attempt++){
  reference='CH-'+randomUUID().replace(/-/g,'').slice(0,8).toUpperCase();
  const statements=[['INSERT INTO booking_refs(reference,booking_id) VALUES(?,?)',[reference,id]]];
  for(const slot of b.slot==='Full Day'?['Morning','Evening']:[b.slot])statements.push(['INSERT INTO slots(hall,day,slot,id) VALUES(?,?,?,?)',[b.hall,b.day,slot,id]]);
  statements.push(['INSERT INTO bookings(id,hall,day,slot,event,email,status,phone) VALUES(?,?,?,?,?,?,?,?)',[id,b.hall,b.day,b.slot,b.event,b.email,'Pending',String(b.phone||'').trim()]]);
  statements.push(['INSERT INTO booking_updates(id,booking_id,status,created_at) VALUES(?,?,?,?)',[randomUUID(),id,'Pending',new Date().toISOString()]]);
  try{await batch(statements);break}
  catch(e){
   if(e.code!=='23505'&&!String(e.message).includes('UNIQUE constraint'))throw e;
   const collision=await query('SELECT reference FROM booking_refs WHERE reference=?',[reference]);
   if(collision.length){if(attempt===4)return send(503,{error:'Please retry the booking'});continue}
   return send(409,{error:'Slot already reserved'});
  }
 }
 return send(201,{id,reference,status:'Pending'});
 }
 if(p==='/api/track' && req.method==='POST'){
  const id=String(b.id||'').trim(),ref=id.toUpperCase().replace(/^CH[- ]?/,'CH-');
  const [r]=await query('SELECT b.id,b.hall,b.day,b.slot,b.event,b.status,r.reference FROM bookings b LEFT JOIN booking_refs r ON r.booking_id=b.id WHERE r.reference=?',[ref]);
  return send(r?200:404,r||{error:'Booking not found'});
 }
 if(p.startsWith('/api/admin')){
 if(!process.env.ADMIN_TOKEN||req.headers.authorization!=='Bearer '+process.env.ADMIN_TOKEN)return send(403,{error:'Admin token required'});
 if(p==='/api/admin/blocks' && req.method==='GET')return send(200,await query('SELECT * FROM hall_blocks ORDER BY day,hall'));
 if(p==='/api/admin/blocks' && req.method==='POST'){
  if(!halls.some(h=>h.id===b.hall)||!validDay(b.day)||b.day<new Date().toISOString().slice(0,10)||!['Morning','Evening','Full Day'].includes(b.slot)||!['Maintenance','Private event','Other'].includes(b.reason))return send(400,{error:'Check the block details'});
  const id=randomUUID(),statements=[['INSERT INTO hall_blocks(id,hall,day,slot,reason) VALUES(?,?,?,?,?)',[id,b.hall,b.day,b.slot,b.reason]]];
  for(const slot of b.slot==='Full Day'?['Morning','Evening']:[b.slot])statements.push(['INSERT INTO slots(hall,day,slot,id) VALUES(?,?,?,?)',[b.hall,b.day,slot,id]]);
  statements.push(['INSERT INTO booking_updates(id,booking_id,status,created_at) VALUES(?,?,?,?)',[randomUUID(),id,'Blocked',new Date().toISOString()]]);
  try{await batch(statements)}catch(e){if(e.code==='23505'||String(e.message).includes('UNIQUE constraint'))return send(409,{error:'This slot is already booked or blocked'});throw e}
  return send(201,{id});
 }
 if(p==='/api/admin/unblock' && req.method==='POST'){
  const id=String(b.id||'');
  const results=await batch([['INSERT INTO booking_updates(id,booking_id,status,created_at) SELECT ?,id,?,? FROM hall_blocks WHERE id=?',[randomUUID(),'Available',new Date().toISOString(),id]],['DELETE FROM slots WHERE id=? AND EXISTS (SELECT 1 FROM hall_blocks WHERE id=?)',[id,id]],['DELETE FROM hall_blocks WHERE id=? RETURNING id',[id]]]);
  return results[2].length?send(200,{ok:true}):send(404,{error:'Block not found'});
 }
 if(p==='/api/admin' && req.method==='GET')return send(200,await query('SELECT b.*,r.reference FROM bookings b LEFT JOIN booking_refs r ON r.booking_id=b.id ORDER BY b.day DESC'));
 if(p==='/api/admin/full-day' && req.method==='POST'){
  const id=String(b.id||'');
  const [booking]=await query("SELECT id,hall,day,slot,status FROM bookings WHERE id=? AND status IN ('Pending','Approved')",[id]);
  if(!booking)return send(409,{error:'Only active bookings can be changed'});
  const current=normalizeSlot(booking.slot);
  if(current==='Full Day')return send(200,{ok:true});
  if(!['Morning','Evening'].includes(current))return send(400,{error:'Unknown booking slot'});
  const others=await query("SELECT slot FROM bookings WHERE hall=? AND day=? AND id<>? AND status<>'Rejected' UNION ALL SELECT slot FROM hall_blocks WHERE hall=? AND day=?",[booking.hall,booking.day,id,booking.hall,booking.day]);
  if(others.length)return send(409,{error:'The other slot is already reserved'});
  const other=current==='Morning'?'Evening':'Morning';
  try{
   const results=await batch([
    ["INSERT INTO slots(hall,day,slot,id) SELECT hall,day,?,id FROM bookings WHERE id=? AND slot=? AND status IN ('Pending','Approved') AND NOT EXISTS (SELECT 1 FROM slots WHERE id=? AND slot=?)",[other,id,booking.slot,id,other]],
    ["UPDATE bookings SET slot='Full Day' WHERE id=? AND slot=? AND status IN ('Pending','Approved') RETURNING id",[id,booking.slot]],
    ["INSERT INTO booking_updates(id,booking_id,status,created_at) SELECT ?,id,status,? FROM bookings WHERE id=? AND slot='Full Day'",[randomUUID(),new Date().toISOString(),id]]
   ]);
   return results[1].length?send(200,{ok:true}):send(409,{error:'Booking has changed'});
  }catch(e){if(e.code==='23505'||String(e.message).includes('UNIQUE constraint'))return send(409,{error:'The other slot is already reserved'});throw e}
 }
 if(p==='/api/admin/delete-booking' && req.method==='POST'){
  const id=String(b.id||'');
  const eligible="EXISTS (SELECT 1 FROM bookings WHERE id=? AND status IN ('Rejected','Completed'))";
  const results=await batch([
   ['DELETE FROM slots WHERE id=? AND '+eligible,[id,id]],
   ['DELETE FROM booking_refs WHERE booking_id=? AND '+eligible,[id,id]],
   ['DELETE FROM booking_updates WHERE booking_id=? AND '+eligible,[id,id]],
   ["DELETE FROM bookings WHERE id=? AND status IN ('Rejected','Completed') RETURNING id",[id]]
  ]);
  return results[3].length?send(200,{ok:true}):send(409,{error:'Only rejected or completed bookings can be deleted'});
 }
 if(p==='/api/admin/status' && req.method==='POST'){
 if(!['Approved','Rejected','Completed'].includes(b.status))return send(400,{error:'Invalid status'});
 const id=String(b.id);
 const previous=b.status==='Completed'?'Approved':'Pending';
 const results=await batch([
 ["INSERT INTO booking_updates(id,booking_id,status,created_at) SELECT ?,id,?,? FROM bookings WHERE id=? AND status=? RETURNING id",[randomUUID(),b.status,new Date().toISOString(),id,previous]],
 ["UPDATE bookings SET status=? WHERE id=? AND status=? RETURNING id,status",[b.status,id,previous]],
 ["DELETE FROM slots WHERE id=? AND ?='Rejected' AND EXISTS (SELECT 1 FROM bookings WHERE id=? AND status='Rejected')",[id,b.status,id]]
 ]);
 const changed=results[1].length>0;
 return changed?send(200,{ok:true,status:results[1][0].status}):send(409,{error:'Booking status has changed'});
 }
 }
 if(p.startsWith('/api/'))return send(404,{error:'Not found'});
 const files={'/':'index.html','/app.js':'app.js','/availability.js':'availability.js','/style.css':'style.css','/team.js':'team.js','/photo-credits.js':'photo-credits.js'};
 for(let i=1;i<=7;i++)files['/photos/venue-'+i+'.jpg']='photos/venue-'+i+'.jpg';
 if(!files[p]||req.method!=='GET')return send(404,{error:'Not found'});
 const f=files[p];res.writeHead(200,{'Content-Type':f.endsWith('html')?'text/html':f.endsWith('css')?'text/css':f.endsWith('jpg')?'image/jpeg':'text/javascript'});res.end(readFileSync(new URL('./public/'+f,import.meta.url)));
 }catch(e){console.error('Database or request failed:',databaseErrorCategory(e), /^[0-9A-Z]{5}$/.test(String(e.code||'')) ? e.code : '');if(!res.headersSent)send(503,{error:'Service temporarily unavailable'})}
}).listen(process.env.PORT||3000,()=>console.log('VenueSphere listening on '+(process.env.PORT||3000)));
