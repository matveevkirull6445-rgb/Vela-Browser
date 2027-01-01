'use strict'
const engines = {
  google: ['Google', 'https://www.google.com/search?q='],
  yandex: ['Яндекс', 'https://yandex.ru/search/?text='],
  duck: ['DuckDuckGo', 'https://duckduckgo.com/?q='],
  bing: ['Bing', 'https://www.bing.com/search?q='],
  brave: ['Brave', 'https://search.brave.com/search?q=']
}
function safe(url) {
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) && !u.username && !u.password
  } catch { return false }
}
function resolve(input, engine) {
  const q = String(input).trim()
  if (!q || q.length > 16384) return ''
  const local = /^(localhost|127(?:\.\d+){3}|\[::1\])(:\d+)?([/?#]|$)/i.test(q)
  const explicit = /^https?:\/\//i.test(q)
  const domain = /^([^\s/:?#]+\.[^\s/:?#]+|\[[0-9a-f:]+\])(:\d+)?([/?#]|$)/i.test(q)
  if (local || explicit || domain) {
    const u = explicit ? q : (local ? 'http://' : 'https://') + q
    return safe(u) ? new URL(u).href : ''
  }
  if (/^(?:\w+:\/\/|javascript:|data:|file:|blob:|about:|vbscript:|https?:)/i.test(q)) return ''
  return engine && Object.hasOwn(engines,engine) ? engines[engine][1] + encodeURIComponent(q.toWellFormed()) : ''
}
const shortcuts = [
  ['YouTube','https://www.youtube.com/','youtube'],
  ['Telegram','https://web.telegram.org/','telegram'],
  ['VK','https://vk.com/','vk'],
  ['Steam','https://store.steampowered.com/','steam'],
  ['GitHub','https://github.com/','github']
].map(([title,url,logo])=>({title,url,logo}))
const gamingLinks=[
  shortcuts[3],
  {title:'Discord',url:'https://discord.com/app',logo:'discord'},
  {title:'Twitch',url:'https://www.twitch.tv/',logo:'twitch'},
  shortcuts[0],
  {title:'FACEIT',url:'https://www.faceit.com/',logo:'faceit'}
]
function policy(tab,active,settings,silent){
  const background=(!active || tab.home) && !tab.keep && settings.game
  return {
    muted:!!(tab.muted || (settings.game && silent) || (background && settings.quiet)),
    sleep:!!(background && settings.freeze && !tab.busy && !tab.error)
  }
}
function meter(metrics){
  let cpu=0,kb=0
  const processes={}
  for(const p of metrics){
    const bytes=p.memory.privateBytes ?? p.memory.workingSetSize
    kb+=bytes
    cpu+=p.cpu.percentCPUUsage
    processes[p.pid]=Math.round(bytes/1024)
  }
  return {cpu:Math.round(cpu*10)/10,mb:Math.round(kb/1024),processes}
}
module.exports={engines,safe,resolve,shortcuts,gamingLinks,policy,meter}
