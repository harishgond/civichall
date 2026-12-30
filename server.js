import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
const db=new DatabaseSync(process.env.DB_PATH || 'civichall.db');
db.exec('CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,hall TEXT,day TEXT,slot TEXT,event TEXT,email TEXT,status TEXT); CREATE TABLE IF NOT EXISTS slots(hall TEXT,day TEXT,slot TEXT,id TEXT,PRIMARY KEY(hall,day,slot))');
const halls=[['V.V. Pura Cultural Auditorium','V.V. Puram',650,28000,'Stage audio · Central AC · Green rooms'],['BIT Alumni Seminar Hall','K.R. Road',240,12500,'Projector · Wi-Fi · Central AC'],['K.R. Road Grand Banquet Hall','K.R. Road',800,35000,'Kitchen · Parking · Dining hall'],['South End Community Center','Jayanagar',350,15000,'Courtyard · PA system · Ramp']].map(([name,area,capacity,price,features],i)=>({id:String(i+1),name,area,capacity,price,features}));
createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost'),p=u.pathname;
 const send=(n,v)=>{res.writeHead(n,{'Content-Type':'application/json'});res.end(JSON.stringify(v))};
 try{
 if(p==='/api/halls')return send(200,halls);
 if(p==='/api/availability')return send(200,db.prepare('SELECT slot,status FROM bookings WHERE hall=? AND day=? AND status<>?').all(u.searchParams.get('hall'),u.searchParams.get('day'),'Rejected'));
 let b={};if(req.method==='POST'){let s='';for await(const c of req){s+=c;if(s.length>12000)throw Error()}b=JSON.parse(s)}
 if(p==='/api/book' && req.method==='POST'){
 if(!halls.some(h=>h.id===b.hall)||!['Morning','Evening','Full Day'].includes(b.slot)||!/^\d{4}-\d{2}-\d{2}$/.test(b.day)||!Number.isFinite(Date.parse(b.day))||b.day<new Date().toISOString().slice(0,10)||typeof b.event!=='string'||!b.event.trim()||b.event.length>160||typeof b.email!=='string'||!b.email.includes('@')||b.email.length>254)return send(400,{error:'Check booking details'});
 const id=randomUUID();db.exec('BEGIN');try{
 for(const slot of b.slot==='Full Day'?['Morning','Evening']:[b.slot])db.prepare('INSERT INTO slots VALUES(?,?,?,?)').run(b.hall,b.day,slot,id);
 db.prepare('INSERT INTO bookings VALUES(?,?,?,?,?,?,?)').run(id,b.hall,b.day,b.slot,b.event,b.email,'Pending');db.exec('COMMIT');
 }catch{db.exec('ROLLBACK');return send(409,{error:'Slot already reserved'})}
 return send(201,{id,status:'Pending'});
 }
 if(p==='/api/track' && req.method==='POST'){const r=db.prepare('SELECT id,hall,day,slot,event,status FROM bookings WHERE id=? AND email=?').get(String(b.id||''),String(b.email||''));return send(r?200:404,r||{error:'Booking not found'})}
 if(p.startsWith('/api/admin')){
 if(!process.env.ADMIN_TOKEN||req.headers.authorization!=='Bearer '+process.env.ADMIN_TOKEN)return send(403,{error:'Admin token required'});
 if(p==='/api/admin' && req.method==='GET')return send(200,db.prepare('SELECT * FROM bookings ORDER BY day DESC').all());
 if(p==='/api/admin/status' && req.method==='POST'){
 if(!['Approved','Rejected'].includes(b.status))return send(400,{error:'Invalid status'});
 db.exec('BEGIN');try{const r=db.prepare("UPDATE bookings SET status=? WHERE id=? AND status='Pending'").run(b.status,String(b.id));if(!r.changes){db.exec('ROLLBACK');return send(409,{error:'Not pending'})}if(b.status==='Rejected')db.prepare('DELETE FROM slots WHERE id=?').run(b.id);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return send(200,{ok:true})}
 }
 if(p.startsWith('/api/'))return send(404,{error:'Not found'});
 const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/team.js':'team.js'};
 if(!files[p]||req.method!=='GET')return send(404,{error:'Not found'});
 const f=files[p];res.writeHead(200,{'Content-Type':f.endsWith('html')?'text/html':f.endsWith('css')?'text/css':'text/javascript'});res.end(readFileSync(new URL('./public/'+f,import.meta.url)));
 }catch{send(400,{error:'Invalid request'})}
}).listen(process.env.PORT||3000,()=>console.log('Open http://localhost:'+(process.env.PORT||3000)));
