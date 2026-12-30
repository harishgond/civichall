import {occupied,availabilityLabel,normalizeSlot} from './availability.js';
import {team} from './team.js';
import {photoCredits} from './photo-credits.js';
const $=id=>document.getElementById(id);
const icons={
 home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
 halls:'<path d="m2 9 10-6 10 6H2Zm2 11h16M3 22h18M6 11v7m6-7v7m6-7v7"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
 ticket:'<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-4V8Z"/><path d="M15 7v3m0 3v2m0 2v2"/>',
 admin:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="14" y="3" width="7" height="8" rx="2"/><rect x="3" y="14" width="8" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
 swap:'<path d="M3 7h16l-4-4m6 14H5l4 4M19 7l-4 4M5 17l4-4"/>',
 people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',
 pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
 left:'<path d="m15 5-7 7 7 7"/>',
 right:'<path d="m9 5 7 7-7 7"/>',
 search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1"/>',
 block:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
 refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5 9a8 8 0 0 1 14-2l1 5M4 12l1 5a8 8 0 0 0 14-2"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',
 chart:'<path d="M3 21h18M6 17v-5m6 5V5m6 12V9"/>'
};
const icon=name=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||icons.home)+'</svg>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=iso(new Date());
const dateLabel=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'—';
const money=n=>'₹'+Number(n).toLocaleString('en-IN');
const slots=['Morning','Evening','Full Day'];
const slotLabel=s=>s==='Full Day'?'Full Day · Morning + Evening':s;
const visitorNav=[['home','Overview','home'],['explore','Explore halls','halls'],['availability','Availability','calendar'],['bookings','My bookings','ticket']];
const adminNav=[['admin','Overview','admin'],['admin/requests','Booking requests','list'],['admin/schedule','Schedule & blocks','calendar']];
const incomingUrl=new URL(location.href);
const trackPrefill={id:incomingUrl.searchParams.get('id')||'',email:incomingUrl.searchParams.get('email')||''};
if(incomingUrl.searchParams.has('id')||incomingUrl.searchParams.has('email')){
 incomingUrl.searchParams.delete('id');incomingUrl.searchParams.delete('email');
 history.replaceState(null,'',incomingUrl.pathname+incomingUrl.search+incomingUrl.hash);
}
const knownLookups=new Map();
let saved=[];
try{saved=JSON.parse(localStorage.getItem('civichall-bookings')||'[]');if(!Array.isArray(saved))saved=[]}catch{saved=[]}
const state={halls:[],view:'home',admin:false,token:'',requests:[],blocks:[],adminError:'',range:[],rangeStart:'',rangeEnd:'',rangeError:'',rangeSeq:0,month:today.slice(0,7)+'-01',day:today,hall:'1',filters:{search:'',capacity:'',day:''},requestFilter:'All',requestHall:'',requestSearch:'',saved,tracked:{},adminLoading:false};
async function api(path,body,token){
 const r=await fetch('/api/'+path,{cache:'no-store',method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(18000)});
 const data=await r.json();
 if(!r.ok)throw Error(data.error||'Request failed');
 return data;
}
let toastTimer;
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4000)}
function persist(){try{localStorage.setItem('civichall-bookings',JSON.stringify(state.saved.slice(0,30)))}catch{}}
function hall(id){return state.halls.find(h=>h.id===id)}
function hallName(id){return hall(id)?.name||'Community hall'}
function badge(label){return '<span class="badge '+esc(label.toLowerCase())+'">'+esc(label)+'</span>'}
function btn(label,action,extra='',kind='secondary',sym=''){return '<button type="button" class="'+kind+'" data-action="'+action+'" '+extra+'>'+(sym?icon(sym):'')+label+'</button>'}
function empty(title,description,sym='list'){return '<div class="empty">'+icon(sym)+'<h3>'+esc(title)+'</h3><p>'+esc(description)+'</p></div>'}
function heading(eyebrow,title,description,actions=''){return '<div class="page-head"><div><span class="eyebrow">'+eyebrow+'</span><h1>'+title+'</h1><p>'+description+'</p></div>'+actions+'</div>'}
function stat(label,value,sym){return '<div class="stat"><span class="stat-icon">'+icon(sym)+'</span><div><b>'+esc(value)+'</b><span>'+esc(label)+'</span></div></div>'}
function notice(){return state.rangeError?'<div class="notice">Availability could not be loaded. '+btn('Retry','retry','','subtle','refresh')+'</div>':''}
function dayRows(id,day){if(!state.rangeStart||day<state.rangeStart||day>state.rangeEnd||state.rangeError)return null;return state.range.filter(r=>r.hall===id&&r.day===day)}
function slotState(id,day,slot){return availabilityLabel(dayRows(id,day),slot)}
function availableCount(id,day){const rows=dayRows(id,day);if(rows===null)return null;return ['Morning','Evening'].filter(s=>!rows.some(r=>occupied(r,s))).length}
function monthEnd(first){const d=new Date(first+'T12:00:00');return iso(new Date(d.getFullYear(),d.getMonth()+1,0))}
function changeMonth(step){const d=new Date(state.month+'T12:00:00');state.month=iso(new Date(d.getFullYear(),d.getMonth()+step,1));loadRange(true)}
function route(){
 const raw=location.hash.slice(1)||'home';
 const legacy={venues:'explore',calendar:'availability',track:'bookings',book:'explore'};
 const v=legacy[raw]||raw;
 const valid=[...visitorNav,...adminNav].map(x=>x[0]);
 state.view=valid.includes(v)?v:'home';state.admin=state.view.startsWith('admin');
 $('sidebar').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');
 render();
 loadRange(true);
 if(state.admin&&state.token)loadAdmin();
 if(state.view==='bookings')refreshKnownBookings();
 if(raw==='book')openBooking(state.hall);
}
function shell(){
 const nav=state.admin?adminNav:visitorNav;
 $('railLabel').textContent=state.admin?'ADMIN WORKSPACE':'VISITOR WORKSPACE';
 $('workspaceName').textContent=state.admin?'Admin workspace':'Visitor workspace';
 $('pageName').textContent=nav.find(x=>x[0]===state.view)?.[1]||'Overview';
 $('navigation').innerHTML=nav.map(([v,label,sym])=>'<a class="nav-link '+(state.view===v?'active':'')+'" href="#'+v+'" '+(state.view===v?'aria-current="page"':'')+'>'+icon(sym)+esc(label)+'</a>').join('');
 $('workspaceSwitch').innerHTML='<a class="workspace-link" href="#'+(state.admin?'home':'admin')+'">'+icon('swap')+(state.admin?'Visitor dashboard':'Admin dashboard')+'</a>';
}
function art(index=0,hero=false){
 const palettes=[['#c8dcb9','#91b483','#3e6a51','#eff3df'],['#c4dce0','#86aeb5','#456b76','#eef4ed'],['#e4cfb4','#bd9773','#805d46','#f5ebd6'],['#d6d4e5','#a8a2c3','#635f83','#f0eaf2'],['#d7dfbf','#a3b380','#586a42','#f1efd8'],['#d5dfe5','#94aebe','#4b6579','#edf3f1'],['#ead0c4','#c49b88','#845f54','#f8e7dc']];
 const p=palettes[index%palettes.length],w=hero?480:360,h=hero?250:140;
 const x=hero?92:78,y=hero?105:58,bw=hero?290:205,bh=hero?105:61;
 let columns='';
 for(let i=0;i<6;i++){const cx=x+19+i*(bw-38)/5;columns+='<path d="M'+cx+' '+(y+20)+'v'+(bh-28)+'" stroke="'+p[3]+'" stroke-width="'+(hero?11:8)+'"/><path d="M'+(cx-5)+' '+(y+20)+'h10m-10 '+(bh-28)+'h10" stroke="'+p[2]+'" stroke-opacity=".5" stroke-width="2"/>'}
 const roof='<path d="M'+(x-14)+' '+(y+12)+'l'+(bw/2+14)+' -'+(hero?50:32)+' '+(bw/2+14)+' '+(hero?50:32)+'Z" fill="'+p[2]+'"/><path d="M'+(x+5)+' '+(y+8)+'l'+(bw/2-5)+' -'+(hero?36:23)+' '+(bw/2-5)+' '+(hero?36:23)+'Z" fill="'+p[0]+'" opacity=".9"/>';
 const trees=[x-39,x-17,x+bw+18,x+bw+38].map((cx,i)=>'<path d="M'+cx+' '+(y+bh+5)+'v-28" stroke="'+p[2]+'" stroke-width="3"/><ellipse cx="'+cx+'" cy="'+(y+bh-26-(i%2)*8)+'" rx="'+(hero?15:10)+'" ry="'+(hero?24:16)+'" fill="'+p[1]+'"/>').join('');
 return '<svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="'+w+'" height="'+h+'" fill="'+p[0]+'"/><circle cx="'+(w-55)+'" cy="30" r="'+(hero?23:15)+'" fill="'+p[3]+'" opacity=".8"/><path d="M0 '+(h-20)+' Q'+(w*.22)+' '+(h-50)+' '+(w*.43)+' '+(h-24)+' T'+w+' '+(h-35)+'V'+h+'H0Z" fill="'+p[1]+'" opacity=".55"/>'+trees+'<rect x="'+x+'" y="'+(y+10)+'" width="'+bw+'" height="'+(bh-10)+'" fill="'+p[2]+'" opacity=".83"/>'+roof+columns+'<path d="M'+(x-8)+' '+(y+bh-5)+'h'+(bw+16)+'v6H'+(x-8)+'zm-8 6h'+(bw+32)+'v6H'+(x-16)+'z" fill="'+p[3]+'"/><path d="M0 '+(h-3)+'H'+w+'" stroke="'+p[2]+'" opacity=".25"/></svg>';
}
function photoCredit(h){const p=photoCredits[Number(h.id)-1];return p?'<details class="photo-credit"><summary>Illustrative photo · Credit</summary><p>'+esc(p.title)+' · '+esc(p.author)+'</p><a href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer">Source</a> · <a href="'+esc(p.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(p.license)+'</a><p>Displayed cropped.</p></details>':''}
function venueCard(h){
 const i=state.halls.indexOf(h),n=availableCount(h.id,state.view==='explore'&&state.filters.day?state.filters.day:today);
 const tags=(h.sample?'<span class="tag">Sample listing</span>':'')+h.features.split(' · ').slice(0,3).map(t=>'<span class="tag">'+esc(t)+'</span>').join('');
 return '<article class="venue-card"><div class="venue-art photo"><img src="/photos/venue-'+esc(h.id)+'.jpg" alt="Illustrative hall interior" loading="lazy"><span>Illustrative photo</span></div><div class="venue-body">'+photoCredit(h)+'<div class="row-between"><span class="meta">'+icon('pin')+esc(h.area)+'</span>'+(n===null?'':badge(n?'Available':'Unavailable'))+'</div><h3>'+esc(h.name)+'</h3><div class="meta">'+icon('people')+'Up to '+esc(h.capacity)+' guests</div><div class="tags">'+tags+'</div><div class="venue-foot"><div class="price">'+money(h.price)+' <small>/ slot</small></div><div class="actions">'+btn('Calendar','calendar','data-hall="'+esc(h.id)+'"','subtle')+btn('Book','book','data-hall="'+esc(h.id)+'"','primary','arrow')+'</div></div></div></article>';
}
function home(){
 const known=!!state.rangeStart&&!state.rangeError;
 const avail=known?state.halls.filter(h=>availableCount(h.id,today)>0).length:'—';
 return heading('VENUESPHERE WORKSPACE','Welcome to VenueSphere','Find a community space and manage your booking in one place.')+
 '<section class="hero-panel"><div class="hero-copy"><span class="eyebrow">BENGALURU COMMUNITY SPACES</span><h1>Find a hall for your next event.</h1><p>Compare venues, check time slots and send a booking request in a few steps.</p><div class="actions"><a class="primary" href="#explore">'+icon('search')+'Explore halls</a><a class="secondary" href="#availability">'+icon('calendar')+'Check dates</a></div></div><div class="hero-art">'+art(0,true)+'</div></section>'+
 '<div class="stats">'+stat('Community halls',state.halls.length,'halls')+stat('Halls available today',avail,'calendar')+stat('Largest capacity',state.halls.length?Math.max(...state.halls.map(h=>h.capacity))+' guests':'—','people')+'</div>'+notice()+
 '<div class="section-head"><div><span class="eyebrow">VENUE DIRECTORY</span><h2>Explore community halls</h2></div><a class="subtle" href="#explore">View all halls '+icon('arrow')+'</a></div><div class="venue-grid">'+state.halls.slice(0,2).map(venueCard).join('')+'</div>';
}
function explore(){
 const f=state.filters;
 const list=state.halls.filter(h=>(!f.search||(h.name+' '+h.area+' '+h.features).toLowerCase().includes(f.search.toLowerCase()))&&h.capacity>=Number(f.capacity||0)&&(!f.day||availableCount(h.id,f.day)>0));
 return heading('VENUE DIRECTORY','Explore halls','Search by location, capacity or available date.')+
 '<form id="exploreFilter" class="filter-panel filters"><label>Search venues<input name="search" placeholder="Hall, location or amenity" value="'+esc(f.search)+'"></label><label>Minimum guests<input name="capacity" type="number" min="0" placeholder="Any capacity" value="'+esc(f.capacity)+'"></label><label>Event date<input name="day" type="date" min="'+today+'" value="'+esc(f.day)+'"></label><button class="primary" type="submit">'+icon('search')+'Search</button>'+btn('Reset','reset-filters','','subtle')+'</form>'+
 notice()+'<div class="section-head"><h2>'+list.length+' venue'+(list.length===1?'':'s')+'</h2><span class="muted">Prices per slot</span></div>'+(list.length?'<div class="venue-grid">'+list.map(venueCard).join('')+'</div>':empty('No matching halls','Try another date or lower the minimum capacity.','search'));
}
function hallOptions(selected,all=false){return (all?'<option value="">All venues</option>':'')+state.halls.map(h=>'<option value="'+esc(h.id)+'" '+(h.id===selected?'selected':'')+'>'+esc(h.name)+'</option>').join('')}
function calendar(){
 const d=new Date(state.month+'T12:00:00'),year=d.getFullYear(),month=d.getMonth(),count=new Date(year,month+1,0).getDate();
 let grid=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>'<div class="weekday">'+x+'</div>').join('');
 for(let i=0;i<d.getDay();i++)grid+='<span></span>';
 for(let i=1;i<=count;i++){
  const day=iso(new Date(year,month,i)),n=availableCount(state.hall,day);
  grid+='<button type="button" class="day '+(day===state.day?'selected':'')+'" data-action="select-day" data-day="'+day+'" '+(!state.admin&&day<today?'disabled':'')+'><b>'+i+'</b><span class="dot '+(n===0?'busy':'')+'">'+(n===null?'—':n===0?'Full':n+'/2 free')+'</span></button>';
 }
 const detail=slots.map(s=>{const v=slotState(state.hall,state.day,s);return '<div class="slot-row"><b>'+esc(slotLabel(s))+'</b>'+badge(v)+'</div>'}).join('');
 const fullDay=dayRows(state.hall,state.day)?.some(r=>normalizeSlot(r.slot)==='Full Day'&&r.status!=='Maintenance');
 const selectedRows=dayRows(state.hall,state.day);
 const morningTaken=selectedRows?.some(r=>occupied(r,'Morning'));
 const eveningTaken=selectedRows?.some(r=>occupied(r,'Evening'));
 const fullDayHint=fullDay?'<p class="form-hint">Full Day booked. Morning and Evening are both unavailable.</p>':morningTaken!==eveningTaken&&(morningTaken||eveningTaken)?'<p class="form-hint">Full Day requires both slots. '+(morningTaken?'Morning':'Evening')+' is already unavailable.</p>':'';

 return '<div class="split"><div class="panel"><label>Venue<select id="calendarHall">'+hallOptions(state.hall)+'</select></label><div class="calendar-head">'+btn('','prev-month','aria-label="Previous month"','icon-btn','left')+'<h3>'+d.toLocaleDateString('en-IN',{month:'long',year:'numeric'})+'</h3>'+btn('','next-month','aria-label="Next month"','icon-btn','right')+'</div><div class="calendar-grid">'+grid+'</div></div><div class="day-panel"><span class="eyebrow">SELECTED DATE</span><h3>'+dateLabel(state.day)+'</h3><p class="muted">'+esc(hallName(state.hall))+'</p><div class="slot-list">' +detail+'</div>'+fullDayHint+'<div class="actions" style="margin-top:15px">'+(state.admin?btn('Block a slot','focus-block','','primary','block'):btn('Request this date','book','data-hall="'+esc(state.hall)+'" data-day="'+esc(state.day)+'"','primary','ticket'))+'</div></div></div>';
}
function availability(){return heading('SLOT CALENDAR','Hall availability','Select a venue and date to see morning, evening and full-day availability.')+notice()+calendar()+'<p class="form-hint" style="margin-top:12px">Pending requests hold their slots. A full-day booking uses both time slots.</p>'}
function bookingSummary(r){return '<article class="request-card"><div class="row-between"><h3>'+esc(r.event||hallName(r.hall))+'</h3>'+badge(r.status||'Pending')+'</div><div class="detail-grid"><span>'+icon('halls')+esc(hallName(r.hall))+'</span><span>'+icon('calendar')+dateLabel(r.day)+'</span><span>'+icon('clock')+esc(slotLabel(r.slot))+'</span></div><p class="form-hint">Booking reference · '+esc(r.reference||r.id)+'</p></article>'}
function savedCards(){
 if(!state.saved.length)return empty('No saved bookings','Requests submitted on this device will appear here. You can also track an existing request.','ticket');
 return '<div class="stack">'+state.saved.map(r=>bookingSummary(state.tracked[r.id]||{...r,status:'Check status'}).replace('</article>','<div class="actions">'+btn('Track status','track-saved','data-id="'+esc(r.id)+'"','secondary','search')+'</div></article>')).join('')+'</div>';
}
function refreshSavedCards(){if($('savedBookings'))$('savedBookings').innerHTML=savedCards()}
function showTracked(r){
 const out=$('trackResult');if(!out)return;
 out.dataset.reference=r.reference||r.id;
 out.innerHTML=bookingSummary(r)+'<p class="form-hint">Status checked just now.</p>';
}
async function lookupBooking(id,email,save=false){
 const r=await api('track',{id,email});
 state.tracked[id]=r;state.tracked[r.id]=r;state.tracked[r.reference||r.id]=r;
 knownLookups.set(id,email);knownLookups.set(r.reference||r.id,email);
 if(save&&!state.saved.some(x=>x.id===r.id||x.id===r.reference||x.id===id)){state.saved.unshift({...r,id:r.reference||r.id});persist()}
 refreshSavedCards();return r;
}
async function refreshKnownBookings(){
 if(state.view!=='bookings'||document.hidden)return;
 const seen=new Set();
 await Promise.allSettled([...knownLookups].map(async ([id,email])=>{
  const key=state.tracked[id]?.reference||state.tracked[id]?.id||id;if(seen.has(key))return;seen.add(key);
  try{const r=await lookupBooking(id,email);const out=$('trackResult');if(out&&(out.dataset.reference===r.reference||out.dataset.reference===r.id))showTracked(r)}catch{}
 }));
}
function bookings(){
 return heading('PERSONAL WORKSPACE','My bookings','Track a request using its short reference and the email used to submit it.',btn('New booking','book','data-hall="'+esc(state.hall)+'"','primary','plus'))+
 '<div class="split"><div><div class="section-head" style="margin-top:0"><h2>Saved on this device</h2></div><div id="savedBookings">'+savedCards()+'</div></div>'+
 '<div class="panel"><span class="eyebrow">LOOKUP</span><h3>Track a booking</h3><div id="trackForm" class="block-form" style="margin-top:14px"><label>Booking reference<input name="id" id="trackId" required placeholder="e.g. CH-1234ABCD" value="'+esc(trackPrefill.id)+'"></label><label>Email address<input name="email" id="trackEmail" type="email" required placeholder="you@example.com" value="'+esc(trackPrefill.email)+'"></label><button class="primary" type="button" id="findBooking">Find booking</button><div id="trackResult" role="status" aria-live="polite"></div></div></div></div>';
}
function bindTrackingForm(){
 const button=$('findBooking'),id=$('trackId'),email=$('trackEmail'),out=$('trackResult');
 if(!button||!id||!email||!out)return;
 const find=async()=>{
  if(button.disabled||!id.reportValidity()||!email.reportValidity())return;
  button.disabled=true;out.textContent='Checking current status…';
  try{showTracked(await lookupBooking(id.value.trim(),email.value.trim(),true));trackPrefill.id='';trackPrefill.email=''}
  catch(err){out.textContent=err.message}
  finally{button.disabled=false}
 };
 button.addEventListener('click',find);
 for(const input of [id,email])input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();find()}});
}
function adminLogin(){
 return heading('ADMIN WORKSPACE','Administration dashboard','Review booking requests and manage hall availability.')+
 '<div class="panel login-panel"><span class="eyebrow">ADMIN ACCESS</span><h3>Open your workspace</h3><p class="muted">Enter the existing admin token to load requests and schedule controls.</p><form id="adminLogin" style="margin-top:15px"><label>Admin token<input name="token" type="password" required autocomplete="current-password"></label><button class="primary">Open dashboard</button><p id="adminLoginError" class="form-message error">'+esc(state.adminError)+'</p></form></div>';
}
function requestCard(r){
 let controls='';
 if(r.status==='Pending')controls=btn('Reject','review','data-id="'+esc(r.id)+'" data-status="Rejected"','secondary danger')+btn('Approve','review','data-id="'+esc(r.id)+'" data-status="Approved"','primary','check');
 if(r.status==='Approved')controls=btn('Mark completed','review','data-id="'+esc(r.id)+'" data-status="Completed"','secondary','check');
 if(['Pending','Approved'].includes(r.status)&&['Morning','Evening'].includes(normalizeSlot(r.slot)))controls+=btn('Change to Full Day','extend-full-day','data-id="'+esc(r.id)+'"','secondary','calendar');
 if(r.status==='Rejected'||r.status==='Completed')controls=btn('Delete booking','delete-booking','data-id="'+esc(r.id)+'"','secondary danger');
 return bookingSummary(r).replace('</article>',(controls?'<div class="actions">'+controls+'</div>':'')+'</article>');
}
function adminOverview(){
 const pending=state.requests.filter(r=>r.status==='Pending'),approved=state.requests.filter(r=>r.status==='Approved');
 return heading('ADMIN WORKSPACE','Administration dashboard','Manage requests and keep the hall schedule up to date.',btn('Refresh','refresh-admin','','secondary','refresh'))+
 '<div class="stats">'+stat('Pending requests',pending.length,'clock')+stat('Approved bookings',approved.length,'check')+stat('Active blocks',state.blocks.length,'block')+'</div>'+
 '<div class="section-head"><div><span class="eyebrow">REVIEW QUEUE</span><h2>Pending requests</h2></div><a href="#admin/requests" class="subtle">All requests '+icon('arrow')+'</a></div>'+
 (pending.length?'<div class="stack">'+pending.slice(0,5).map(requestCard).join('')+'</div>':empty('Queue is clear','New booking requests will appear here for review.','check'))+
 '<div class="section-head"><div><span class="eyebrow">SCHEDULE</span><h2>Manage availability</h2></div><a class="secondary" href="#admin/schedule">'+icon('calendar')+'Open schedule</a></div>';
}
function adminRequests(){
 const statuses=['All','Pending','Approved','Rejected','Completed'];
 const list=state.requests.filter(r=>(state.requestFilter==='All'||r.status===state.requestFilter)&&(!state.requestHall||r.hall===state.requestHall)&&(!state.requestSearch||(r.event+' '+r.id+' '+(r.reference||'')).toLowerCase().includes(state.requestSearch.toLowerCase())));
 return heading('ADMIN WORKSPACE','Booking requests','Filter and review requests from all venues.',btn('Refresh','refresh-admin','','secondary','refresh'))+
 '<div class="tabs">'+statuses.map(x=>btn(x,'request-filter','data-value="'+x+'"','chip-btn '+(state.requestFilter===x?'active':''))).join('')+'</div>'+
 '<form id="requestFilters" class="filter-panel filters"><label>Venue<select name="hall">'+hallOptions(state.requestHall,true)+'</select></label><label>Search event or ID<input name="search" value="'+esc(state.requestSearch)+'" placeholder="Search requests"></label><button class="primary">Apply filters</button></form>'+
 '<div class="section-head"><h2>'+list.length+' request'+(list.length===1?'':'s')+'</h2></div>'+(list.length?'<div class="stack">'+list.map(requestCard).join('')+'</div>':empty('No requests found','Change the filters or refresh the list.'));
}
function adminSchedule(){
 return heading('ADMIN WORKSPACE','Schedule & blocks','Inspect the calendar and reserve slots for maintenance or private events.')+notice()+calendar()+
 '<div class="section-head"><div><span class="eyebrow">AVAILABILITY CONTROL</span><h2>Block a time slot</h2></div></div>'+
 '<div class="split"><div class="panel" id="blockPanel"><form id="blockForm" class="block-form"><label>Venue<select name="hall">'+hallOptions(state.hall)+'</select></label><div class="form-row"><label>Date<input name="day" type="date" min="'+today+'" value="'+esc(state.day>=today?state.day:today)+'" required></label><label>Slot<select name="slot">'+slots.map(s=>'<option value="'+esc(s)+'">'+esc(slotLabel(s))+'</option>').join('')+'</select></label></div><label>Reason<select name="reason"><option>Maintenance</option><option>Private event</option><option>Other</option></select></label><button class="primary">'+icon('block')+'Block slot</button><p id="blockMessage" class="form-message" role="status"></p></form></div>'+
 '<div class="panel"><h3>Scheduled blocks</h3><div class="stack" style="margin-top:12px">'+(state.blocks.length?state.blocks.map(b=>'<div class="slot-row"><div><b>'+esc(hallName(b.hall))+'</b><p class="form-hint">'+dateLabel(b.day)+' · '+esc(b.slot)+' · '+esc(b.reason)+'</p></div>'+btn('Remove','unblock','data-id="'+esc(b.id)+'"','subtle')+'</div>').join(''):empty('No blocks','Blocked slots will appear here.','calendar'))+'</div></div></div>';
}
function render(){
 shell();
 let content=state.admin&&!state.token?adminLogin():state.view==='home'?home():state.view==='explore'?explore():state.view==='availability'?availability():state.view==='bookings'?bookings():state.view==='admin'?adminOverview():state.view==='admin/requests'?adminRequests():adminSchedule();
 $('main').innerHTML=content;
 bindTrackingForm();
 if(state.adminError&&state.token)toast(state.adminError);
}
async function loadRange(force=false){
 let start,end;
 if(state.view==='availability'||state.view==='admin/schedule'){start=state.month;end=monthEnd(start)}
 else if(state.view==='explore'&&state.filters.day){start=end=state.filters.day}
 else{start=end=today}
 if(!force&&state.rangeStart===start&&state.rangeEnd===end&&!state.rangeError)return;
 const seq=++state.rangeSeq;
 try{
  const rows=await api('availability-range?start='+start+'&end='+end);
  if(seq!==state.rangeSeq)return;
  const changed=JSON.stringify(rows)!==JSON.stringify(state.range)||state.rangeStart!==start||state.rangeEnd!==end||!!state.rangeError;
  state.range=rows;state.rangeStart=start;state.rangeEnd=end;state.rangeError='';
  if(changed)render();
 }catch(e){if(seq!==state.rangeSeq)return;state.rangeError=e.message||'Database unavailable';render()}
}
async function loadAdmin(){
 if(!state.token)return;
 try{
  const [requests,blocks]=await Promise.all([api('admin',null,state.token),api('admin/blocks',null,state.token)]);
  state.requests=requests;state.blocks=blocks;state.adminError='';if(state.admin)render();
 }catch(e){state.adminError=e.message;if(state.admin)render()}
}
let bookingCheck=0;
async function checkBookingSlots(){
 const hallId=$('bookingHall').value,day=$('bookingDay').value,seq=++bookingCheck;
 const select=$('bookingSlot'),submit=$('bookingForm').querySelector('[type=submit]');
 submit.disabled=true;
 for(const opt of select.options)opt.disabled=true;
 $('slotHint').textContent='Checking availability…';
 if(!hallId||!day){$('slotHint').textContent='Choose a venue and date.';return}
 try{
  const rows=await api('availability?hall='+encodeURIComponent(hallId)+'&day='+encodeURIComponent(day));
  if(seq!==bookingCheck)return;
  for(const opt of select.options)opt.disabled=rows.some(r=>occupied(r,opt.value));
  if(select.selectedOptions[0]?.disabled)select.value=[...select.options].find(o=>!o.disabled)?.value||'';
  const free=[...select.options].some(o=>!o.disabled);
  submit.disabled=!free;
  $('slotHint').textContent=free?'Available slots can be requested. Pending requests also hold a slot.':'No slots available for this date. Choose another date.';
 }catch(e){if(seq!==bookingCheck)return;$('slotHint').textContent='Availability could not be checked. Try again later.'}
 updateEstimate();
}
function updateEstimate(){
 const h=hall($('bookingHall').value),slot=$('bookingSlot').value;
 $('estimate').textContent=h&&slot?'Estimated hall charge · '+money(h.price*(slot==='Full Day'?2:1)):'Select a time slot for an estimate.';
}
function openBooking(hallId=state.hall,day=state.day){
 if(!state.halls.length){toast('Venue list is not ready yet.');return}
 const form=$('bookingForm');form.reset();
 $('bookingHall').innerHTML=hallOptions(hallId||state.halls[0].id);
 $('bookingDay').min=today;$('bookingDay').value=day&&day>=today?day:today;
 $('bookingMessage').textContent='';$('bookingMessage').classList.remove('error');
 if(!$('bookingDialog').open)$('bookingDialog').showModal();
 checkBookingSlots();
}
$('closeDialog').onclick=()=>$('bookingDialog').close();
$('bookingHall').onchange=checkBookingSlots;
$('bookingDay').onchange=checkBookingSlots;
$('bookingSlot').onchange=updateEstimate;
$('bookingForm').onsubmit=async e=>{
 e.preventDefault();
 const form=e.currentTarget,b=Object.fromEntries(new FormData(form)),submit=form.querySelector('[type=submit]');
 submit.disabled=true;$('bookingMessage').textContent='Submitting request…';
 try{
  const r=await api('book',b);
  const ref=r.reference||r.id;knownLookups.set(ref,b.email);state.tracked[ref]={id:r.id,reference:r.reference,hall:b.hall,day:b.day,slot:b.slot,event:b.event,status:r.status};
  state.saved=[{id:ref,hall:b.hall,day:b.day,slot:b.slot,event:b.event},...state.saved].slice(0,30);persist();
  $('bookingDialog').close();$('confirmedRef').value=r.reference||r.id;$('copyMessage').textContent='';$('confirmationDialog').showModal();loadRange(true);
 }catch(err){$('bookingMessage').textContent=err.message;$('bookingMessage').classList.add('error');await checkBookingSlots()}
};
$('menuToggle').onclick=()=>{
 const open=$('sidebar').classList.toggle('open');
 $('menuToggle').setAttribute('aria-expanded',String(open));
};
document.addEventListener('click',async e=>{
 const link=e.target.closest('a[href^="#"]');
 if(link){$('sidebar').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false')}
 const el=e.target.closest('[data-action]');if(!el)return;
 const action=el.dataset.action;
 try{
  if(action==='book')return openBooking(el.dataset.hall||state.hall,el.dataset.day||state.day);
  if(action==='calendar'){state.hall=el.dataset.hall||state.hall;location.hash='availability';return}
  if(action==='prev-month')return changeMonth(-1);
  if(action==='next-month')return changeMonth(1);
  if(action==='select-day'){state.day=el.dataset.day;render();return}
  if(action==='retry'){loadRange(true);return}
  if(action==='reset-filters'){state.filters={search:'',capacity:'',day:''};render();loadRange(true);return}
  if(action==='request-filter'){state.requestFilter=el.dataset.value;render();return}
  if(action==='refresh-admin'){await loadAdmin();loadRange(true);return}
  if(action==='focus-block'){
   $('blockPanel')?.scrollIntoView({behavior:'smooth',block:'center'});
   const form=$('blockForm');if(form){form.elements.hall.value=state.hall;form.elements.day.value=state.day>=today?state.day:today}
   return;
  }
  if(action==='track-saved'){
   const id=el.dataset.id,email=knownLookups.get(id),form=$('trackForm');
   $('trackId').value=id;form.scrollIntoView({behavior:'smooth',block:'center'});
   if(!email){$('trackEmail').focus();return}
   $('trackEmail').value=email;
   const out=$('trackResult');out.textContent='Checking current status…';
   try{showTracked(await lookupBooking(id,email,true))}catch(err){out.textContent=err.message}
   return;
  }
  if(action==='review'){
   if(el.dataset.status==='Completed'&&!confirm('Mark this event as completed?'))return;
   el.disabled=true;
   await api('admin/status',{id:el.dataset.id,status:el.dataset.status},state.token);
   toast('Request '+el.dataset.status.toLowerCase()+'.');await loadAdmin();loadRange(true);return;
  }
  if(action==='extend-full-day'){
   if(!confirm('Change this booking to Full Day? This reserves both Morning and Evening.'))return;
   el.disabled=true;
   await api('admin/full-day',{id:el.dataset.id},state.token);
   toast('Booking changed to Full Day.');await loadAdmin();loadRange(true);return;
  }
  if(action==='delete-booking'){
   if(!confirm('Permanently delete this booking and its stored details? This cannot be undone.'))return;
   el.disabled=true;
   await api('admin/delete-booking',{id:el.dataset.id},state.token);
   toast('Booking deleted.');await loadAdmin();loadRange(true);return;
  }
  if(action==='unblock'){
   if(!confirm('Remove this block and make its slot available again?'))return;
   el.disabled=true;await api('admin/unblock',{id:el.dataset.id},state.token);
   toast('Block removed.');await loadAdmin();loadRange(true);return;
  }
  if(action==='admin-logout'){
   state.token='';state.requests=[];state.blocks=[];state.adminError='';location.hash='home';route();return;
  }
 }catch(err){el.disabled=false;toast(err.message)}
});
document.addEventListener('change',e=>{
 if(e.target.id==='calendarHall'){state.hall=e.target.value;render()}
});
document.addEventListener('submit',async e=>{
 const form=e.target;
 if(!['exploreFilter','adminLogin','requestFilters','blockForm'].includes(form.id))return;
 e.preventDefault();
 const b=Object.fromEntries(new FormData(form));
 if(form.id==='exploreFilter'){state.filters={search:b.search.trim(),capacity:b.capacity,day:b.day};render();loadRange(true);return}
 if(form.id==='requestFilters'){state.requestHall=b.hall;state.requestSearch=b.search.trim();render();return}
 if(form.id==='adminLogin'){
  const button=form.querySelector('button');button.disabled=true;
  try{
   const [requests,blocks]=await Promise.all([api('admin',null,b.token),api('admin/blocks',null,b.token)]);
   state.token=b.token;state.requests=requests;state.blocks=blocks;state.adminError='';render();toast('Admin workspace opened.');
  }catch(err){$('adminLoginError').textContent=err.message;button.disabled=false}
  return;
 }
 if(form.id==='blockForm'){
  const button=form.querySelector('button');button.disabled=true;
  try{
   await api('admin/blocks',b,state.token);toast('Time slot blocked.');
   await loadAdmin();loadRange(true);
  }catch(err){$('blockMessage').textContent=err.message;$('blockMessage').classList.add('error');button.disabled=false}
  return;
 }

});
function addAdminLogout(){
 if(state.admin&&state.token){
  $('workspaceSwitch').insertAdjacentHTML('beforeend','<button type="button" class="workspace-link logout" data-action="admin-logout">Close admin session</button>');
 }
}
const originalShell=shell;
shell=function(){originalShell();addAdminLogout()};
$('today').innerHTML=icon('calendar')+new Date().toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
window.addEventListener('hashchange',route);
async function start(){
 try{state.halls=await api('halls');state.hall=state.halls[0]?.id||'1';route()}
 catch(err){$('main').innerHTML=empty('Unable to load VenueSphere','Please reload the page to try again.','refresh')}
}
start();
let feed;
function listen(){
 feed=new EventSource('/api/live-updates');
 feed.addEventListener('updates',()=>{
  if(['home','explore','availability','admin/schedule'].includes(state.view)&&!$('bookingDialog').open)loadRange(false);
  if(state.admin&&state.token&&!document.activeElement?.closest('form'))loadAdmin();
  refreshKnownBookings();
 });
}
listen();
setInterval(()=>{
 if(!document.hidden&&!$('bookingDialog').open&&!document.activeElement?.closest('form')){
  if(['home','explore','availability','admin/schedule'].includes(state.view))loadRange(true);
  if(state.admin&&state.token)loadAdmin();
  refreshKnownBookings();
 }
},30000);
window.addEventListener('focus',refreshKnownBookings);

$('closeConfirmation').onclick=()=>$('confirmationDialog').close();
$('viewBookings').onclick=()=>{$('confirmationDialog').close();location.hash='bookings'};
$('copyRef').onclick=async()=>{const field=$('confirmedRef');try{await navigator.clipboard.writeText(field.value);$('copyMessage').textContent='Reference copied.'}catch{field.focus();field.select();$('copyMessage').textContent='Reference selected. Copy it using your device.'}};
