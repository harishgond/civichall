import {team} from './team.js';
const $=id=>document.getElementById(id);
const api=async(p,b,token)=>{const r=await fetch('/api/'+p,{method:b?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(b?{body:JSON.stringify(b)}:{})});const v=await r.json();if(!r.ok)throw Error(v.error);return v};
const halls=await api('halls');
for(const h of halls)for(const id of ['venue','bookHall'])$(id).add(new Option(h.name,h.id));
function cards(list){$('cards').replaceChildren();for(const h of list){const c=document.createElement('article');c.className='card';c.innerHTML='<div class="art">🏛</div><small>'+h.capacity+' GUESTS</small><h3>'+h.name+'</h3><p>'+h.area+'</p><b>₹'+h.price.toLocaleString('en-IN')+' / slot</b><p>'+h.features+'</p>';const b=document.createElement('button');b.textContent='Book this hall';b.onclick=()=>{$('bookHall').value=h.id;location.hash='book'};c.append(b);$('cards').append(c)}}
cards(halls);
$('filter').onsubmit=async e=>{e.preventDefault();let list=halls.filter(h=>h.capacity>=Number($('capacity').value));if($('filterDay').value){const checks=await Promise.all(list.map(h=>api('availability?hall='+h.id+'&day='+$('filterDay').value)));list=list.filter((h,i)=>checks[i].length<2&&!checks[i].some(x=>x.slot==='Full Day'))}cards(list);location.hash='venues'};
$('filter').onreset=()=>cards(halls);
let date=new Date();date.setDate(1);
function draw(){$('month').textContent=date.toLocaleDateString('en-IN',{month:'long',year:'numeric'});$('grid').replaceChildren();for(let i=0;i<date.getDay();i++)$('grid').append(document.createElement('span'));let n=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();for(let i=1;i<=n;i++){let b=document.createElement('button');b.textContent=i;b.onclick=async()=>{let d=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(i).padStart(2,'0');let rows=await api('availability?hall='+$('venue').value+'&day='+d);$('availability').textContent=d+' · '+['Morning','Evening','Full Day'].map(s=>s+': '+(rows.some(r=>r.slot===s||r.slot==='Full Day'||s==='Full Day')?'Unavailable':'Available')).join(' | ');document.querySelector('[name=day]').value=d};$('grid').append(b)}}
$('prev').onclick=()=>{date.setMonth(date.getMonth()-1);draw()};$('next').onclick=()=>{date.setMonth(date.getMonth()+1);draw()};$('venue').onchange=()=>{$('availability').textContent='Select a date.'};draw();
function submit(id,fn,out){$(id).onsubmit=async e=>{e.preventDefault();try{await fn(Object.fromEntries(new FormData(e.target)))}catch(err){$(out).textContent=err.message}}}
submit('booking',async b=>{let r=await api('book',b);$('result').textContent='Request '+r.status+'. Booking ID: '+r.id;$('tracking').elements.id.value=r.id;$('tracking').elements.email.value=b.email},'result');
submit('tracking',async b=>{$('tracked').textContent=JSON.stringify(await api('track',b))},'tracked');
submit('login',async b=>{const rows=await api('admin',null,b.token);$('requests').replaceChildren();for(const r of rows){let p=document.createElement('p');p.textContent=[r.event,r.day,r.slot,r.status].join(' · ');if(r.status==='Pending')for(const status of ['Approved','Rejected']){let btn=document.createElement('button');btn.textContent=status;btn.onclick=async()=>{try{await api('admin/status',{id:r.id,status},b.token);p.textContent+=' · '+status}catch(e){p.textContent=e.message}};p.append(btn)}$('requests').append(p)}},'requests');
$('team').textContent=team.name+' · '+team.college+' · '+team.members.join(', ');

const liveFeed=new EventSource('/api/live-updates');
liveFeed.addEventListener('updates',e=>{
  const rows=JSON.parse(e.data);
  $('liveState').textContent=rows.length?'Connected · Latest booking changes':'Connected · No booking changes yet';
  $('liveUpdates').replaceChildren(...rows.map(r=>{
    const li=document.createElement('li');
    li.textContent=r.status+' · '+new Date(r.created_at).toLocaleString();
    return li;
  }));
});
liveFeed.onerror=()=>{$('liveState').textContent='Reconnecting to live activity…'};