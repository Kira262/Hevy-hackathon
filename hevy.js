// Only map verified template IDs. Never infer a custom movement from its title.
export const templates = new Map([['79D0BB3A','press'],['D04AC939','squat']])
export function normalize(routine){
 if (!routine.id || !Array.isArray(routine.exercises)) throw Error('Unexpected routine format')
 return {id:String(routine.id),title:routine.title,rows:routine.exercises.map((x,i)=>{
 const sets=x.sets??[]
 const timed=sets.some(s=>s.duration_seconds || s.distance_meters)
 const target=sets.map(s=>[s.type!=='normal'&&s.type,s.reps!=null?s.reps+' reps':s.rep_range?.start!=null?s.rep_range.start+'–'+s.rep_range.end+' reps':null,s.duration_seconds&&s.duration_seconds+'s',s.distance_meters&&s.distance_meters+'m'].filter(Boolean).join(' ')||'Open').join(', ')
 return {id:String(i),template:x.exercise_template_id,key:templates.get(x.exercise_template_id), title:x.title||'Unknown exercise',timed,target:target||'No targets',rest:x.rest_seconds,group:x.superset_id,load:sets.some(s=>s.weight_kg!=null)?sets.map(s=>s.weight_kg??'–').join('/')+' kg':''}
 })}
}
export async function readPage(page,key,request=fetch){
 if(!key) return {error:'Hevy is not configured. Add HEVY_API_KEY to .env and restart the local server.'}
 const res=await request('https://api.hevyapp.com/v1/routines?page='+page+'&pageSize=5',{headers:{'api-key':key},redirect:'error',signal:AbortSignal.timeout(8000)})
 if(!res.ok) return {error:res.status===429?'Hevy rate limit reached. Try again later.':[401,403].includes(res.status)?'Check your Hevy API key.':'Hevy could not load routines.'}
 const data=await res.json()
 return {items:data.routines.map(normalize),more:page<data.page_count}
}
