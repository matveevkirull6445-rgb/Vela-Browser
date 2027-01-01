const {app,BaseWindow}=require('electron'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert'),os=require('os')
const dir=path.join(os.tmpdir(),'Vela-benchmark-'+Date.now());fs.mkdirSync(dir);app.setPath('userData',dir)
const log=console.log
log('cores='+os.cpus().length)
process.on('uncaughtException',e=>{log(e.stack);app.exit(1)})
process.on('unhandledRejection',e=>{log(e.stack||e);app.exit(1)})
app.on('web-contents-created',(_,wc)=>wc.on('console-message',ev=>{if(!ev.message.includes('Electron Security'))log(ev.message,ev.lineNumber)}))
require('./app/main.js')
const srv=http.createServer((req,res)=>{
 if(req.url.startsWith('/bin')){res.end(Buffer.alloc(500000,80));return}
 res.setHeader('content-type','text/html')
 res.end('<title>Load '+req.url+'</title><h1>Test</h1><script>window.block=new Uint8Array(20*1024*1024).fill(42); window.counter=0;setInterval(()=>{let a=performance.now();while(performance.now()-a<28){counter++}},200)</script>')
})
srv.listen(0,'127.0.0.1')
const delay=n=>new Promise(r=>setTimeout(r,n))
async function run(){
 const win=BaseWindow.getAllWindows()[0]
 if(!win)return setTimeout(run,100)
 const ui=win.contentView.children.at(-1).webContents
 const js=s=>ui.executeJavaScript(s)
 const act=async(a,x)=>{await js('act('+JSON.stringify(a)+','+JSON.stringify(x)+')');await delay(200)}
 const web=()=>win.contentView.children.filter(x=>x.webContents!==ui).map(x=>x.webContents)
 const base='http://127.0.0.1:'+srv.address().port+'/'
 const stats=async(label,seconds=10)=>{
   await delay(2400)
   let initial=app.getAppMetrics()
   let total=x=>x.reduce((s,p)=>s+(p.cpu.cumulativeCPUUsage||0),0)
   let mem=x=>Math.round(x.reduce((s,p)=>s+p.memory.privateBytes,0)/1024)
   const start=performance.now(), before=total(initial)
   await delay(seconds*1000)
   let after=app.getAppMetrics(),ms=performance.now()-start
   log(label,JSON.stringify({sec:ms/1000,cpuSeconds:total(after)-before,mb:mem(after),initial:mem(initial),count:after.length,raw:after.map(p=>[p.pid,p.cpu.cumulativeCPUUsage,p.cpu.percentCPUUsage])}))
 }
 await delay(700)
 for(let n=0;n<4;n++){
   await act(n?'open':'go',base+n);await delay(350)
 }
 await act('new')
 log('st',await js('JSON.stringify(state)'))
 await delay(4000)
 await stats('ordinary')
 await act('game');await delay(650)
 assert.equal(await js('state.frozen'),4)
 assert(web().every(w=>w.isAudioMuted()))
 await stats('game')
 await act('keep',1);await delay(600)
 assert.equal(await js('state.frozen'),3)
 await act('select',1);await delay(450)
 const first=web().find(w=>w.getURL()===base+0)
 log('active',first.getURL(),first.isAudioMuted(),win.contentView.children.at(-1).webContents===first)
 const read=()=>first.executeJavaScript('window.counter')
 let value=await read();await delay(1400);assert(await read()>value)
 await act('limit',1)
 const speed=()=>first.executeJavaScript('fetch("/bin"+Math.random()).then(x=>x.arrayBuffer()).then(x=>x.byteLength)')
 let ts=Date.now();assert.equal(await speed(),500000);log('limited ms',Date.now()-ts);assert(Date.now()-ts>3000)
 await act('limit',0)
 ts=Date.now();assert.equal(await speed(),500000);log('unlimited ms',Date.now()-ts)
 await act('silent');assert(first.isAudioMuted());await act('silent');assert(!first.isAudioMuted())
 await act('keep',1);await act('select',5);await delay(550)
 for(let i=1;i<=4;i++)await act('discard',i)
 log('discarded',await js('JSON.stringify(state)'))
 assert.equal(web().length,0)
 await stats('unloaded',5)
 await act('select',1);await delay(1500)
 log('restored',web()[0].getURL(),await js('JSON.stringify(state)'))
 assert.equal(web()[0].getURL(),base+'0')
 await act('game')
 await act('select',5)
 await act('select',2);await delay(900)
 assert.equal(web().length,2)
 log('PASS')
 win.close()
}
app.whenReady().then(()=>setTimeout(run,300));setTimeout(()=>{log('timeout');app.exit(1)},90000)
