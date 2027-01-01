'use strict'
const {app, BaseWindow, WebContentsView, session, Menu, ipcMain, shell, dialog, clipboard} = require('electron')
const fs=require('node:fs'), path=require('node:path')
const {engines, safe, resolve, shortcuts,gamingLinks,policy,meter}=require('./core')
const themes=require('./themes.json')
app.setName('Vela')
app.enableSandbox()
const topHeight=88
const {listing}=require('./store')
const controllers=new Set()
let addons
const formatOptions={
  zoom:[75,80,90,100,110,125,150,175,200],saver:[0,1,5,15,30,60],
  startup:['new','restore','url'],media:['ask','deny'],location:['ask','deny'],
  spelling:['off','ru-RU','en-US','both']
}
const preview=process.argv.includes('--preview-game')
if(preview)app.setPath('userData',path.join(app.getPath('appData'),'Vela Preview'))
const file=path.join(app.getPath('userData'),'profile.json')
const profile={engine:'google',theme:'alpine',gameTheme:'apex',clock:true,links:true,game:preview,
  zoom:100,saveHistory:true,showHome:true,homeURL:'',startup:'new',previous:[],saver:0,acceleration:true,
  folder:app.getPath('downloads'),askDownload:true,media:'deny',location:'deny',spelling:'off',popupBlock:true,
  freeze:true,quiet:true,limit:0,note:'',shortcuts:[...shortcuts],gamingLinks:[...gamingLinks],stars:[],history:[]}
