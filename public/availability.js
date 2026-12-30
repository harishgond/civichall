export function occupied(row,slot){
 return row.slot==='Full Day'||slot==='Full Day'||row.slot===slot;
}

export function availabilityLabel(rows,slot){
 if(rows===null)return 'Unknown';
 if(slot==='Full Day'){
  const morning=rows.find(r=>occupied(r,'Morning'));
  const evening=rows.find(r=>occupied(r,'Evening'));
  if(!morning&&!evening)return 'Available';
  if(morning&&evening)return morning.status==='Maintenance'&&evening.status==='Maintenance'?'Maintenance':'Full';
  return 'Unavailable';
 }
 const row=rows.find(r=>occupied(r,slot));
 return row?(row.status==='Maintenance'?'Maintenance':'Full'):'Available';
}
