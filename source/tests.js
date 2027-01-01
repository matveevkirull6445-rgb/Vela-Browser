'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {safe,resolve,engines,shortcuts}=require('./app/core')
const {policy,meter}=require('./app/core')
const themes=require('./app/themes.json')
const fs=require('node:fs'),path=require('node:path')
const {tabTarget,localPage,assetPath}=require('./app/launcher')
const {listing,verifyCRX}=require('./app/store')
test('Карточки магазина и некорректные пакеты',()=>{
  const id='aapbdbdomjkkjkaonfhkkikfgjllcleb'
  assert.equal(listing('https://chromewebstore.google.com/detail/google-translate/'+id+'?hl=ru'),id)
  for(const origin of ['http://chromewebstore.google.com','https://chromewebstore.google.com.example.org','https://user@chromewebstore.google.com']){
    assert.equal(listing(origin+'/detail/app/'+id),'')
  }
  assert.throws(()=>verifyCRX(Buffer.alloc(32),id))
})
test('Кнопка расширения открывает только постоянную локальную страницу',()=>{
  const action='chrome.action.onClicked.addListener(function(tab){chrome.tabs.create({url:"/game/index.html"});});'
  const install='chrome.runtime.onInstalled.addListener(()=>chrome.tabs.create({url:"https://example.org"}))'
  assert.equal(tabTarget(action+install),'/game/index.html')
  assert.equal(tabTarget('chrome.browserAction.onClicked.addListener(()=>chrome.tabs.create({url:chrome.runtime.getURL("start.html")}))'),'start.html')
  assert.equal(tabTarget(install),'')
  assert.equal(tabTarget('// '+action),'')
  assert.equal(tabTarget('chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:location.href}))'),'')
  assert.equal(tabTarget('chrome.action.onClicked.addListener(()=>{if(ok)chrome.tabs.create({url:"start.html"})})'),'')
  const ext={id:'a'.repeat(32),url:'chrome-extension://'+'a'.repeat(32)+'/'}
  assert.equal(localPage(ext,tabTarget(action)),ext.url+'game/index.html')
  for(const url of ['//example.org/page.html','file:///C:/test.html','https://example.org','chrome-extension://'+'b'.repeat(32)+'/index.html']){
    assert.equal(localPage(ext,url),'')
  }
  for(const file of ['../other/file','/../icon','c:/icon.png','//foo','dir/data:more','dir/.. /icon'])assert.equal(assetPath(file),'')
})
test('Для каждого сюжета есть своя картинка и миниатюра',()=>{
  assert.equal(Object.keys(themes).length,20)
  const data=new Set()
  for(const [key,theme] of Object.entries(themes)){
    if(theme.group==='quiet')continue
    const bytes=fs.readFileSync(path.join(__dirname,'app',key+'.png'))
    assert(bytes.length>10000)
    data.add(bytes.length)
    assert(fs.statSync(path.join(__dirname,'app/thumb',key+'.jpg')).size<20000)
  }
  assert.equal(data.size,12)
})
test('Исключения, пауза, громкость и режимы',()=>{
  const settings={game:true,quiet:true,freeze:true}
  const live={muted:false,sleep:false}
  assert.deepEqual(policy({},true,settings),live)
  assert.deepEqual(policy({keep:true},false,settings),live)
  assert.deepEqual(policy({},false,{...settings,game:false},true),live)
  assert.deepEqual(policy({},false,settings),{muted:true,sleep:true})
  assert.deepEqual(policy({busy:true},false,settings),{muted:true,sleep:false})
  assert.deepEqual(policy({},false,{...settings,quiet:false}),{muted:false,sleep:true})
  assert.deepEqual(policy({keep:true},false,settings,true),{muted:true,sleep:false})
  assert.equal(policy({muted:true},true,{...settings,game:false}).muted,true)
})
test('Суммирование метрик процессов',()=>{
  const metric=meter([1,2].map(pid=>({pid,memory:{privateBytes:1024*pid},cpu:{percentCPUUsage:0.25}})))
  assert.equal(metric.mb,3)
  assert.equal(metric.cpu,0.5)
})
test('Обычные адреса, локальный сервер, кириллица',()=>{
  assert.equal(resolve('  example.org/path?a=2  ','bing'),'https://example.org/path?a=2')
  assert.equal(resolve('127.0.0.1:8080/','google'),'http://127.0.0.1:8080/')
  assert.equal(resolve('localhost:3000','duck'),'http://localhost:3000/')
  assert.equal(resolve('пример.рф','google'),'https://xn--e1afmkfd.xn--p1ai/')
  assert.equal(resolve('http://example.org','google'),'http://example.org/')
})
test('Каждый поисковик получает запрос целиком',()=>{
  const text='Vela настройка + #1 & вопросы?'
  for(const [engine,[,prefix]] of Object.entries(engines)){
    const dest=new URL(resolve(text,engine))
    assert(dest.href.startsWith(prefix))
    assert.equal([...dest.searchParams.values()][0],text)
  }
})
test('Ограничение протоколов и встроенных реквизитов',()=>{
  for(const bad of ['','javascript:alert(1)','file:///C:/test','data:text/plain,abc','https://user@example.com','about:blank','ftp://example.org','https://']){
    assert.equal(resolve(bad,'duck'),'')
    assert(!safe(bad))
  }
})
test('Ссылки проверяются без поискового запроса',()=>{
  assert.equal(resolve('bad link',null),'')
  assert(shortcuts.every(x=>safe(x.url)))
})
