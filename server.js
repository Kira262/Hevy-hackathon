import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {readPage} from './hevy.js'
const port=Number(process.env.PORT||4173)
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'")
 if(req.method!=='GET'||!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)){res.writeHead(403);return res.end()}
 const page=req.url.match(/^\/api\/routines\?page=([1-9]\d{0,4})$/)
 if(page){
 res.setHeader('Content-Type','application/json')
 try{return res.end(JSON.stringify(await readPage(page[1],process.env.HEVY_API_KEY)))}
 catch{return res.end(JSON.stringify({error:'Could not read Hevy routines. Check your connection and retry.'}))}
 }
 const file=req.url==='/'?'index.html':req.url.slice(1)
 if(!['index.html','style.css','app.js','model.js','art.js'].includes(file)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',(file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html')+'; charset=utf-8')
 res.end(await readFile(new URL(file,import.meta.url)))
}).listen(port,'127.0.0.1',()=>console.log('Setshift at http://127.0.0.1:'+port))
