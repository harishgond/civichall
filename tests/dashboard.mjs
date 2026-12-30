import {availabilityLabel} from '../public/availability.js';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'civichall-dashboard-'));
const port=33000+Math.floor(Math.random()*10000);
const child=spawn(process.execPath,['server.js'],{
 cwd:process.cwd(),stdio:'ignore',
 env:{...process.env,DATABASE_URL:'',DB_PATH:join(dir,'test.db'),PORT:String(port),ADMIN_TOKEN:'test-only'}
});
const base='http://localhost:'+port;
const day=new Date(Date.now()+30*86400000).toISOString().slice(0,10);
async function call(path,body,admin=false){
 const r=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(admin?{Authorization:'Bearer test-only'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,data:await r.json()};
}
try{
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/halls')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
 assert(ready,'Server must start');
for(let i=1;i<=7;i++){
  const photo=await fetch(base+'/photos/venue-'+i+'.jpg');
  assert.equal(photo.status,200);
  assert.equal(photo.headers.get('content-type'),'image/jpeg');
  const bytes=new Uint8Array(await photo.arrayBuffer());
  assert.equal(bytes[0],255);assert.equal(bytes[1],216);
 }
 const venues=await call('halls');assert.equal(venues.data.length,7);assert.equal(venues.data.filter(h=>h.sample).length,3);
 const block=await call('admin/blocks',{hall:'1',day,slot:'Morning',reason:'Maintenance'},true);
 assert.equal(block.status,201);
 const range=await call('availability-range?start='+day+'&end='+day);
 assert(range.data.some(r=>r.hall==='1'&&r.status==='Maintenance'));
 const details={hall:'1',day,slot:'Morning',event:'Dashboard test',email:'test@example.test',phone:'+91 9876543210'};
 assert.equal((await call('book',details)).status,409);
 const booking=await call('book',{...details,slot:'Evening'});
 assert.equal(booking.status,201);
 const before=await call('track',{id:booking.data.reference});assert.equal(before.data.status,'Pending');
 assert(!('email' in before.data));assert(!('phone' in before.data));
 const adminBooking=(await call('admin',null,true)).data.find(r=>r.id===booking.data.id);
 assert.equal(adminBooking.email,details.email);assert.equal(adminBooking.phone,details.phone);
 assert.match(booking.data.reference,/^CH-[0-9A-F]{8}$/);
 const approval=await call('admin/status',{id:booking.data.id,status:'Approved'},true);assert.equal(approval.status,200);assert.equal(approval.data.status,'Approved');
 const tracked=await call('track',{id:booking.data.reference.toLowerCase()});
 assert.equal(tracked.data.status,'Approved');
 assert.equal((await call('admin/unblock',{id:block.data.id},true)).status,200);
 const after=await call('availability?hall=1&day='+day);
 assert(!after.data.some(r=>r.status==='Maintenance'));
 assert(after.data.some(r=>r.status==='Approved'&&r.slot==='Evening'));
 assert.equal((await call('admin/delete-booking',{id:booking.data.id},true)).status,409);
 const completed=await call('admin/status',{id:booking.data.id,status:'Completed'},true);
 assert.equal(completed.status,200);assert.equal(completed.data.status,'Completed');
 assert.equal((await call('track',{id:booking.data.reference,email:details.email})).data.status,'Completed');
 assert.equal((await call('admin/delete-booking',{id:booking.data.id},true)).status,200);
 assert.equal((await call('track',{id:booking.data.reference,email:details.email})).status,404);
 const rejected=await call('book',{...details,slot:'Evening'});
 assert.equal(rejected.status,201);
 assert.equal((await call('admin/status',{id:rejected.data.id,status:'Rejected'},true)).status,200);
 assert.equal((await call('admin/delete-booking',{id:rejected.data.id},true)).status,200);
 assert.equal((await call('track',{id:rejected.data.reference,email:details.email})).status,404);
 assert(!(await call('admin',null,true)).data.some(r=>r.id===booking.data.id||r.id===rejected.data.id));
 const full=await call('book',{...details,slot:'Full Day'});
 assert.equal(full.status,201);
 let fullRows=(await call('availability?hall=1&day='+day)).data;
 for(const slot of ['Morning','Evening','Full Day'])assert.equal(availabilityLabel(fullRows,slot),'Unavailable');
 assert.equal((await call('book',details)).status,409);
 assert.equal((await call('book',{...details,slot:'Evening'})).status,409);
 assert.equal((await call('admin/status',{id:full.data.id,status:'Rejected'},true)).status,200);
 fullRows=(await call('availability?hall=1&day='+day)).data;
 for(const slot of ['Morning','Evening','Full Day'])assert.equal(availabilityLabel(fullRows,slot),'Available');
 assert.equal(availabilityLabel([{slot:'Morning',status:'Approved'}],'Full Day'),'Unavailable');
 assert.equal(availabilityLabel([{slot:'Morning',status:'Approved'},{slot:'Evening',status:'Pending'}],'Full Day'),'Unavailable');
 assert.equal(availabilityLabel([{slot:'Full Day',status:'Maintenance'}],'Morning'),'Maintenance');
 assert.equal(availabilityLabel(null,'Morning'),'Unknown');
 const morning=await call('book',details);
 assert.equal(morning.status,201);
 const evening=await call('book',{...details,slot:'Evening'});
 assert.equal(evening.status,201);
 assert.equal((await call('admin/full-day',{id:morning.data.id},true)).status,409);
 assert.equal((await call('admin/status',{id:evening.data.id,status:'Rejected'},true)).status,200);
 assert.equal((await call('admin/full-day',{id:morning.data.id},true)).status,200);
 const changed=await call('track',{id:morning.data.reference,email:details.email});
 assert.equal(changed.data.slot,'Full Day');
 const changedRows=(await call('availability?hall=1&day='+day)).data;
 for(const slot of ['Morning','Evening'])assert.equal(availabilityLabel(changedRows,slot),'Unavailable');
 assert.equal((await call('book',{...details,slot:'Evening'})).status,409);
 assert.equal(availabilityLabel([{slot:'Full day (Morning + Evening)',status:'Approved'}],'Evening'),'Unavailable');
 assert.equal(availabilityLabel([{slot:'full-day',status:'Pending'}],'Morning'),'Unavailable');
 console.log('Dashboard and full-day availability tests passed.');
}finally{
 child.kill();
 await new Promise(r=>{if(child.exitCode!==null)return r();child.once('exit',r);setTimeout(r,1500).unref()});
 if(dirname(resolve(dir))===resolve(tmpdir())&&basename(dir).startsWith('civichall-dashboard-'))try{rmSync(dir,{recursive:true,force:true})}catch{}
}