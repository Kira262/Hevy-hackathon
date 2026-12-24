export const gyms = {hotel:'Hotel Gym', downtown:'Downtown Gym'}
export const gear = {db:'Dumbbells', bench:'Flat bench', rack:'Squat rack', bar:'Barbell', plates:'Weight plates', cable:'Lat pulldown station'}
export const initial = {hotel:['db','bench'], downtown:Object.keys(gear)}
// title, requirements, illustration, reviewed alternative
export const rules = {
 press:['Bench Press (Barbell)', ['bench','rack','bar','plates'],'press','dbpress'],
 squat:['Squat (Barbell)', ['rack','bar','plates'],'rack','goblet'],
 pull:['Lat Pulldown (Cable)', ['cable'],'cable'],
 curl:['Bicep Curl (Dumbbell)', ['db'],'db'],
 hinge:['Romanian Deadlift (Dumbbell)', ['db'],'pair'],
 plank:['Plank', [],'mat'],
 dbpress:['Bench Press (Dumbbell)', ['db','bench'],'press'],
 goblet:['Goblet Squat (Dumbbell)', ['db'],'db']
}
export const sample = {id:'sample', title:'Full Body Strength', rows:['press','squat','pull','curl','hinge','plank'].map((key,i)=>({
 id:String(i),key,title:rules[key][0],target:['4 × 8','4 × 8','3 × 10','3 × 12','3 × 10','3 × 45s'][i], rest:[90,120,60,60,90,45][i], load:['60 kg','80 kg','45 kg','10 kg','20 kg',''][i]
}))}
export function evaluate(row, inventory, accepted=false){
 const missingFor=key=>rules[key]?.[1].filter(item=>!inventory.includes(item))
 const missing=missingFor(row.key)
 const next=rules[row.key]?.[3]
 const option=missing?.length && next && !missingFor(next)?.length && !row.timed ? rules[next][0] : null
 const swapped=Boolean(accepted && option)
 return {...row, missing:swapped?[]:missing, option, swapped, ready:swapped||missing?.length===0,
 name:swapped?option:row.title, load:swapped?'':row.load, icon:rules[swapped?next:row.key]?.[2]||'unknown'}
}
export function details(r){
 return [r.target,r.load,r.rest && r.rest+'s rest',r.group!=null && 'Superset '+r.group].filter(Boolean).join(' · ')
}
export function summary(rows){
 return rows.map((r,i)=> (i+1)+'. '+(r.swapped?r.title+' → ':'')+r.name+' — '+details(r)+
 (r.swapped?' · Choose new load':r.ready?'':r.missing?' · Missing: '+r.missing.map(k=>gear[k]).join(', '):' · Needs review')).join('\n')
}
