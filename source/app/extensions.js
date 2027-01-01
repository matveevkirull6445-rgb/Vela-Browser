'use strict'
const {app, BrowserWindow,dialog}=require('electron')
const fs=require('original-fs').promises
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {safe}=require('./core')
const store=require('./store')
const {tabTarget,localPage,assetPath}=require('./launcher')
const manifest=async folder=>{
  const file=path.join(folder,'manifest.json')
  const s=await fs.lstat(file)
  if(!s.isFile()||s.size>2000000)throw Error('Укажите папку с manifest.json.')
  const m=JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''))
  if(![2,3].includes(m.manifest_version)||!m.name||!m.version)throw Error('Неизвестный формат расширения.')
  let name=String(m.name)
  const msg=/^__MSG_([\w@]+)__$/.exec(name)
  if(msg){
    for(const lang of ['ru',m.default_locale,'en']){
      if(!lang||!/^[\w-]+$/.test(lang))continue
      try{
        const data=JSON.parse(await fs.readFile(path.join(folder,'_locales',lang,'messages.json'),'utf8'))
        const id=Object.keys(data).find(k=>k.toLowerCase()===msg[1].toLowerCase())
        if(id&&data[id].message){name=String(data[id].message);break}
      }catch{}
    }
  }
  const clean=x=>String(x).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,200)
  const permissions=[...new Set([m.permissions,m.host_permissions,...(m.content_scripts||[]).map(x=>x.matches)].flat().filter(x=>typeof x==='string').map(clean))]
  return {name:clean(name),version:clean(m.version),permissions,key:m.key||'',mv:m.manifest_version}
}
async function dirs(root){
  try{return (await fs.readdir(root,{withFileTypes:true})).filter(x=>x.isDirectory()&&!x.isSymbolicLink()).map(x=>x.name)}
  catch{return []}
}
// Only consult extension package directories after an explicit Import request.
async function scan(){
  const local=process.env.LOCALAPPDATA,roam=app.getPath('appData')
  const sources=[
    ['Chrome',local,'Google/Chrome/User Data'],['Edge',local,'Microsoft/Edge/User Data'],
    ['Brave',local,'BraveSoftware/Brave-Browser/User Data'],['Яндекс',local,'Yandex/YandexBrowser/User Data'],
    ['Vivaldi',local,'Vivaldi/User Data'],['Opera GX',roam,'Opera Software/Opera GX Stable'],
    ['Opera',roam,'Opera Software/Opera Stable']
  ]
  const results=[]
  for(const [browser,base,rel] of sources){
    if(!base)continue
    const root=path.join(base,rel)
    const profiles=(await dirs(root)).filter(k=>/^(Default|Profile \d+)$/.test(k))
    if(browser.startsWith('Opera'))profiles.push('')
    for(const p of profiles){
      const ext=path.join(root,p,'Extensions')
      for(const id of await dirs(ext)){
        if(!/^[a-p]{32}$/.test(id))continue
        const basePath=path.join(ext,id)
        const versions=(await dirs(basePath)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
        for(const v of versions){
          const folder=path.join(basePath,v)
          try{
            const info=await manifest(folder)
            results.push({folder,from:[browser,p].filter(Boolean).join(' · '),...info})
            break
          }catch{}
        }
      }
    }
  }
  return results
}
function pageFor(extension,type){
  const m=extension.manifest
  return localPage(extension,type==='options'?(m.options_ui?.page||m.options_page):
    (m.action?.default_popup||m.browser_action?.default_popup||m.page_action?.default_popup))
}
async function asset(folder,rel,limit,existsOnly=false){
  const file=assetPath(rel)
  if(!file)return
  const dest=path.resolve(folder,file)
  try{
    const real=await fs.realpath(dest)
    if(!real.startsWith(folder+path.sep))return
    const s=await fs.lstat(real)
    if(!s.isFile()||s.size>limit)return
    return existsOnly?true:await fs.readFile(real)
  }catch{}
}
async function toolbar(folder,ext){
  const m=ext.manifest,action=m.action||m.browser_action||m.page_action
  let icon='',target=''
  for(const icons of [action?.default_icon,m.icons]){
    if(!icons)continue
    const rel=typeof icons==='string'?icons:(icons[32]||icons[48]||icons[24]||icons[16]||icons[128])
    const data=await asset(folder,rel,65536)
    if(data?.length>=24&&data.readUInt32BE(0)===0x89504e47&&data.readUInt32BE(16)<=512&&data.readUInt32BE(20)<=512){
      icon='data:image/png;base64,'+data.toString('base64')
      break
    }
  }
  if(!pageFor(ext,'popup')&&m.background){
    const sources=m.background.service_worker?[m.background.service_worker]:m.background.scripts
    for(const src of Array.isArray(sources)?sources.slice(0,5):[]){
      const code=await asset(folder,src,262144)
      const url=localPage(ext,tabTarget(code?.toString('utf8')))
      if(!url)continue
      const rel=new URL(url).pathname
      if(/\.html?$/i.test(rel)&&await asset(folder,rel,16*1024*1024,true)){
        target=url
        break
      }
    }
  }
  return {icon,target}
}
function manager(sites,parent,send,visit,onDisable){
  const root=path.resolve(app.getPath('userData'),'VelaAddons')
  const index=path.join(root,'installed.json')
  const engine=sites.extensions
  const stored=[],windows=new Map()
  let found=null,busy=false,message=''
  const folderFor=uid=>{
    if(!/^[0-9a-f-]{36}$/.test(uid))throw Error('Некорректный идентификатор.')
    const folder=path.resolve(root,uid)
    if(path.dirname(folder)!==root)throw Error('Недопустимый путь.')
    return folder
  }
  async function persist(){
    await fs.writeFile(index+'.tmp',JSON.stringify(stored.map(({uid,name,version,enabled,storeId,pinned})=>({uid,name,version,enabled,storeId,pinned}))))
    await fs.rename(index+'.tmp',index)
  }
  function publish(){
    send('addons',{busy,message,found:found?.map(({name,version,from},i)=>({name,version,from,i}))??null,
      installed:stored.map(({name,version,storeId,ext,error,icon,target,pinned},i)=>({i,name,version,storeId,enabled:!!ext,error,
        icon,pinned:!!pinned,tab:!!(ext&&target),popup:!!(ext&&pageFor(ext,'popup')),options:!!(ext&&pageFor(ext,'options'))}))})
  }
  async function enable(item){
    const folder=folderFor(item.uid)
    const m=await manifest(folder)
    if(m.key&&stored.some(x=>x!==item&&x.ext?.manifest.key===m.key))throw Error('Расширение уже включено.')
    const ext=await engine.loadExtension(folder,{allowFileAccess:false})
    if(item.storeId && item.storeId!==ext.id){engine.removeExtension(ext.id);throw Error('Идентификатор не совпал.')}
    Object.assign(item,await toolbar(folder,ext).catch(()=>({icon:'',target:''})))
    Object.assign(item,{ext,enabled:true,error:'',name:ext.name||m.name,version:ext.version||m.version})
  }
  function disable(item){
    if(item.ext){
      windows.get(item.uid)?.destroy()
      onDisable?.(item.ext.id)
      engine.removeExtension(item.ext.id)
    }
    Object.assign(item,{ext:null,enabled:false,error:''})
  }
  async function install(src,storeId){
    const source=await fs.realpath(src)
    if(source.toLowerCase().includes('.asar') || root.toLowerCase().startsWith(source.toLowerCase()+path.sep))throw Error('Выберите только папку расширения.')
    const info=await manifest(source)
    if(stored.some(x=>x.name===info.name&&x.version===info.version))throw Error('Эта версия уже установлена.')
    const permissions=info.permissions.join(', ')||'Нет заявленных разрешений'
    const result=await dialog.showMessageBox(parent,{type:'question',title:'Расширения Vela',message:'Добавить «'+info.name+'» '+info.version+'?',
      detail:'Источник: '+(storeId?'Chrome Web Store · подписи проверены\n'+storeId:source)+'\n\nРазрешения и сайты:\n'+permissions.slice(0,1600)+(permissions.length>1600?' …':'')+
      '\n\nРасширение может читать и менять данные доступных сайтов. Добавляйте только расширения, которым доверяете. Совместимость с Chrome частичная.',
      buttons:['Отмена','Добавить'],defaultId:0,cancelId:0})
    if(result.response!==1)return
    const item={uid:randomUUID(),name:info.name,version:info.version,storeId}
    const dest=folderFor(item.uid)
    let size=0,count=0
    try{
      await fs.cp(source,dest,{recursive:true,errorOnExist:true,force:false,filter:async file=>{
        if(['_metadata','.git'].includes(path.basename(file)))return false
        const stat=await fs.lstat(file)
        if(stat.isSymbolicLink()||(!stat.isDirectory()&&!stat.isFile()))throw Error('Папка содержит ссылки или специальные файлы.')
        size+=stat.size
        if(++count>25000||size>350*1024*1024)throw Error('Слишком большое расширение.')
        return true
      }})
      const copy=await manifest(dest)
      if(JSON.stringify(info)!==JSON.stringify(copy))throw Error('Содержимое папки изменилось.')
      await enable(item)
      stored.push(item)
      message='Добавлено. Обновите открытые страницы, чтобы применить изменения.'
    }catch(e){
      await fs.rm(dest,{recursive:true,force:true})
      throw e
    }
  }
  async function fromStore(url){
    const id=store.listing(url)
    if(!id)throw Error('Укажите ссылку на страницу расширения в Chrome Web Store.')
    if(stored.some(x=>x.storeId===id))throw Error('Уже установлено в Vela.')
    const pkg=await store.download(id,process.versions.chrome)
    const temp=folderFor(randomUUID())
    await fs.mkdir(temp)
    try{
      await store.unpack(pkg,temp)
      await install(temp,id)
    } finally {await fs.rm(temp,{recursive:true,force:true})}
  }
  function open(item,kind){
    if(!item.ext)return
    const url=pageFor(item.ext,kind)
    if(!url)return
    windows.get(item.uid)?.destroy()
    const popup=kind==='popup'
    const w=new BrowserWindow({parent,title:item.name,width:popup?430:820,height:popup?550:640,
      backgroundColor:'#191a20',autoHideMenuBar:true,webPreferences:{session:sites,contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}})
    windows.set(item.uid,w)
    w.on('closed',()=>windows.delete(item.uid))
    w.webContents.setWindowOpenHandler(({url})=>{if(safe(url))visit(url);return {action:'deny'}})
    for(const evt of ['will-navigate','will-redirect'])w.webContents.on(evt,(event,to)=>{
      const dest=event.url||to
      if(!dest.startsWith('chrome-extension://'+item.ext?.id+'/')){event.preventDefault();if(safe(dest))visit(dest)}
    })
    w.loadURL(url).catch(()=>{message='Не удалось открыть интерфейс расширения.';publish()})
  }
  async function init(){
    await fs.mkdir(root,{recursive:true})
    let data=[]
    try{data=JSON.parse(await fs.readFile(index,'utf8'))}catch{}
    for(const entry of Array.isArray(data)?data:[]){
      if(!entry||!/^[0-9a-f-]{36}$/.test(entry.uid))continue
      const {uid,name,version,enabled,storeId}=entry
      const item={uid,name,version,enabled,storeId,pinned:entry.pinned===true}
      stored.push(item)
      if(enabled)try{await enable(item)}catch{item.error='Не удалось запустить';item.enabled=false}
    }
    publish()
  }
  async function action({op,index:i,url},owner,onVisit){
    if(busy)return
    if(owner){parent=owner;visit=onVisit}
    const item=stored[i]
    if(op==='list'){found=null;message='';publish();return}
    if(op==='launch'||op==='popup'||op==='options'){
      if(!item?.ext)return
      if(op==='launch'&&item.target)return visit(item.target,{id:item.ext.id,name:item.name})
      return open(item,op==='options'||!pageFor(item.ext,'popup')?'options':'popup')
    }
    busy=true;message='';publish()
    try{
      if(op==='store'){found=null;await fromStore(url)}
      if(op==='scan')found=await scan()
      if(op==='folder'){
        const pick=await dialog.showOpenDialog(parent,{title:'Выберите папку с manifest.json',properties:['openDirectory']})
        if(!pick.canceled)await install(pick.filePaths[0])
      }
      if(op==='import'&&found?.[i]){await install(found[i].folder);if(message)found=null}
      if(item){
        if(op==='toggle'){if(item.ext)disable(item);else await enable(item);message='Изменения вступят в силу после обновления страниц.'}
        if(op==='remove'){
          disable(item)
          const target=folderFor(item.uid)
          await fs.rm(target,{recursive:true,force:true})
          stored.splice(i,1)
          message='Удалено из Vela. Источник остался на месте.'
        }
        if(op==='pin'&&item.ext)item.pinned=!item.pinned
      }
      await persist()
    }catch(e){
      message=e.code==='ENOENT'?'Не найден manifest.json. Выберите папку с файлами расширения.':String(e.message).slice(0,350)
    }finally{busy=false;publish()}
  }
  return {init,action,publish}
}
module.exports={manager}
