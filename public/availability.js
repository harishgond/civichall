export function normalizeSlot(value){
 const text=String(value||'').trim();
 if(/^full[ _-]*day\b/i.test(text))return 'Full Day';
 if(/^morning\b/i.test(text))return 'Morning';
 if(/^evening\b/i.test(text))return 'Evening';
 return text;
}

export function occupied(row,slot){
 const existing=normalizeSlot(row.slot),wanted=normalizeSlot(slot);
 return existing==='Full Day'||wanted==='Full Day'||existing===wanted;
}

export function availabilityLabel(rows,slot){
 if(rows===null)return 'Unknown';
 if(slot==='Full Day'){
  const morning=rows.find(r=>occupied(r,'Morning'));
  const evening=rows.find(r=>occupied(r,'Evening'));
  if(!morning&&!evening)return 'Available';
  if(morning&&evening)return morning.status==='Maintenance'&&evening.status==='Maintenance'?'Maintenance':'Unavailable';
  return 'Unavailable';
 }
 const row=rows.find(r=>occupied(r,slot));
 return row?(row.status==='Maintenance'?'Maintenance':'Unavailable'):'Available';
}
