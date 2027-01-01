'use strict'
const catalog='https://chromewebstore.google.com/category/extensions?hl=ru'
let section='appearance', library='history'
function syncStore(){
  const el=$('#storeAction')
  el.hidden=!state?.storeId||state.incognito
  const existing=extensions.installed.some(x=>x.storeId===state?.storeId)
  el.textContent=existing?'Уже в Vela':extensions.busy?'Проверка…':'Установить в Vela'
  el.disabled=!!extensions.busy
  el.onclick=()=>{
    if(mode!=='addons')openPanel('addons')
    if(!existing)act('storeInstall')
  }
}
function settingsPages(){
  return {
    appearance:['image','Внешний вид','цвет темы фон обои часы кнопка масштабы ссылки оформление вкладки дизайн'],
    start:['home','При запуске','старт домашняя страница восстановить вкладки адрес окно'],
    search:['search','Поисковая система','поиск google яндекс duckduckgo bing brave строка'],
    privacy:['shield','Конфиденциальность','инкогнито приватность удалить очистка история cookie кэш кеш безопасность разрешения сайтов камера микрофон местоположение'],
    speed:['gauge','Производительность','память процессор игровой режим железо заморозка пауза звук экономия скорость интернет ресурсы'],
    addons:['puzzle','Расширения','магазин chrome web store плагины импорт'],
    library:['history','История и закладки','избранное сохранённые сайты'],
    downloads:['get','Загрузки','папка файлы сохранить скачивание'],
    system:['gear','Система и языки','ускорение графика язык русский английский правописание орфография'],
    about:['info','О браузере Vela','версия chromium electron сочетания клавиш']
  }
}
function goSection(key){
  if(!Object.hasOwn(settingsPages(),key))return
  section=key
  $('#filter').value=''
  $('#preferences').scrollTop=0
  if(state?.settings)paintOptions()
}
function cfgRow(label,text,control){
  return '<div class="setting-row"><div><strong>'+label+'</strong>'+(text?'<p>'+text+'</p>':'')+'</div>'+control+'</div>'
}
function settingButton(text,key){return '<button class="cfgButton" data-option="'+key+'">'+text+'</button>'}
function cfgToggle(k,label,text=''){
  return cfgRow(label,text,'<button role="switch" aria-label="'+label+'" aria-checked="'+!!prefs[k]+'" data-switch="'+k+'" class="toggle '+(prefs[k]?'on':'')+'"></button>')
}
function cfgSelect(k,label,values,description=''){
  return cfgRow(label,description,'<select aria-label="'+label+'" data-select="'+k+'">'+Object.entries(values).map(([v,n])=>'<option value="'+esc(v)+'" '+(String(prefs[k])===v?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>')
}
function group(heading,content){return (heading?'<h3>'+heading+'</h3>':'')+'<section class="setting-group">'+content+'</section>'}
function sectionBody(k){
  const priv=state.incognito
  switch(k){
    case 'appearance':
      return '<div class="theme-hero"><div><div class="eyebrow">'+(prefs.game?'Игровой режим':'Обычный режим')+'</div><h2>'+esc(themes[chosen()].name)+'</h2>'+settingButton('Выбрать тему','themes')+'</div></div>'+
        group('Стартовая страница',cfgToggle('links','Быстрые ссылки','Для каждого режима можно выбрать свои сайты.')+cfgToggle('clock','Часы и дата'))+
        group('Панель браузера',cfgToggle('showHome','Кнопка «Домой»')+cfgSelect('zoom','Масштаб страниц',Object.fromEntries([75,80,90,100,110,125,150,175,200].map(n=>[n,n+' %']))))
    case 'start':
      return (priv?'':group('Открывать при запуске',[
        ['new','Новую вкладку','Показывать выбранную тему и быстрые ссылки.'],
        ['restore','Ранее открытые вкладки','До 40 адресов из последнего закрытого окна. Вкладки загружаются по мере открытия.'],
        ['url','Домашнюю страницу','Если адрес не указан, откроется новая вкладка.']
      ].map(([v,n,d])=>'<label class="choice"><input name="startup" type="radio" value="'+v+'" '+(prefs.startup===v?'checked':'')+'><span>'+n+'<small>'+d+'</small></span></label>').join('')))+
        group('Домашняя страница','<form class="settings-form" id="homeForm"><input aria-label="Адрес домашней страницы" id="homeURL" placeholder="Например, example.com" value="'+esc(prefs.homeURL)+'"><button class="primary">Сохранить</button></form><p class="subnote">Оставьте поле пустым, чтобы кнопка «Домой» открывала новую вкладку.</p>')
    case 'search':
      return group('Поиск в адресной строке и новой вкладке',Object.entries(engines).map(([key,title])=>'<label class="choice">'+logo(key,23)+'<span>'+title+'</span><input type="radio" name="engine" value="'+key+'" '+(prefs.engine===key?'checked':'')+'></label>').join(''))
    case 'privacy':
      return group('',cfgRow('Окно инкогнито','Отдельный сеанс без записи истории и без расширений.',settingButton('Открыть','private'))+
        (priv?'':cfgToggle('saveHistory','Сохранять историю посещений','До 250 адресов на устройстве. Восстановление вкладок настраивается отдельно.')))+
        group('Очистка данных за всё время','<form id="cleanup">'+(priv?'':'<label><input type="checkbox" value="history">История посещений</label>')+
        '<label><input type="checkbox" value="cookies">Cookie и данные сайтов</label><label><input type="checkbox" value="cache">Кэш страниц</label><button class="cfgButton">Удалить выбранное</button></form>')+
        group('Разрешения сайтов',cfgToggle('popupBlock','Блокировать всплывающие окна')+
        cfgSelect('media','Камера и микрофон',{deny:'Запрещать',ask:'Спрашивать'},'Для активной HTTPS-страницы. Разрешение на один запрос.')+
        cfgSelect('location','Местоположение',{deny:'Запрещать',ask:'Спрашивать'}))
    case 'speed':
      return group('Фоновые вкладки',cfgSelect('saver','Пауза при бездействии',{0:'Выключена',1:'Через 1 минуту',5:'Через 5 минут',15:'Через 15 минут',30:'Через 30 минут',60:'Через час'},'В обычном режиме. Вкладки с аудио продолжают работать.'))+
        group('Игровая панель',cfgToggle('game','Игровой режим','Включает боковую панель и отдельное оформление. Ctrl+G.')+
        cfgToggle('freeze','Приостанавливать фоновые страницы')+cfgToggle('quiet','Отключать звук фоновых вкладок')+
        cfgSelect('limit','Лимит загрузки на вкладку',{0:'Без ограничения',1:'1 Мбит/с',5:'5 Мбит/с',10:'10 Мбит/с',25:'25 Мбит/с'},'Только в игровом режиме.')+
        (prefs.game?cfgRow('Исключения и выгрузка вкладок','Сохраните изменения на странице перед выгрузкой.',settingButton('Вкладки','sleepers')):''))
    case 'addons':
      return priv?group('',cfgRow('В инкогнито расширения отключены','Для установки откройте обычное окно.',settingButton('Новое окно','window'))):
      group('',cfgRow('Chrome Web Store','Откройте страницу расширения и нажмите «Установить в Vela» справа от адреса.',settingButton('В магазин','catalog'))+
      cfgRow('Установка по ссылке или из папки','Доступен импорт из других браузеров на этом компьютере.',settingButton('Добавить','addons')))+
      group('Установленные расширения · '+extensions.installed.length,extensions.installed.map(x=>cfgRow(esc(x.name),esc(x.version)+(x.storeId?' · Chrome Web Store':' · Локальная копия')+(x.error?' · '+esc(x.error):''),
        '<div class="extBtns">'+(canLaunch(x)?'<button class="cfgButton" data-popup="'+x.i+'">'+(x.tab?'Запустить':x.popup?'Открыть':'Параметры')+'</button>':'')+'<button class="toggle '+(x.enabled?'on':'')+'" role="switch" aria-label="Включить расширение" aria-checked="'+x.enabled+'" data-extension="'+x.i+'"></button></div>')).join('')||'<p class="subnote">Установленных расширений пока нет.</p>')+
      '<p class="subnote">Поддерживается часть API Chrome. Vela проверяет подписи пакетов магазина. Автоматическое обновление расширений не предусмотрено.</p>'
    case 'downloads':
      return group('Сохранение файлов',cfgRow('Папка загрузок',esc(prefs.folder),settingButton('Изменить','folder'))+
        (!priv?cfgToggle('askDownload','Всегда спрашивать, куда сохранить файл','При совпадении имён и для исполняемых файлов появится диалог сохранения.'):'')+
        cfgRow('Загрузки текущего окна','Список очищается при закрытии окна.',settingButton('Показать','downloads')))
    case 'system':
      return group('Проверка орфографии',cfgSelect('spelling','Язык словаря',{off:'Выключена','ru-RU':'Русский','en-US':'Английский',both:'Оба языка'},'Применяется к новым вкладкам. Может потребоваться загрузка словарей.'))+
      (priv?'':group('Система',cfgToggle('acceleration','Аппаратное ускорение','Вступит в силу после перезапуска всех окон Vela.')))
    case 'library':
      return '<div class="libtabs"><button class="'+(library==='history'?'on':'')+'" data-lib="history">История</button><button class="'+(library==='stars'?'on':'')+'" data-lib="stars">Закладки</button></div>'+
        '<input type="search" id="librarySearch" placeholder="Найти по названию или адресу"><div id="libraryList"></div>'
    case 'about':
      return group('',cfgRow('Vela 0.3.2','Chromium '+esc(version)+' · Electron 45.8.3 · Windows x64','<span class="mark"></span>'))+
        group('Сочетания клавиш',[
        ['Новое окно','Ctrl+N'],['Окно инкогнито','Ctrl+Shift+N'],['Новая вкладка','Ctrl+T'],['Вернуть закрытую вкладку','Ctrl+Shift+T'],
        ['Настройки','Ctrl+,'],['Очистка данных','Ctrl+Shift+Delete'],['Игровой режим','Ctrl+G'],['Печать','Ctrl+P'],['Загрузки','Ctrl+J'],['История','Ctrl+H'],['Закладки','Ctrl+B']
        ].map(([label,key])=>cfgRow(label,'','<kbd>'+key+'</kbd>')).join(''))
  }
}
function drawLibrary(){
  if(!$('#libraryList'))return
  const query=$('#librarySearch').value.toLowerCase()
  const rows=prefs[library].map((x,i)=>{
    if(!(x.title+' '+x.url).toLowerCase().includes(query))return ''
    return '<div class="list"><button class="clip" data-libgo="'+i+'">'+esc(x.title)+'<small>'+(x.time?new Date(x.time).toLocaleString('ru')+' · ':'')+esc(x.url)+'</small></button>'+button('close','Удалить','data-libremove="'+i+'"')+'</div>'
  }).join('')
  $('#libraryList').innerHTML=rows||'<p class="empty">Список пуст</p>'
}
function paintOptions(){
  const q=$('#filter').value.trim().toLowerCase()
  const pages=Object.entries(settingsPages())
  const match=pages.filter(([,a])=>!q||a.slice(1).join(' ').toLowerCase().includes(q))
  if(!match.some(([k])=>k===section)&&match.length)section=match[0][0]
  $('#sectionList').innerHTML=match.map(([k,[symbol,title]])=>'<button data-page="'+k+'" class="'+(k===section?'current':'')+'">'+icon(symbol,18)+title+'</button>').join('')
  $('#options').innerHTML=match.length?'<h2>'+settingsPages()[section][1]+'</h2>'+(state.incognito?'<p class="privateNote">Изменения действуют только в этом окне инкогнито.</p>':'')+sectionBody(section):'<p class="empty">Нет подходящих разделов</p>'
  drawLibrary()
}
document.addEventListener('input',e=>{
  if(e.target.id==='filter')paintOptions()
  if(e.target.id==='librarySearch')drawLibrary()
})
document.addEventListener('change',e=>{
  if(!e.target.closest('#preferences'))return
  const el=e.target,k=el.dataset.select
  if(el.name==='engine')act('engine',el.value)
  if(el.name==='startup')act('setting',{key:'startup',value:el.value})
  if(k==='limit')act('limit',+el.value)
  else if(k)act('setting',{key:k,value:['zoom','saver'].includes(k)?+el.value:el.value})
})
document.addEventListener('submit',e=>{
  if(e.target.id==='homeForm')act('setting',{key:'homeURL',value:$('#homeURL').value.trim()})
  if(e.target.id==='cleanup'){
    const selected=[...e.target.querySelectorAll('input:checked')].map(x=>x.value)
    if(selected.length)act('purge',selected)
    else notice('Выберите данные для удаления')
  }
})
document.addEventListener('click',e=>{
  const b=e.target.closest('#preferences button')
  if(!b)return
  const d=b.dataset
  if(d.page)goSection(d.page)
  if(d.switch){
    if(['links','clock','game','freeze','quiet'].includes(d.switch))act(d.switch)
    else act('setting',{key:d.switch,value:!prefs[d.switch]})
  }
  if(d.option){
    if(['addons','themes','downloads','sleepers'].includes(d.option))openPanel(d.option)
    else if(d.option==='catalog')act('open',catalog)
    else act(d.option)
  }
  if(d.extension)act('addons',{op:'toggle',index:+d.extension})
  if(d.popup)act('addons',{op:'launch',index:+d.popup})
  if(d.lib){library=d.lib;paintOptions()}
  if(d.libgo)act('open',prefs[library][d.libgo].url)
  if(d.libremove)act(library==='stars'?'removeStar':'forget',prefs[library][d.libremove].url)
})
