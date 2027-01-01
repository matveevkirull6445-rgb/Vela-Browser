'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {execFileSync}=require('node:child_process'),{gzipSync}=require('node:zlib')
const asar=require('@electron/asar')
const src=path.join(__dirname,'..','app')
const out=path.resolve(process.argv[2])
const app=path.join(out,'app')
const release=path.resolve(__dirname,'..','..','Vela-0.3.2')
const engine=path.dirname(require('electron'))
const hash=v=>crypto.createHash('sha256').update(v).digest('hex')
const gzip=b=>gzipSync(b,{level:9})
const save=(name,b)=>fs.writeFileSync(path.join(out,name),b)
async function build(){
  if(require('electron/package.json').version!=='45.8.3')throw Error('Incorrect runtime')
  fs.mkdirSync(app,{recursive:true})
  fs.cpSync(src,app,{recursive:true,filter:f=>!f.endsWith('.png')})
  // Encode the shipping copy only. All original theme assets remain in app/.
  for(const name of fs.readdirSync(src).filter(n=>n.endsWith('.png'))){
    const from=path.join(src,name),to=path.join(app,name.replace('.png','.webp'))
    if(!fs.existsSync(to)||fs.statSync(from).mtimeMs>fs.statSync(to).mtimeMs)
      execFileSync('magick.exe',[from,'-quality','96','-define','webp:method=5',to])
  }
  for(const f of fs.readdirSync(app).filter(n=>n.endsWith('.css'))){
    fs.writeFileSync(path.join(app,f),fs.readFileSync(path.join(src,f),'utf8').replaceAll('.png','.webp'))
  }
  execFileSync('magick.exe',[path.join(src,'alpine.png'),'-quality','91',path.join(out,'cover.jpg')])
  await asar.createPackage(app,path.join(out,'app.asar'))
  const pkg=fs.readFileSync(path.join(out,'app.asar'))
  save('app.gz',gzip(pkg))
  // Store only changed PE resource ranges for the icon and Windows version metadata.
  const a=fs.readFileSync(path.join(engine,'electron.exe')),b=fs.readFileSync(path.join(release,'Vela.exe'))
  const int=x=>{const n=Buffer.alloc(4);n.writeUInt32LE(x);return n}
  const entries=[int(b.length)]
  let begin=-1,last=-1
  const flush=()=>{entries.push(int(begin),int(last-begin+1),b.subarray(begin,last+1))}
  for(let i=0;i<b.length;i++)if(a[i]!==b[i]){
    if(begin===-1)begin=i
    else if(i-last>64){flush();begin=i}
    last=i
  }
  if(begin!==-1)flush()
  save('brand.gz',gzip(Buffer.concat(entries)))
  const expected=require('electron/checksums.json')['electron-v45.8.3-win32-x64.zip']
  save('Hashes.cs','static class Hashes {public const string Engine="'+expected+'", Exe="'+hash(b)+'", App="'+hash(pkg)+'";}')
  console.log('Vela payload '+pkg.length+' bytes. Engine '+expected)
}
build().catch(e=>{console.error(e);process.exitCode=1})
