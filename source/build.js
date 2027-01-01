'use strict'
const fs=require('node:fs'),path=require('node:path')
const asar=require('@electron/asar'), rcedit=require('rcedit')
async function build(){
  if(process.platform!=='win32' || process.arch!=='x64')throw Error('Use Windows x64')
  const src=path.join(__dirname,'app')
  const dst=path.join(__dirname,'..','Vela-0.3.2')
  const exe=path.join(dst,'Vela.exe')
  const dist=path.dirname(require('electron'))
  fs.mkdirSync(dst,{recursive:true})
  for(const name of fs.readdirSync(dist)){
    if(name==='resources')continue
    fs.cpSync(path.join(dist,name),name==='electron.exe'?exe:path.join(dst,name),{recursive:true})
  }
  fs.mkdirSync(path.join(dst,'resources'),{recursive:true})
  await asar.createPackage(src,path.join(dst,'resources','app.asar'))
  await rcedit(exe,{icon:path.join(src,'vela.ico'),'file-version':'0.3.2','product-version':'0.3.2',
    'version-string':{FileDescription:'Vela Browser',ProductName:'Vela',InternalName:'Vela',OriginalFilename:'Vela.exe',CompanyName:'Vela'}})
  console.log(exe)
}
build().catch(e=>{console.error(e);process.exitCode=1})
