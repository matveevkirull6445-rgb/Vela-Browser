'use strict'
const $=s=>document.querySelector(s), act=window.vela.act
const esc=value=>String(value??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';')
let prefs, state, engines, version, mode='', editIndex=-1, downloads=[], toastTimer
const panel=$('#panel'), query=$('#query'), url=$('#url'), layer=$('#layer')
document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=icon(x.dataset.icon))
const button=(name,title,attrs)=>'<button type="button" title="'+title+'" '+attrs+'>'+icon(name,17)+'</button>'
const row=(name,label,attrs,key='')=>'<button class="row" '+attrs+'>'+icon(name,18)+label+'<small>'+key+'</small></button>'
function clock(){
  const now=new Date()
  $('#time strong').textContent=now.toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})
  const date=now.toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'})
  $('#time span').textContent=date[0].toUpperCase()+date.slice(1)
  setTimeout(clock,60100-now.getSeconds()*1000-now.getMilliseconds())
}
clock()
function notice(text){
  const toast=$('#toast')
  clearTimeout(toastTimer)
  toast.textContent=text;toast.hidden=false
  toastTimer=setTimeout(()=>toast.hidden=true,2600)
}
function preferences(){
  if(!prefs||!engines) return
  modeView()
  $('nav [data-act="home"]').hidden=!prefs.showHome
  $('#engine').innerHTML=logo(prefs.engine,23)+icon('down',14)
  query.placeholder='Поиск в '+(prefs.engine==='yandex'?'Яндексе':engines[prefs.engine])+' или адрес сайта'
  $('#time').style.visibility=prefs.clock?'visible':'hidden'
  $('#links').hidden=!prefs.links
  $('#game').classList.toggle('on',prefs.game)
  $('#game').setAttribute('aria-pressed',String(prefs.game))
  const links=linksForMode().map((x,i)=>'<button data-link="'+i+'" title="'+esc(x.title)+' · ПКМ для изменения"><span class="tile">'+
    (Object.hasOwn(logos,x.logo)?logo(x.logo):esc(x.title[0].toUpperCase()))+'</span><span class="clip">'+esc(x.title)+'</span></button>')
  if(links.length<7) links.push('<button data-panel="edit"><span class="tile">'+icon('plus',26)+'</span><span class="clip">Добавить</span></button>')
  $('#links').innerHTML=links.join('')
  if(mode==='resources') draw()
  if(mode==='themes')$('#panel .caption').textContent=(prefs.game?'Игровой режим':'Обычный режим')+' · '+Object.keys(themes).length+' тем'
  if(state?.settings)paintOptions()
}
function render(s){
  const switched=state?.id!==s.id
  if(switched || state.url!==s.url && document.activeElement!==url) url.value=s.url
  if(switched) {query.value='';url.blur()}
  state=s
  document.body.classList.toggle('fullscreen',s.full)
  document.body.classList.toggle('noBars',s.full&&!s.bars)
  const t=s.tabs.find(x=>x.id===s.id)
  $('#start').hidden=!s.home||s.settings
  $('#preferences').hidden=!s.settings
  $('#privateBadge').hidden=!s.incognito
  document.body.classList.toggle('private',s.incognito)
  syncStore()
  if(switched && s.settings)paintOptions()
  if(switched && s.home&&!s.settings)query.focus()
  $('#error').hidden=!s.error
  $('#error p').textContent=s.error
  $('#max').innerHTML=icon(s.full||s.max?'restore':'max')
  $('#max').dataset.act=s.full?'full':'max'
  $('#max').title=s.full?'Выйти из полноэкранного режима':s.max?'Восстановить':'Развернуть'
  $('#scheme').innerHTML=icon(s.home?'search':t.addon?'puzzle':s.url.startsWith('https:')&&!s.error?'lock':'warn',16)
  $('#back').disabled=!s.back;$('#forward').disabled=!s.forward
  $('#reload').innerHTML=icon(t.busy?'close':'reload')
  $('#reload').dataset.act=t.busy?'stop':'reload'
  $('#reload').title=t.busy?'Остановить':'Обновить · F5'
  $('#star').disabled=s.home||!!s.error||t.addon
  $('#star').classList.toggle('selected',prefs.stars.some(x=>x.url===s.url))
  $('#get').classList.toggle('busy',s.downloading)
  $('#game').title=(prefs.game?'Вернуться в обычный режим':'Включить игровой режим')+' · Ctrl+G'
  const container=$('#tabs')
  const markup=s.tabs.map(x=>{
    const label=esc(x.title)
    const control=x.sound||x.muted?button(x.muted?'mute':'sound',x.muted?'Включить звук':'Выключить звук','data-mute="'+x.id+'"'):
      x.busy?'<span class="spin">'+icon('reload',15)+'</span>':icon(x.unloaded?'eject':x.frozen?'sleep':x.addon?'puzzle':x.keep&&prefs.game?'pin':'globe',16)
    return '<div class="tab '+(s.id===x.id?'active':'')+'" data-tab="'+x.id+'" title="'+label+'">'+control+
      '<span class="title">'+label+'</span><button class="x" title="Закрыть вкладку · Ctrl+W" data-close="'+x.id+'">'+icon('close',13)+'</button></div>'
  }).join('')
  if(container.lastMarkup!==markup){
    container.innerHTML=markup;container.lastMarkup=markup
    if(switched) $('.tab.active')?.scrollIntoView({inline:'nearest'})
    tabGeometry()
  }
  updateTools()
}
function hide(){
  if(!mode)return
  if(mode==='find')act('match',{text:''})
  mode='';layer.hidden=true;panel.replaceChildren();act('overlay',false);activeTools()
}
function openPanel(type,index=-1){
  if(type==='settings'){hide();act('settings');return}
  if(mode===type){hide();return}
  if(mode==='find')act('match',{text:''})
  mode=type;editIndex=index
  if(mode==='addons')addonMenu=-1
  confirmTab=0
  act('overlay',mode)
  activeTools()
  layer.hidden=false
  draw()
  panel.scrollTop=0
  panel.querySelector(mode==='addons'?'[data-addon="launch"]':'input,textarea')?.focus()
}
function heading(title){return '<div class="heading">'+title+button('close','Закрыть','data-hide')+'</div>'}
function toggle(k,title){return '<div class="pref">'+title+'<button data-act="'+k+'" class="toggle '+(prefs[k]?'on':'')+'" role="switch" aria-checked="'+prefs[k]+'" aria-label="'+title+'"></button></div>'}
function draw(){
  panel.className=mode
  let html=''
  if(mode==='menu'){
    html=row('plus','Новая вкладка','data-act="new"','Ctrl+T')+
      row('max','Новое окно','data-act="window"','Ctrl+N')+
      row('private','Новое окно инкогнито','data-act="private"','Ctrl+Shift+N')+
      row('history','Вернуть закрытую вкладку','data-act="restore"','Ctrl+Shift+T')+'<hr>'+
      row('star','Закладки','data-panel="stars"','Ctrl+B')+row('history','История','data-panel="history"','Ctrl+H')+
      row('get','Загрузки','data-panel="downloads"','Ctrl+J')+
      (!state.home&&!state.error?row('print','Печать','data-act="print"','Ctrl+P')+row('search','Найти на странице','data-act="find"','Ctrl+F')+
      '<div class="scale"><button data-zoom="-1">−</button><button data-zoom="0">Сброс</button><button data-zoom="1">+</button></div>':'')+
      '<hr>'+row('full',state.full?'Выйти из полноэкранного режима':'На весь экран','data-act="full"','F11')+
      (state.incognito?'':row('puzzle','Расширения','data-panel="addons"'))+row('image','Темы','data-panel="themes"')+row('gear','Настройки','data-panel="settings"','Ctrl+,')
  }else if(mode==='engines'){
    html=Object.entries(engines).map(([k,name])=>'<button data-engine="'+k+'" class="row '+(prefs.engine===k?'active':'')+'">'+
      logo(k,20)+name+(prefs.engine===k?'<span class="end">'+icon('check',16)+'</span>':'')+'</button>').join('')
  }else if(mode==='edit'){
    const item=linksForMode()[editIndex]
    html=heading(item?'Изменить ссылку':'Добавить ссылку')+
      '<form id="editForm"><label>Название<input id="name" required maxlength="32" autocomplete="off" placeholder="Например, Почта" value="'+esc(item?.title)+'"></label>'+
      '<label>Адрес<input id="link" maxlength="2048" required autocomplete="off" placeholder="example.com" value="'+esc(item?.url)+'"></label>'+
      '<small id="problem"></small><div class="actions">'+(item?'<button type="button" data-delete class="danger">Удалить</button>':'')+
      '<button data-hide type="button">Отмена</button><button class="primary">Сохранить</button></div></form>'
  }else if(mode==='find'){
    html='<input placeholder="Найти на странице" aria-label="Найти"><small id="matches"></small>'+button('back','Назад','data-find="prev"')+button('forward','Далее','data-find="next"')+button('close','Закрыть','data-hide')
  }else if(mode==='stars'||mode==='history'){
    const stars=mode==='stars', list=prefs[mode]
    html=heading(stars?'Закладки':'История')+(list.length?
      list.map((x,i)=>'<div class="list"><button class="clip" data-visit="'+i+'" title="'+esc(x.url)+'">'+esc(x.title)+
        '<small>'+(stars?'':new Date(x.time).toLocaleDateString('ru')+' · ')+esc(x.url)+'</small></button>'+
        (stars?button('close','Убрать из закладок','data-remove="'+i+'"'):'')+'</div>').join('')+
        (stars?'':'<hr><button class="row" data-act="clearHistory">Очистить историю</button>'):
        '<p class="empty">'+(stars?'Нажмите Ctrl+D, чтобы добавить страницу':'История пока пуста')+'</p>')
  }else if(mode==='downloads'){
    html=heading('Загрузки')+(downloads.length?downloads.map(d=>'<div class="list"><div class="clip">'+esc(d.title)+'<small>'+
      ({completed:'Скачано',cancelled:'Отменено',interrupted:'Прервано',progressing:d.percent+' %'})[d.state]+'</small></div>'+(
        d.state==='completed'?button('folder','Показать в папке','data-show="'+d.id+'"'):
        d.state==='progressing'?button('close','Отменить','data-cancel="'+d.id+'"'):'')+'</div>').join(''):'<p class="empty">В этом сеансе загрузок нет</p>')+
      '<hr>'+row('folder','Открыть папку загрузок','data-act="downloads"')
  }
  panel.innerHTML=html||extraPanel()
  if(state)updateTools()
  if(mode==='timer')tick()
}
function find(prev=false,fresh=false){
  const text=$('.find input').value
  if(!text)$('#matches').textContent=''
  act('match',{text,prev,fresh})
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button,[data-tab]')
  if(b?.closest('#preferences')||b?.id==='storeAction')return
  if(!b){if(!panel.contains(e.target))hide();return}
  const d=b.dataset
  if(b.id==='engine')openPanel('engines')
  else if(d.panel)openPanel(d.panel)
  else if(d.catalog){hide();act('open',catalog)}
  else if(d.manage){hide();act('settings','addons')}
  else if(d.act){
    if(!panel.contains(b)||!['clock','links','game','clearHistory'].includes(d.act))hide()
    act(d.act)
  }else if(d.tab)act('select',+d.tab)
  else if(d.close)act('close',+d.close)
  else if(d.mute)act('mute',+d.mute)
  else if(d.link)act(e.ctrlKey?'open':'go',linksForMode()[d.link].url)
  else if(d.engine){act('engine',d.engine);hide();query.focus()}
  else if(d.theme)act('theme',d.theme)
  else if(d.find)find(d.find==='prev')
  else if(d.zoom)act('zoom',+d.zoom)
  else if(d.visit){act('go',prefs[mode][d.visit].url);hide()}
  else if(d.remove)act('removeStar',prefs.stars[d.remove].url)
  else if(d.show)act('showFile',+d.show)
  else if(d.cancel)act('cancel',+d.cancel)
  else if('hide' in d)hide()
  else if('delete' in d){act('removeLink',editIndex);hide()}
  else specialClick(d)
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  if(e.target.closest('#preferences'))return
  if(e.target.id==='storeForm'){act('addons',{op:'store',url:$('#storeLink').value.trim()});return}
  if(e.target.id==='timerForm'){act('timer',+$('#minutes').value);return}
  if(e.target.id==='editForm'){act('saveLink',{i:editIndex,title:$('#name').value,url:$('#link').value});return}
  const input=e.target.querySelector('input')
  if(input.value.trim()){hide();act('go',input.value);input.blur()}
})
document.addEventListener('change',e=>{if(e.target.matches('#panel select'))act('engine',e.target.value)})
document.addEventListener('input',e=>{
  if(e.target.matches('.find input'))find(false,true)
  if(e.target.id==='notes'){prefs.note=e.target.value;act('note',prefs.note)}
  if(e.target.id==='minutes')$('#digits').textContent=(e.target.value||'00')+':00'
})
document.addEventListener('auxclick',e=>{
  if(e.button!==1)return
  const tab=e.target.closest('[data-tab]'),link=e.target.closest('[data-link]')
  if(tab)act('close',+tab.dataset.tab)
  if(link)act('open',linksForMode()[link.dataset.link].url)
})
$('#links').addEventListener('contextmenu',e=>{
  const link=e.target.closest('[data-link]')
  if(link)openPanel('edit',+link.dataset.link)
})
$('#tabs').addEventListener('wheel',e=>{e.currentTarget.scrollLeft+=e.deltaY})
const strip=$('#tabs')
let dragging=null,ignoreClick=false
function tabGeometry(){
  const rects=[...strip.children].map(node=>node.getBoundingClientRect())
  if(rects[0]?.width)act('geometry',rects.map(r=>r.x+r.width/2))
}
new ResizeObserver(tabGeometry).observe(strip)
strip.addEventListener('scroll',tabGeometry)
strip.addEventListener('contextmenu',e=>{
  const tab=e.target.closest('.tab')
  if(tab){e.preventDefault();act('tabMenu',+tab.dataset.tab)}
})
strip.addEventListener('pointerdown',e=>{
  const tab=e.target.closest('.tab')
  if(!tab||e.button!==0||e.target.closest('button'))return
  dragging={id:+tab.dataset.tab,x:e.clientX,y:e.clientY,pointer:e.pointerId}
})
document.addEventListener('pointermove',e=>{
  if(!dragging||e.pointerId!==dragging.pointer||!(e.buttons&1))return
  if(!dragging.active){
    if(Math.hypot(e.clientX-dragging.x,e.clientY-dragging.y)<5)return
    dragging.active=true
    strip.setPointerCapture(e.pointerId)
    strip.classList.add('dragging')
    strip.querySelector('[data-tab="'+dragging.id+'"]')?.classList.add('lifting')
  }
  act('dragTab',dragging.id)
})
function finishDrag(drop){
  if(!dragging)return
  const d=dragging;dragging=null
  if(!d.active)return
  ignoreClick=true;setTimeout(()=>ignoreClick=false,100)
  strip.classList.remove('dragging')
  strip.querySelector('.lifting')?.classList.remove('lifting')
  if(strip.hasPointerCapture(d.pointer))strip.releasePointerCapture(d.pointer)
  act(drop?'dropTab':'dragTab',drop?d.id:null)
}
document.addEventListener('pointerup',()=>finishDrag(true))
document.addEventListener('pointercancel',()=>finishDrag(false))
strip.addEventListener('lostpointercapture',()=>finishDrag(false))
window.addEventListener('blur',()=>finishDrag(false))
document.addEventListener('click',e=>{if(ignoreClick){e.preventDefault();e.stopImmediatePropagation()}},true)
function showMarker(index){
  for(const tab of strip.children)tab.classList.remove('insertLeft','insertRight')
  if(index!==null)(strip.children[index]||strip.lastElementChild)?.classList.add(strip.children[index]?'insertLeft':'insertRight')
}
url.addEventListener('focus',()=>url.select())
url.addEventListener('blur',()=>url.value=state.url)
document.addEventListener('keydown',e=>{
  if(state?.home&&!state.settings&&!mode&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key.length===1&&document.activeElement===document.body)query.focus()
  if(e.key==='Escape'){
    if(dragging){finishDrag(false);return}
    if(mode)hide()
    else if(document.activeElement===url)url.blur()
    else if(state.full)act('full')
    else if(!state.home)act('stop')
  }
  if(e.key==='Enter'&&mode==='find')find(e.shiftKey)
})
window.vela.listen((event,data)=>{
  switch(event){
    case 'marker':showMarker(data);break
    case 'state':render(data);break
    case 'engines':engines=data;preferences();break
    case 'prefs':
      prefs={...prefs,...data};preferences();break
    case 'themes':themes=data;break
    case 'section':goSection(data);break
    case 'addons':extensions=data;syncStore();syncPins();if(mode==='addons')draw();if(state?.settings&&section==='addons')paintOptions();break
    case 'stats':lastMeter=data;showStats();break
    case 'timer':syncTimer(data);break
    case 'history':prefs.history=data;if(mode==='history')draw();if(state?.settings&&section==='library')paintOptions();break
    case 'stars':
      prefs.stars=data
      $('#star').classList.toggle('selected',data.some(x=>x.url===state?.url))
      if(mode==='stars')draw()
      if(state?.settings&&section==='library')paintOptions()
      break
    case 'version':version=data;break
    case 'downloads':downloads=data;if(mode==='downloads')draw();break
    case 'startup': if(state?.home&&!mode)query.focus();break
    case 'address': hide();url.focus();url.select();break
    case 'panel': openPanel(data);break
    case 'dismiss': hide();break
    case 'found':if($('#matches'))$('#matches').textContent=data.join('/');break
    case 'invalid':$('#problem').textContent='Проверьте название и адрес сайта';break
    case 'notice':notice(data);break
  }
})
act('init')