try {
  const prefs=profile
  const saved=JSON.parse(fs.readFileSync(file,'utf8'))
  for (const k of Object.keys(profile))if(typeof prefs[k]==='boolean'&&typeof saved[k]==='boolean')prefs[k]=saved[k]
  for (const [k,v] of Object.entries(formatOptions))if(v.includes(saved[k]))prefs[k]=saved[k]
  if(safe(saved.homeURL))prefs.homeURL=saved.homeURL
  if(typeof saved.folder==='string'&&path.isAbsolute(saved.folder)&&fs.existsSync(saved.folder))prefs.folder=saved.folder
  if(Array.isArray(saved.previous))prefs.previous=saved.previous.filter(safe).slice(0,40)
  for (const k of ['shortcuts','gamingLinks','stars','history']) if(Array.isArray(saved[k]))
    prefs[k]=saved[k].filter(x=>x && safe(x.url) && typeof x.title==='string')
  if(Object.hasOwn(engines,saved.engine)) prefs.engine=saved.engine
  for(const k of ['theme','gameTheme'])if(Object.hasOwn(themes,saved[k]))prefs[k]=saved[k]
  if([0,1,5,10,25].includes(saved.limit))prefs.limit=saved.limit
  if(typeof saved.note==='string')prefs.note=saved.note.slice(0,12000)
} catch {}
if(preview||process.argv.includes('--game'))profile.game=true
if(!profile.acceleration)app.disableHardwareAcceleration()
function createBrowser(incognito=false,initial=false,incoming=null,point=null){
const prefs=incognito?{...structuredClone(profile),history:[],stars:[],previous:[],note:'',saveHistory:false,startup:'new',spelling:'off',askDownload:true}:profile
const tabs=[], closed=[], downloads=[]
let silent=false, pinned=false, monitoring, overlayName='', alarm, lastStats, prevState='', titleTimer, saverTimer
let reminder={end:0,left:0,done:false}
let win, chrome, sites, current, next=0, popup=false, ready=false, saveTimer, pending=false
let bars=false,manualFull=false,video=null,edgeTimer,geometry=[],dragOver=null
const controller={incognito,send,accept,get caption(){return current?.settings?'Настройки':current?.title||'Новая вкладка'},
  get available(){return ready&&!win.isDestroyed()&&!video},
  place:x=>geometry.filter(m=>m<x).length,
  get win(){return win},owns:wc=>tabs.some(t=>t.view?.webContents===wc),
  foreground:wc=>!!wc&&current?.view?.webContents===wc&&!current.home&&!current.error,
  refresh:()=>{applyPrefs();syncViews();send('prefs',prefs)},
  visit:(url,addon)=>{
    if(!ready||incognito)return
    if(!addon){if(safe(url))newTab(url);return}
    if(!url.startsWith('chrome-extension://'+addon.id+'/')||!sites.extensions.getExtension(addon.id))return
    const active=tabs.find(x=>x.addon?.id===addon.id&&x.url===url&&!x.error)
    if(active)select(active)
    else newTab(url,false,addon)
  },
  disableAddon:id=>{
    for(const t of tabs.filter(t=>t.addon?.id===id)){
      if(tabs.length===1)newTab()
      closeTab(t)
    }
  }}
function broadcast(event,data){
  if(incognito)send(event,data)
  else for(const c of controllers)if(!c.incognito)c.send(event,data)
}
function scheduleSave(){
  if(incognito)return
  clearTimeout(saveTimer)
  saveTimer=setTimeout(save,600)
}
function save(){
  if(incognito)return
  clearTimeout(saveTimer)
  try {
    fs.writeFileSync(file+'.tmp',JSON.stringify(prefs))
    fs.renameSync(file+'.tmp',file)
  } catch { send('notice','Не удалось сохранить профиль') }
}
function changed(){
  scheduleSave()
  const {history,stars,note,...settings}=prefs
  send('prefs',settings)
  if(!incognito)for(const c of controllers)if(c!==controller&&!c.incognito)c.refresh()
  update()
}
function send(event,data){
  if(ready && chrome && !chrome.webContents.isDestroyed()) chrome.webContents.send('update',event,data)
}
function update(){
  if(pending || !ready) return
  pending=true
  setImmediate(()=>{
    pending=false
    if(!ready || !current) return
    const t=current, wc=t.view?.webContents, h=wc?.navigationHistory
    const snapshot={incognito,bars:!immersive()||bars||popup,settings:!!t.settings,storeId:!incognito&&!t.home&&!t.busy&&!t.error&&wc?listing(wc.getURL()):'',
      tabs:tabs.map(x=>({id:x.id,title:x.settings?'Настройки':x.home?'Новая вкладка':x.title,
      site:!!x.view||!!x.unloaded,addon:!!x.addon,unloaded:!!x.unloaded,keep:!!x.keep,pid:x.pid,
      busy:!x.home && x.busy, frozen:x.frozen, sound:x.sound, muted:x.muted})),silent,pinned,
      id:t.id, home:t.home, url:t.settings?'vela://settings':t.home?'':t.url, error:t.error, back:!t.home && (!!h?.canGoBack() || t.fromHome),
      forward:t.home?!!wc:!!h?.canGoForward(), max:win.isMaximized(), full:immersive(),
      frozen:tabs.filter(x=>x.frozen).length, downloading:downloads.some(d=>d.state==='progressing')}
    const signature=JSON.stringify(snapshot)
    if(signature!==prevState){prevState=signature;send('state',snapshot)}
  })
}
function sample(){
  if(!ready||win.isDestroyed())return
  const data=meter(app.getAppMetrics())
  if(!lastStats)data.cpu=null
  lastStats=data
  send('stats',data)
}
function monitor(){
  const needed=ready && prefs.game && !win.isMinimized() &&
    ((current?.home&&!current.settings)||['resources','sleepers'].includes(overlayName))
  if(needed && !monitoring){sample();monitoring=setInterval(sample,2000)}
  else if(!needed && monitoring){clearInterval(monitoring);monitoring=null;lastStats=null}
}
function timer(value){
  clearTimeout(alarm)
  win.flashFrame(false)
  const now=Date.now()
  if(value==='pause')reminder={left:Math.max(0,reminder.end-now),end:0,done:false}
  else if(value==='reset')reminder={end:0,left:0,done:false}
  else {
    const ms=value==='resume'?reminder.left:Math.round(Math.min(240,Math.max(1,Number(value)||30)))*60000
    reminder={end:now+ms,left:0,done:false}
    alarm=setTimeout(()=>{
      if(!ready)return
      reminder={end:0,left:0,done:true}
      win.flashFrame(true)
      send('timer',reminder)
    },ms)
  }
  send('timer',reminder)
}
const {screen}=require('electron')
function immersive(){return manualFull||!!video}
function fullscreen(){
  if(!win||win.isDestroyed())return
  const active=immersive()
  bars=false
  if(win.isFullScreen()!==active)win.setFullScreen(active)
  clearInterval(edgeTimer)
  if(manualFull&&!video)edgeTimer=setInterval(()=>{
    if(!win.isFocused()||popup||dragOver)return
    const y=screen.getCursorScreenPoint().y-win.getContentBounds().y
    if(!bars&&y>=0&&y<4){bars=true;layout()}
    else if(bars&&y>topHeight+12&&(!current?.view||!chrome.webContents.isFocused())){bars=false;layout()}
  },90)
  syncViews(true)
}
function endVideo(){
  const wc=video
  video=null
  if(wc&&!wc.isDestroyed())wc.executeJavaScriptInIsolatedWorld(991,[{code:'document.fullscreenElement && document.exitFullscreen()'}]).catch(()=>{})
  fullscreen()
}
function layout(){
  if(!win || win.isDestroyed() || !chrome || !current) return
  const {width,height}=win.getContentBounds()
  const web=!current.home && !current.error
  const full=immersive(),x=!full&&prefs.game?54:0,y=full?0:topHeight
  chrome.setVisible(!(web&&full&&!bars&&!popup))
  if(web && current.view) current.view.setBounds({x,y,width:Math.max(1,width-x),height:Math.max(1,height-y)})
  // Keep the side rail and the toolbar in one renderer. Only raise it over sites for menus.
  chrome.setBounds({x:0,y:0,width,height:web&&!popup&&!x?topHeight:height})
  const top=web&&x&&!popup?current.view:chrome
  if(top && win.contentView.children.at(-1)!==top)win.contentView.addChildView(top)
  monitor()
  update()
}
// Serialize lifecycle transitions. A rapid tab switch must end in the last requested state.
function power(t){
  if(!t.view) return
  const wc=t.view.webContents
  if(wc.isDestroyed()) return
  const decision=policy(t,t===current,prefs,silent)
  if(!prefs.game&&prefs.saver&&t!==current&&!t.busy&&!t.error&&!t.sound&&!t.keep&&
      Date.now()-t.lastActive>=prefs.saver*60000)decision.sleep=true
  if(t.audioMuted!==decision.muted){wc.setAudioMuted(decision.muted);t.audioMuted=decision.muted}
  t.sleep=decision.sleep
  t.limit=prefs.game?prefs.limit:0
  if(t.transition||(t.sleep===t.frozen && t.limit===(t.applied||0))) return
  t.transition=true
  ;(async()=>{
    try {
      while(!wc.isDestroyed() && (t.sleep!==t.frozen || t.limit!==(t.applied||0))){
        const freeze=t.sleep
        if(!wc.debugger.isAttached()) wc.debugger.attach()
        if(t.limit!==(t.applied||0)){
          const cap=t.limit
          const rule={urlPattern:'',latency:0,downloadThroughput:cap*125000,uploadThroughput:-1}
          if(!t.applied&&cap)await wc.debugger.sendCommand('Network.enable',{maxTotalBufferSize:65536,maxResourceBufferSize:16384})
          await wc.debugger.sendCommand('Network.emulateNetworkConditionsByRule',{offline:false,matchedNetworkConditions:cap?[rule]:[]})
          if(!cap)await wc.debugger.sendCommand('Network.disable')
          if(t.view?.webContents!==wc)return
          t.applied=cap
        }
        if(t.frozen!==freeze){
          await wc.debugger.sendCommand('Page.setWebLifecycleState',{state:freeze?'frozen':'active'})
          if(t.view?.webContents!==wc) return
          t.frozen=freeze
        }
      }
      if(!t.frozen && !t.applied && !wc.isDestroyed() && wc.debugger.isAttached())wc.debugger.detach()
    } catch {
      if(t.view?.webContents!==wc)return
      if(!wc.isDestroyed() && wc.debugger.isAttached()) wc.debugger.detach()
      if(t.frozen && !t.sleep && !wc.isDestroyed()) wc.reload()
      t.frozen=false
      t.applied=0
      if(t.limit)send('notice','Не удалось применить лимит к вкладке')
    } finally { if(t.view?.webContents===wc)t.transition=false; update() }
  })()
}
function syncViews(focus=false){
  for(const t of tabs) if(t.view){
    const show=t===current && !t.home && !t.error
    if(t.show!==show){t.view.setVisible(show);t.show=show}
    power(t)
  }
  layout()
  if(focus) {
    if(current.home || current.error || popup) chrome.webContents.focus()
    else current.view.webContents.focus()
  }
}
function select(t){
  if(!t) return
  if(video&&t!==current)endVideo()
  if(current)current.lastActive=Date.now()
  current=t; popup=false;overlayName=''
  send('dismiss')
  if(t.unloaded){
    const saved=t.unloaded
    t.unloaded=null;t.busy=true
    const wc=createView(t).webContents
    if(saved.entries.length)wc.navigationHistory.restore(saved).catch(()=>{if(t.view?.webContents===wc)navigate(t,t.url)})
    else navigate(t,t.url)
  }
  syncViews(true)
}
function discard(t){
  if(!t?.view || t===current || t.keep || t.busy || t.transition || t.error || !safe(t.url) || t.home)return
  const view=t.view, wc=view.webContents, h=wc.navigationHistory
  t.unloaded={entries:h.getAllEntries(),index:h.getActiveIndex()}
  Object.assign(t,{view:null,frozen:false,sound:false,pid:null,show:false,audioMuted:undefined,applied:0})
  win.contentView.removeChildView(view)
  wc.close()
  update()
  sample()
}
function newTab(url,background=false,addon=null){
  const t={id:++next,addon,title:'Новая вкладка',lastActive:Date.now(),home:true,fromHome:!url,url:'',busy:false,
    error:'',frozen:false,sound:false,muted:false}
  tabs.push(t)
  if(!background || !current) select(t)
  if(url) navigate(t,url)
  return t
}
function closeTab(t){
  if(!t||!tabs.includes(t)) return
  if(video&&t===current)endVideo()
  if(safe(t.url)) {closed.unshift(t.url);closed.length=Math.min(25,closed.length)}
  const i=tabs.indexOf(t)
  tabs.splice(i,1)
  if(t.view){
    win.contentView.removeChildView(t.view)
    t.view.webContents.close()
  }
  if(!tabs.length) {current=null;win.close();if(!win.isDestroyed())newTab();return}
  if(t===current) select(tabs[Math.min(i,tabs.length-1)])
  else update()
}
function bookmark(t){
  if(t.home || t.error || !safe(t.url)) return
  const i=prefs.stars.findIndex(x=>x.url===t.url)
  if(i>=0) prefs.stars.splice(i,1)
  else prefs.stars.unshift({url:t.url,title:t.title})
  broadcast('stars',prefs.stars);scheduleSave()
}
function record(t){
  if(incognito||!prefs.saveHistory||!safe(t.url)||t.error) return
  prefs.history=[{url:t.url,title:t.title,time:Date.now()},...prefs.history.filter(x=>x.url!==t.url)].slice(0,250)
  if(overlayName==='history'||current?.settings||controllers.size>1)broadcast('history',prefs.history)
  scheduleSave()
}
function fail(t,error){
  if(video&&current===t)endVideo()
  if(!tabs.includes(t)) return
  t.error=error; t.busy=false; t.title='Ошибка загрузки'
  syncViews()
}
function canLoad(t,url){
  return t.addon?!incognito&&typeof url==='string'&&url.startsWith('chrome-extension://'+t.addon.id+'/'):safe(url)
}
function dropSite(p){
  const candidates=[...controllers].filter(c=>c.available&&!c.win.isMinimized()).reverse()
  for(const c of [controller,...candidates.filter(o=>o!==controller)]){
    if(!c.available)continue
    const r=c.win.getContentBounds(),x=p.x-r.x,y=p.y-r.y
    if(x>=0&&x<r.width&&y>=-3&&y<=47)return {dest:c,slot:c.place(x)}
  }
  return {}
}
function clearDrag(){
  if(dragOver)dragOver.send('marker',null)
  dragOver=null
}
function moveTab(t,dest,slot,p){
  clearDrag()
  if(!t||!tabs.includes(t)||video||dest&&!dest.available)return
  const index=tabs.indexOf(t)
  if(dest===controller){
    tabs.splice(index,1)
    tabs.splice(slot>index?slot-1:slot,0,t)
    select(t);return
  }
  if(incognito||dest?.incognito){send('notice','Вкладки инкогнито изолированы в своём окне');return}
  if(!dest&&tabs.length===1){
    if(p){if(win.isMaximized())win.unmaximize();win.setPosition(p.x-100,p.y-17)}
    return
  }
  if(t.view){
    t.unbind?.()
    win.contentView.removeChildView(t.view)
  }
  tabs.splice(index,1)
  if(current===t){current=null;if(tabs.length)select(tabs[Math.min(index,tabs.length-1)])}
  else update()
  if(dest)dest.accept(t,slot)
  else createBrowser(false,false,t,p)
  if(!tabs.length){
    if(downloads.some(d=>d.item))newTab()
    else win.close()
  }
}
function accept(t,slot=tabs.length){
  t.id=++next
  tabs.splice(slot,0,t)
  if(t.view){
    win.contentView.addChildView(t.view,0)
    bindView(t,t.view)
    t.show=undefined
  }
  select(t)
  if(ready){if(win.isMinimized())win.restore();win.focus()}
}
function tabMenu(t){
  if(!t)return
  const items=[{label:'Новая вкладка',click:()=>newTab()}]
  if(!incognito){
    items.push({label:'Перенести в новое окно',enabled:tabs.length>1,click:()=>moveTab(t)})
    const others=[...controllers].filter(c=>c!==controller&&!c.incognito&&c.available)
    if(others.length)items.push({label:'Перенести в другое окно',submenu:others.map((c,i)=>({
      label:(i+1)+'. '+c.caption.slice(0,55).replaceAll('&','&&'),click:()=>moveTab(t,c)
    }))})
  }
  items.push({type:'separator'},{label:'Закрыть вкладку',click:()=>closeTab(t)})
  Menu.buildFromTemplate(items).popup({window:win})
}
function createView(t){
  const view=new WebContentsView({webPreferences:{session:sites,sandbox:true,nodeIntegration:false,
    contextIsolation:true,webSecurity:true,backgroundThrottling:true,disableDialogs:true,
    zoomFactor:prefs.zoom/100,spellcheck:prefs.spelling!=='off'}})
  view.setBackgroundColor('#15151d')
  t.view=view
  view.setVisible(false)
  win.contentView.addChildView(view,0)
  bindView(t,view)
  return view
}
function bindView(t,view){
  const wc=view.webContents,remove=[]
  const listen=(name,fn)=>{wc.on(name,fn);remove.push(()=>wc.removeListener(name,fn))}
  t.unbind=()=>{for(const off of remove)off();t.unbind=null}
  keys(wc,listen)
  listen('enter-html-full-screen',()=>{
    if(t!==current||t.home||t.error)return
    video=wc;popup=false;send('dismiss');fullscreen()
  })
  listen('leave-html-full-screen',()=>{if(video===wc){video=null;fullscreen()}})
  listen('will-navigate',()=>{if(video===wc)endVideo()})
  wc.setWindowOpenHandler(({url,disposition})=>{
    if(safe(url) && t===current && !(prefs.popupBlock&&disposition==='new-window')) setImmediate(()=>{if(ready) newTab(url,disposition==='background-tab')})
    return {action:'deny'}
  })
  for(const name of ['will-navigate','will-redirect']) listen(name,(event,url)=>{
    if(event.isMainFrame!==false && !canLoad(t,event.url || url)){
      event.preventDefault()
      if(t.addon&&t===current&&name==='will-navigate'&&safe(event.url||url))newTab(event.url||url)
    }
  })
  listen('did-start-navigation',(ev,url,inPlace,main)=>{
    if((ev.isMainFrame??main) && canLoad(t,ev.url||url)){
      t.url=ev.url||url; t.error=''; update()
    }
  })
  listen('did-start-loading',()=>{t.busy=true;update()})
  listen('did-stop-loading',()=>{
    t.busy=false
    const committed=wc.getURL()
    if(!t.error && canLoad(t,committed)) t.url=committed
    power(t);update()
  })
  listen('did-navigate',(_,url)=>{if(canLoad(t,url)){t.url=url;t.error='';t.title=t.addon?.name||new URL(url).hostname;syncViews()}})
  listen('did-navigate-in-page',(_,url,main)=>{if(main&&canLoad(t,url)){t.url=url;update()}})
  listen('page-title-updated',(_,title)=>{
    if(t.error || t.view!==view)return
    t.title=title.slice(0,150)
    if(!titleTimer)titleTimer=setTimeout(()=>{titleTimer=null;update()},180)
  })
  listen('did-finish-load',()=>{
    if(t.error || !canLoad(t,wc.getURL())) return
    t.pid=wc.getOSProcessId()
    t.url=wc.getURL()
    t.title=(wc.getTitle()||t.addon?.name||new URL(t.url).hostname).slice(0,150)
    record(t)
  })
  listen('did-fail-load',(_,code,reason,url,main)=>{
    if(!main || code===-3) return
    if(safe(url)) t.url=url
    fail(t,reason||String(code))
  })
  listen('render-process-gone',()=>{if(t.view===view)fail(t,'Вкладка остановлена')})
  listen('audio-state-changed',()=>{t.sound=wc.isCurrentlyAudible();update()})
  listen('found-in-page',(_,r)=>{if(t===current) send('found',[r.activeMatchOrdinal,r.matches])})
  listen('context-menu',(_,p)=>{
    const items=[]
    if(safe(p.linkURL)) items.push({label:'Открыть в новой вкладке',click:()=>newTab(p.linkURL)},
      {label:'Копировать адрес ссылки',click:()=>clipboard.writeText(p.linkURL)},{type:'separator'})
    if(p.selectionText) items.push({label:'Копировать',click:()=>wc.copy()},
      {label:'Найти в '+engines[prefs.engine][0],click:()=>newTab(engines[prefs.engine][1]+encodeURIComponent(p.selectionText.slice(0,1000).toWellFormed()))})
    if(p.isEditable) items.push({label:'Вставить',click:()=>wc.paste()},{label:'Выделить всё',click:()=>wc.selectAll()})
    if(!items.length) items.push({label:'Назад',enabled:wc.navigationHistory.canGoBack()||t.fromHome,click:()=>command('back')},
      {label:'Обновить',click:()=>wc.reload()},{label:'Найти на странице',click:()=>command('find')})
    Menu.buildFromTemplate(items).popup({window:win})
  })
}
function navigate(t,url){
  if(t.addon&&safe(url))return newTab(url)
  if(!canLoad(t,url)) return
  t.settings=false
  const wc=(t.view||createView(t)).webContents
  t.home=false;t.error='';t.busy=true;t.url=url;t.title=t.addon?.name||new URL(url).hostname
  if(t===current){popup=false;overlayName='';send('dismiss')}
  syncViews(t===current)
  wc.loadURL(url).catch(e=>{if(e.code!=='ERR_ABORTED' && t.url===url && !t.error) fail(t,e.code||'Ошибка подключения')})
}
function command(action,arg){
  const t=current
  const wc=t?.view?.webContents, h=wc?.navigationHistory
  const target=tabs.find(x=>x.id===arg)
  const links=prefs.game?prefs.gamingLinks:prefs.shortcuts
  switch(action){
    case 'init':
      ready=true;prevState='';send('themes',themes)
      send('prefs',prefs);send('engines',Object.fromEntries(Object.entries(engines).map(([k,v])=>[k,v[0]])))
      send('version',process.versions.chrome);send('timer',reminder);if(!incognito)addons.publish();monitor();update();break
    case 'addons':if(!incognito)addons.action(arg,win,controller.visit);break
    case 'storeInstall':
      if(!incognito&&wc&&!t.busy&&!t.error&&listing(wc.getURL()))addons.action({op:'store',url:wc.getURL()},win,controller.visit)
      break
    case 'private':createBrowser(true);break
    case 'window':createBrowser(false);break
    case 'settings':{
      let found=tabs.find(x=>x.settings)
      if(!found){found=newTab(undefined,true);found.settings=true}
      select(found);send('history',prefs.history);send('section',arg||'appearance');break
    }
    case 'setting':changeSetting(arg);break
    case 'folder':pickFolder();break
    case 'purge':erase(arg);break
    case 'forget':prefs.history=prefs.history.filter(x=>x.url!==arg);broadcast('history',prefs.history);scheduleSave();break
    case 'print':if(!t.home&&wc)wc.print();break
    case 'min': win.minimize();break
    case 'max': win.isMaximized()?win.unmaximize():win.maximize();break
    case 'quit': win.close();break
    case 'geometry':if(Array.isArray(arg)&&arg.every(Number.isFinite))geometry=arg;break
    case 'tabMenu':tabMenu(target);break
    case 'dragTab':case 'dropTab':{
      if(!target){clearDrag();break}
      const p=screen.getCursorScreenPoint(),{dest,slot}=dropSite(p)
      if(action==='dropTab')moveTab(target,dest,slot,p)
      else{
        if(dragOver!==dest)clearDrag()
        dragOver=dest
        if(dest)dest.send('marker',slot)
      }
      break
    }
    case 'full':
      if(video){manualFull=false;endVideo()}
      else{manualFull=!manualFull;fullscreen()}
      break
    case 'overlay':
      overlayName=arg||'';popup=!!arg;layout()
      if(popup)chrome.webContents.focus()
      if(arg==='history')send('history',prefs.history)
      break
    case 'note':
      if(typeof arg==='string'){prefs.note=arg.slice(0,12000);scheduleSave()}
      break
    case 'timer': timer(arg);break
    case 'pin':
      pinned=prefs.game&&!pinned;win.setAlwaysOnTop(pinned);update();break
    case 'silent': if(prefs.game){silent=!silent;syncViews()}break
    case 'keep':
      if(target?.view){target.keep=!target.keep;power(target);update()}
      break
    case 'discard': if(prefs.game)discard(target);break
    case 'limit': if([0,1,5,10,25].includes(arg)){prefs.limit=arg;tabs.forEach(power);changed()}break
    case 'resources':
      if(prefs.game){chrome.webContents.focus();send('panel','resources')}
      break
    case 'new': newTab();break
    case 'select': select(target);break
    case 'close': closeTab(target);break
    case 'restore': if(closed.length)newTab(closed.shift());break
    case 'mute': if(target){target.muted=!target.muted;power(target);update()}break
    case 'go': case 'open': {
      if(/^vela:\/\/settings\/?$/i.test(String(arg).trim())){command('settings');break}
      const url=resolve(arg,prefs.engine)
      if(!url) send('notice','Введите адрес HTTP или HTTPS либо поисковый запрос')
      else if(action==='open') newTab(url)
      else navigate(t,url)
      break
    }
    case 'home': if(safe(prefs.homeURL))navigate(t,prefs.homeURL);else if(!t.home||t.settings)newTab();break
    case 'back':
      if(!t.home && h?.canGoBack()){t.error='';h.goBack();syncViews(true)}
      else if(t.fromHome && !t.home){t.home=true;t.error='';select(t)}
      break
    case 'forward': if(t.home&&wc){t.home=false;select(t)}else if(h?.canGoForward())h.goForward();break
    case 'reload': if(t.error)navigate(t,t.url);else if(!t.home)wc?.reload();break
    case 'stop':
      if(wc?.isLoading()){
        wc.stop()
        if(!canLoad(t,wc.getURL())){if(t.addon)closeTab(t);else{t.home=true;t.error='';select(t)}}
      }
      break
    case 'engine': if(Object.hasOwn(engines,arg)){prefs.engine=arg;changed()}break
    case 'theme':
      if(Object.hasOwn(themes,arg)){prefs[prefs.game?'gameTheme':'theme']=arg;changed()}break
    case 'clock': case 'links': case 'game': case 'freeze': case 'quiet':
      prefs[action]=!prefs[action]
      if(action==='game'){
        if(!prefs.game){
          silent=false
          if(pinned){win.setAlwaysOnTop(false);pinned=false}
          if(['sleepers','resources','notes','timer','edit'].includes(overlayName))send('dismiss')
        }
      }
      if(['game','quiet','freeze'].includes(action))syncViews()
      changed();break
    case 'star': bookmark(t);break
    case 'removeStar': prefs.stars=prefs.stars.filter(x=>x.url!==arg);broadcast('stars',prefs.stars);scheduleSave();break
    case 'clearHistory': prefs.history=[];broadcast('history',[]);scheduleSave();break
    case 'removeLink': links.splice(arg,1);changed();break
    case 'saveLink': {
      const url=resolve(arg.url,null)
      if(!url || !arg.title.trim()){send('invalid');break}
      const item={url,title:arg.title.trim().slice(0,32)}
      const known=[...shortcuts,...gamingLinks].find(x=>new URL(x.url).hostname===new URL(url).hostname)
      if(known)item.logo=known.logo
      if(links[arg.i])links[arg.i]=item
      else if(links.length<7)links.push(item)
      changed();send('dismiss');break
    }
    case 'find': if(!t.home&&!t.error){chrome.webContents.focus();send('panel','find')}break
    case 'match': if(arg.text)wc?.findInPage(arg.text,{forward:!arg.prev,findNext:!!arg.fresh})
      else wc?.stopFindInPage('clearSelection');break
    case 'zoom': if(!t.home && wc){wc.setZoomLevel(arg?Math.min(5,Math.max(-4,wc.getZoomLevel()+arg)):0)}break
    case 'downloads': shell.openPath(prefs.folder);break
    case 'showFile': {const d=downloads.find(x=>x.id===arg); if(d?.state==='completed')shell.showItemInFolder(d.path);break}
    case 'cancel': downloads.find(x=>x.id===arg)?.item?.cancel();break
  }
}
function keys(wc,listen=wc.on.bind(wc)){
  listen('before-input-event',(event,k)=>{
    if(k.type!=='keyDown'||!current) return
    const i=tabs.indexOf(current), code=k.code, ctr=k.control && !k.alt
    if(code==='Escape'&&immersive()&&!popup){
      event.preventDefault()
      if(!k.isAutoRepeat){if(video)endVideo();else command('full')}
      return
    }
    if(ctr&&['KeyL','KeyK','KeyH','KeyJ','KeyB','KeyF'].includes(code)&&immersive()){
      if(video)endVideo()
      bars=true;layout()
    }
    let action, arg
    if(ctr) {
      if(code==='KeyN')action=k.shift?'private':'window'
      else if(code==='Comma')action='settings'
      else if(code==='KeyP')action='print'
      else if(code==='Delete'&&k.shift){action='settings';arg='privacy'}
      else if(code==='Tab'){action='select';arg=tabs[(i+(k.shift?-1:1)+tabs.length)%tabs.length].id}
      else if(/^Digit[1-9]$/.test(code)){action='select';arg=tabs[code==='Digit9'?tabs.length-1:Number(code[5])-1]?.id}
      else if(['Equal','Minus','Digit0'].includes(code)){action='zoom';arg=code==='Digit0'?0:code==='Minus'?-1:1}
      else if(code==='KeyL'||code==='KeyK'){chrome.webContents.focus();send('address');event.preventDefault();return}
      else if(['KeyH','KeyJ','KeyB'].includes(code)){
        chrome.webContents.focus();send('panel',({KeyH:'history',KeyJ:'downloads',KeyB:'stars'})[code]);event.preventDefault();return
      } else {
        action=({KeyT:k.shift?'restore':'new',KeyW:'close',KeyR:'reload',KeyD:'star',KeyF:'find',KeyG:k.shift?'resources':'game',KeyM:k.shift?'silent':'mute'})[code]
        if(action==='mute')arg=current.id
        if(action==='close')arg=current.id
      }
    } else if(k.alt) action=({ArrowLeft:'back',ArrowRight:'forward',Home:'home'})[code]
    else action=({F5:'reload',F11:'full'})[code]
    if(action){event.preventDefault();if(!k.isAutoRepeat||action==='zoom')command(action,arg)}
  })
}
let priorZoom=prefs.zoom
function applyPrefs(){
  const langs=prefs.spelling==='both'?['ru-RU','en-US']:[prefs.spelling]
  sites.setSpellCheckerEnabled(prefs.spelling!=='off')
  if(prefs.spelling!=='off'){
    const supported=langs.filter(k=>sites.availableSpellCheckerLanguages.includes(k))
    if(supported.length)sites.setSpellCheckerLanguages(supported)
  }
  if(priorZoom!==prefs.zoom)for(const t of tabs)t.view?.webContents.setZoomFactor(prefs.zoom/100)
  priorZoom=prefs.zoom
  clearInterval(saverTimer)
  if(prefs.saver)saverTimer=setInterval(()=>tabs.forEach(power),15000)
  if(!prefs.game&&pinned){win.setAlwaysOnTop(false);pinned=false}
  if(!prefs.game)silent=false
}
function changeSetting({key,value}){
  if(['showHome','acceleration','saveHistory','askDownload','popupBlock'].includes(key)&&typeof value==='boolean')prefs[key]=value
  else if(key==='homeURL'){
    if(value&&!resolve(value,null))return send('notice','Нужен адрес HTTP или HTTPS')
    prefs.homeURL=value?resolve(value,null):''
  }else if(Object.hasOwn(formatOptions,key)&&formatOptions[key].includes(value))prefs[key]=value
  else return
  if(prefs.startup!=='restore')prefs.previous=[]
  applyPrefs();syncViews();changed()
}
async function pickFolder(){
  const result=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory'],defaultPath:prefs.folder})
  if(!result.canceled){prefs.folder=result.filePaths[0];changed()}
}
async function erase(types){
  if(!Array.isArray(types)||!types.length)return
  const answer=await dialog.showMessageBox(win,{type:'question',message:'Удалить выбранные данные за всё время?',
    detail:types.includes('cookies')?'Вы выйдете из аккаунтов на сайтах. Открытые страницы могут записать данные заново.':'Это действие нельзя отменить.',
    buttons:['Отмена','Удалить'],defaultId:0,cancelId:0})
  if(answer.response!==1)return
  try{
    if(types.includes('cache'))await sites.clearCache()
    if(types.includes('cookies'))await sites.clearStorageData({storages:['cookies','localstorage','indexdb','serviceworkers','cachestorage','filesystem']})
    if(types.includes('history')){
      prefs.previous=[];closed.length=0;command('clearHistory')
    }
    send('notice','Выбранные данные удалены')
  }catch{send('notice','Не все данные удалось удалить')}
}
function startDownload(_,item,wc){
    if(wc?!controller.owns(wc):!win.isFocused())return
    const d={id:++next,title:item.getFilename(),state:'progressing',item,percent:0}
    downloads.unshift(d)
    const publish=()=>{send('downloads',downloads.map(({id,title,state,percent})=>({id,title,state,percent})));update()}
    const name=path.basename(d.title).replace(/[<>:"|?*]/g,'_')
    const target=path.join(prefs.folder,name)
    const unsafe=/\.(?:exe|msi|ps1|lnk|cmd|bat|js|vbs|scr|reg|hta|com|url)$/i.test(name)
    const collides=downloads.some(other=>other!==d&&other.item&&other.title===d.title)
    if(prefs.askDownload||incognito||unsafe||collides||fs.existsSync(target)||!fs.existsSync(prefs.folder))
      item.setSaveDialogOptions({title:'Сохранить файл',defaultPath:target})
    else item.setSavePath(target)
    item.on('updated',(_,state)=>{
      const percent=Math.max(0,Math.floor(item.getReceivedBytes()/(item.getTotalBytes()||Infinity)*100))
      if(d.percent!==percent||d.state!==state){d.state=state;d.percent=percent;publish()}
    })
    item.once('done',(_,state)=>{d.path=item.getSavePath();d.state=state;d.item=null;publish()})
    publish()
}
function boot(){
  Menu.setApplicationMenu(null)
  sites=session.fromPartition(incognito?'private-'+require('node:crypto').randomUUID():'persist:sites',{cache:!incognito})
  sites.setUserAgent(sites.getUserAgent().replace(/ (?:Electron|Vela|vela)\/\S+/gi,''))
  const owner=wc=>[...controllers].find(c=>c.foreground(wc))
  const allowed=(wc,permission)=>['fullscreen','pointerLock'].includes(permission)&&!!owner(wc)
  sites.setPermissionCheckHandler(allowed)
  sites.setPermissionRequestHandler((wc,permission,done,details)=>{
    if(allowed(wc,permission))return done(true)
    const c=owner(wc)
    const url=wc?.getURL()
    const canAsk=permission==='media'?prefs.media==='ask':permission==='geolocation'&&prefs.location==='ask'
    if(!c||!canAsk||!url.startsWith('https://')||!details.isMainFrame||
       !safe(details.requestingUrl)||new URL(url).origin!==new URL(details.requestingUrl).origin)return done(false)
    const what=permission==='geolocation'?'местоположению':'камере или микрофону'
    dialog.showMessageBox(c.win,{message:'Разрешить доступ к '+what+'?',detail:new URL(url).origin,buttons:['Запретить','Разрешить один раз'],defaultId:0,cancelId:0})
      .then(({response})=>done(response===1&&!wc.isDestroyed()&&c.foreground(wc)&&wc.getURL()===url),()=>done(false))
  })
  sites.on('will-download',startDownload)
  win=new BaseWindow({title:incognito?'Vela · Инкогнито':preview?'Vela 0.3.2 · Просмотр':'Vela 0.3.2',icon:path.join(__dirname,'vela.ico'),frame:false,show:false,width:1360,height:850,
    minWidth:760,minHeight:520,backgroundColor:'#101017',autoHideMenuBar:true})
  if(incoming){
    const p=point||screen.getCursorScreenPoint(),r=screen.getDisplayNearestPoint(p).workArea
    const w=Math.min(r.width,1080),h=Math.min(r.height,748)
    win.setBounds({width:w,height:h,x:Math.max(r.x,Math.min(p.x-120,r.x+r.width-w)),y:Math.max(r.y,Math.min(p.y-20,r.y+r.height-h))})
  }
  controllers.add(controller)
  applyPrefs()
  if(!incognito&&!addons){
    addons=require('./extensions').manager(sites,win,broadcast,controller.visit,id=>{
      for(const c of controllers)if(!c.incognito)c.disableAddon(id)
    })
    addons.init().catch(()=>send('notice','Не удалось открыть список расширений'))
  }
  chrome=new WebContentsView({webPreferences:{partition:incognito?'private-ui-'+require('node:crypto').randomUUID():undefined,preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  chrome.setBackgroundColor('#00000000')
  win.contentView.addChildView(chrome)
  chrome.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  chrome.webContents.on('will-navigate',e=>e.preventDefault())
  keys(chrome.webContents)
  const receive=(e,a,v)=>{if(ready!==null&&e.sender===chrome.webContents && e.senderFrame===chrome.webContents.mainFrame) command(a,v)}
  ipcMain.on('command',receive)
  for(const evt of ['resize','maximize','unmaximize','enter-full-screen','leave-full-screen'])win.on(evt,layout)
  for(const evt of ['minimize','restore','show'])win.on(evt,monitor)
  win.on('closed',()=>{
    clearInterval(edgeTimer);clearDrag();controllers.delete(controller)
    ipcMain.removeListener('command',receive)
    sites.removeListener('will-download',startDownload)
    ready=false;clearInterval(monitoring);clearTimeout(alarm);clearInterval(saverTimer);clearTimeout(titleTimer)
    if(tabs.length&&!incognito&&prefs.startup==='restore')prefs.previous=tabs.filter(t=>!t.home&&safe(t.url)).map(t=>t.url).slice(0,40)
    save()
    for(const t of tabs)t.view?.webContents.close()
    chrome.webContents.close()
    if(incognito){sites.setPermissionRequestHandler(null);sites.setPermissionCheckHandler(null);sites.clearStorageData().catch(()=>{});sites.closeAllConnections().catch(()=>{})}
    if(!controllers.size)app.quit()
  })
  win.on('close',e=>{
    if(downloads.some(d=>d.item) && dialog.showMessageBoxSync(win,{type:'question',buttons:['Остаться','Выйти'],message:'Прервать загрузки и закрыть Vela?'})===0)e.preventDefault()
  })
  if(incoming)accept(incoming)
  else if(!incognito&&initial&&prefs.startup==='restore'&&prefs.previous.length){
    for(const url of prefs.previous){
      const t=newTab(undefined,true)
      Object.assign(t,{url,home:false,title:new URL(url).hostname,unloaded:{entries:[]}})
    }
    select(tabs[0])
  }else if(!incognito&&initial&&prefs.startup==='url'&&safe(prefs.homeURL))newTab(prefs.homeURL)
  else newTab()
  chrome.webContents.loadFile(path.join(__dirname,'index.html')).then(()=>{
    win.show()
    syncViews(true)
    chrome.webContents.send('update','startup')
    if(initial&&process.argv.includes('--settings'))command('settings')
    if(initial&&!incognito&&process.argv.includes('--extensions'))send('panel','addons')
  })
}
boot()
}
if(!app.requestSingleInstanceLock())app.quit()
else {
  app.on('second-instance',(_,args)=>{
    if(args.includes('--incognito'))return createBrowser(true)
    const win=[...controllers].find(c=>!c.incognito)?.win
    if(!win)return createBrowser(false)
    if(win.isMinimized())win.restore()
    win.focus()
  })
  app.whenReady().then(()=>createBrowser(process.argv.includes('--incognito'),true))
}
