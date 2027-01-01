'use strict'
let themes, lastMeter, timerState={}, interval, confirmTab=0,extensions={installed:[]}
const linksForMode=()=>prefs.game?prefs.gamingLinks:prefs.shortcuts
const chosen=()=>prefs.game?prefs.gameTheme:prefs.theme
function skin(key){
  const root=document.body
  root.dataset.skin=key
  root.dataset.category=themes[key].group
}
function modeView(){
  document.body.classList.toggle('gaming',prefs.game)
  skin(chosen())
  document.querySelectorAll('[data-theme]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.theme===chosen())))
}
function activeTools(){
  document.querySelectorAll('#rail [data-panel]').forEach(x=>x.classList.toggle('active',mode===x.dataset.panel))
  document.body.classList.toggle('browsing-themes',mode==='themes')
  if(mode!=='themes'&&prefs)skin(chosen())
}
function themesUI(){
  const groups={nature:'Пейзажи',game:'Игровые',quiet:'Минимализм'}
  const order=prefs.game?['game','quiet','nature']:['nature','quiet','game']
  const gallery=order.map(group=>{
    const tiles=Object.entries(themes).filter(([,v])=>v.group===group).map(([k,v])=>
      '<button class="swatch" data-theme="'+k+'" data-skin="'+k+'" aria-pressed="'+(k===chosen())+'"><span><i>'+icon('check',13)+'</i></span>'+v.name+'</button>')
    return '<h3>'+groups[group]+'</h3><div class="grid">'+tiles.join('')+'</div>'
  })
  return '<div class="sticky">'+heading('Оформление')+settingsNav()+
    '<div class="caption">'+(prefs.game?'Игровой режим':'Обычный режим')+' · '+Object.keys(themes).length+' тем</div></div>'+gallery.join('')
}
function settingsNav(){
  return '<div class="scale sections"><button data-section="themes" class="'+(mode==='themes'?'active':'')+'">Темы</button><button data-section="settings" class="'+(mode==='settings'?'active':'')+'">Настройки</button></div>'
}
function showStats(){
  const set=(sel,text)=>document.querySelectorAll(sel).forEach(n=>{if(n.textContent!==text)n.textContent=text})
  set('[data-frozen]',String(state?.frozen||0))
  set('[data-cpu]',lastMeter?.cpu==null?'—':lastMeter.cpu.toLocaleString('ru')+'%')
  set('[data-ram]',lastMeter?memory(lastMeter.mb):'—')
  if(mode==='sleepers')document.querySelectorAll('[data-pid]').forEach(x=>{
    const mb=lastMeter?.processes[x.dataset.pid]
    x.textContent=mb?memory(mb):''
  })
}
function memory(n){return n>1023?(n/1024).toFixed(2).replace('.',',')+' ГБ':n+' МБ'}
function resources(){
  return heading('Ресурсы Vela')+
    '<div class="stats"><div>'+icon('chip')+' CPU<strong data-cpu></strong></div><div>'+icon('ram')+' Память<strong data-ram></strong></div></div>'+
    '<div class="caption">Все процессы Vela · обновление раз в 2 с</div><hr>'+
    toggle('freeze','Пауза фоновых вкладок')+toggle('quiet','Без звука в фоне')+
    '<button class="row wide" data-panel="sleepers">'+icon('tabs')+'Управление вкладками<small>На паузе · <b data-frozen></b></small>'+icon('right',15)+'</button><hr>'+
    '<h3>Скорость загрузки</h3><div class="scale rates">'+[0,1,5,10,25].map(n=>'<button class="'+(prefs.limit===n?'active':'')+'" data-limit="'+n+'">'+(n||'Без лимита')+'</button>').join('')+
    '</div><div class="caption">Мбит/с на каждую вкладку, включая активную. Действует только в игровом режиме.</div>'
}
function tabRows(){
  const list=state.tabs.filter(t=>t.site)
  if(!list.length)return '<p class="empty">Сайтов пока нет</p>'
  return list.map(x=>{
    const current=x.id===state.id
    let label=x.unloaded?'Выгружена':current?'Активная':x.keep?'Исключение':x.frozen?'На паузе':x.busy?'Загрузка':'В фоне'
    const allowed=!current&&!x.unloaded&&!x.busy&&!x.keep&&!x.addon
    return '<div class="tabrow"><div class="list"><button class="clip" data-tab="'+x.id+'" title="'+esc(x.title)+'">'+esc(x.title)+
      '<small>'+label+' <span data-pid="'+x.pid+'"></span></small></button>'+
      (x.unloaded?'':button('pin',x.keep?'Убрать исключение':'Не ставить на паузу и не глушить','data-keep="'+x.id+'" class="'+(x.keep?'active':'')+'"'))+
      (allowed?button('eject','Выгрузить из памяти','data-unload="'+x.id+'"'):'')+'</div>'+
      (allowed&&confirmTab===x.id?'<div class="warning">Страница загрузится заново при возврате. Несохранённые данные могут пропасть.<div class="actions"><button data-unload="0">Отмена</button><button data-discard="'+x.id+'" class="primary">Выгрузить</button></div></div>':'')+'</div>'
  }).join('')
}
function updateTools(){
  $('#pin').classList.toggle('active',state.pinned)
  $('#pin').title=state.pinned?'Снять закрепление окна':'Поверх других окон'
  const mute=$('#silent')
  if(mute.dataset.status!==String(state.silent)){
    mute.dataset.status=String(state.silent)
    mute.classList.toggle('active',state.silent)
    mute.innerHTML=icon(state.silent?'mute':'sound',20)
    mute.title=(state.silent?'Вернуть звук':'Выключить весь звук')+' · Ctrl+Shift+M'
  }
  if(mode==='sleepers'){
    const rows=$('#tabrows'), content=tabRows()
    if(rows&&rows.markup!==content){rows.innerHTML=content;rows.markup=content}
  }
  showStats()
}
function timerUI(){
  const {end,left,done}=timerState
  return heading('Таймер')+'<div class="timerDigits" id="digits">'+(done?'Время вышло':'30:00')+'</div>'+
    (end||left||done?'<div class="actions">'+(!done?'<button class="primary" data-timer="'+(end?'pause':'resume')+'">'+(end?'Пауза':'Продолжить')+'</button>':'')+
    '<button data-timer="reset">Сбросить</button></div>':
    '<div class="scale">'+[15,30,60].map(n=>'<button data-min="'+n+'">'+n+' мин</button>').join('')+'</div><form id="timerForm"><label>Минуты <input id="minutes" required type="number" min="1" max="240" value="30"></label><button class="primary">Запустить</button></form>')+
    '<p class="caption">Когда время закончится, значок Vela на панели задач замигает.</p>'
}
function tick(){
  const t=timerState, seconds=Math.max(0,Math.ceil((t.end?t.end-Date.now():t.left||0)/1000))
  const value=t.done?'Время вышло':String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
  const count=$('#countdown')
  count.hidden=!(t.end||t.left||t.done)
  if(count.textContent!==value)count.textContent=value
  if($('#digits')&&!count.hidden)$('#digits').textContent=value
}
function syncTimer(t){
  timerState=t
  clearInterval(interval)
  if(t.end)interval=setInterval(tick,1000)
  if(mode==='timer')draw()
  tick()
}
function extraPanel(){
  switch(mode){
    case 'addons':return addonList()
    case 'themes':return themesUI()
    case 'resources':return resources()
    case 'sleepers':return heading('Вкладки')+
      '<div class="caption">Кнопка с булавкой оставляет вкладку активной в фоне. Рядом с вкладкой показана память её процесса, который может быть общим.</div><hr><div id="tabrows"></div>'
    case 'notes':return heading('Заметки')+'<textarea id="notes" placeholder="Коды, координаты, тактика…" maxlength="12000" spellcheck="false">'+esc(prefs.note)+'</textarea><div class="caption">Сохраняются на этом устройстве</div>'
    case 'timer':return timerUI()
    default:return ''
  }
}
// Previews are transient renderer state. Only clicks send a change to the profile.
document.addEventListener('pointerover',e=>{
  const tile=e.target.closest('[data-theme]')
  if(tile && mode==='themes')skin(tile.dataset.theme)
})
document.addEventListener('pointerout',e=>{
  const tile=e.target.closest('[data-theme]')
  if(tile && !tile.contains(e.relatedTarget) && mode==='themes')skin(chosen())
})
document.addEventListener('focusin',e=>{if(e.target.dataset.theme && e.target.matches(':focus-visible'))skin(e.target.dataset.theme)})
document.addEventListener('focusout',e=>{if(e.target.dataset.theme)skin(chosen())})
window.addEventListener('blur',()=>{if(mode==='themes')skin(chosen())})
let addonMenu=-1
function canLaunch(x){return x.enabled&&(x.tab||x.popup||x.options)}
function addonIcon(x){
  return x.icon?'<img alt="" class="extIcon" src="'+esc(x.icon)+'">':icon('puzzle',20)
}
function syncPins(){
  $('#pinnedAddons').innerHTML=extensions.installed.filter(x=>x.pinned&&canLaunch(x)).map(x=>
    '<button data-addon="launch" data-index="'+x.i+'" title="'+esc(x.name)+'" aria-label="'+esc(x.name)+'">'+addonIcon(x)+'</button>').join('')
}
function specialClick(d){
  if(d.addon){
    if(d.addon==='more'){addonMenu=addonMenu===+d.index?-1:+d.index;draw();return}
    if(d.addon==='launch'||d.addon==='options')hide()
    addonMenu=-1
    act('addons',{op:d.addon,index:Number(d.index)})
  }
  if(d.section && d.section!==mode)openPanel(d.section)
  if(d.limit)act('limit',+d.limit)
  if(d.keep)act('keep',+d.keep)
  if(d.unload){confirmTab=+d.unload;updateTools()}
  if(d.discard){confirmTab=0;act('discard',+d.discard)}
  if(d.timer)act('timer',d.timer)
  if(d.min){$('#minutes').value=d.min;$('#digits').textContent=d.min+':00'}
}
function addonList(){
  const {found,busy,message,installed}=extensions
  const op=(type,text,i='',attrs='')=>'<button data-addon="'+type+'" data-index="'+i+'" '+(busy?'disabled':'')+' '+attrs+'>'+text+'</button>'
  const feedback=busy?'Подождите…':message
  const title=heading(found?'Импорт расширений':'Расширения')
  const info=feedback?'<div class="feedback">'+esc(feedback)+'</div>':''
  if(found)return title+op('list',icon('back',16)+' К списку','','class="row"')+info+
    (found.length?found.map(x=>'<div class="addon"><div class="addonTitle"><span>'+esc(x.name)+'</span>'+op('import','Добавить',x.i)+'</div><small>'+esc(x.from)+' · '+esc(x.version)+'</small></div>').join(''):
    '<p class="empty">Локальные расширения не найдены.</p>')
  const rows=installed.map(x=>{
    const launch=canLaunch(x),extra=addonMenu===x.i
    const hint=x.error||(!x.enabled?'Выключено':x.tab?'Открыть во вкладке':x.popup?'Открыть':x.options?'Параметры':'Без окна запуска')
    const pin=x.pinned?'Открепить от панели':'Закрепить на панели'
    return '<div class="extLine">'+op(launch?'launch':'more',addonIcon(x)+'<span class="clip">'+esc(x.name)+'<small>'+esc(hint)+'</small></span>',x.i,'class="extRun" title="'+esc(x.name)+'"')+
      (launch?op('pin',icon('pin',17),x.i,'class="extTool" title="'+pin+'" aria-label="'+pin+'" aria-pressed="'+x.pinned+'"'):'')+
      op('more',icon('more',17),x.i,'class="extTool" aria-label="Действия" title="Действия" aria-expanded="'+extra+'"')+'</div>'+
      (extra?'<div class="extMore"><small>v'+esc(x.version)+'</small>'+op('toggle',x.enabled?'Отключить':'Включить',x.i)+
        (x.options?op('options','Параметры',x.i):'')+op('remove','Удалить',x.i,'class="danger"')+'</div>':'')
  }).join('')
  return title+rows+info+(rows?'<hr>':'')+
    '<button data-catalog="open" class="catalog">'+icon('puzzle')+'Открыть Chrome Web Store'+icon('right',16)+'</button>'+
    '<details class="otherSources" '+(rows?'':'open')+'><summary>По ссылке, из папки или браузера</summary>'+
    '<form class="store-form" id="storeForm"><input required type="url" id="storeLink" placeholder="Ссылка на расширение"><button class="primary" '+(busy?'disabled':'')+'>Добавить</button></form>'+
    '<div class="scale">'+op('folder','Из папки')+op('scan','Из браузера')+'</div></details><hr>'+
    row('gear','Управление расширениями','data-manage="addons"')
}
