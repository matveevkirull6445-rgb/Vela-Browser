'use strict'
const shapes={
  more:'M12 5h.01M12 12h.01M12 19h.01M13 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm0 7a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm0 7a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  private:'M2 12h20M6 12l2-8 4 1 4-1 2 8M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm-12 0q3-3 6 0',
  shield:'M12 2c2 2 5 3 9 4 0 8-2 12-9 16-7-4-9-8-9-16 4-1 7-2 9-4Zm-4 9 3 3 5-5',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.4',
  print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6Zm11-3h1',
  puzzle:'M4 5h5a3 3 0 1 1 6 0h4v5a3 3 0 1 1 0 6v4h-5a3 3 0 0 0-6 0H4v-5a3 3 0 0 0 0-6Z',
  gauge:'M4 19a10 10 0 1 1 16 0ZM12 14l5-6M5 13h1m1-5 1 1m4-4v1m6 7h1M13 14a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  timer:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 14l3-4m-5-8h4m-2 0v3m6 3 2-2',
  pin:'m10 3 11 11m-2-2-6 4-1 4-8-8 4-1 4-6M8 16l-5 5',
  notes:'M5 3h14a1 1 0 0 1 1 1v11l-6 6H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm9 18v-6h6M8 8h8m-8 4h5',
  image:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 13 5-5 4 4 4-6 5 6M10 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  chip:'M5 5h14v14H5ZM9 9h6v6H9ZM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  ram:'M2 5h20v12H2ZM5 17v2m4-2v2m6-2v2m4-2v2M6 9v4m4-4v4m4-4v4m4-4v4',
  tabs:'M3 7h14v14H3Zm4-4h14v14M3 11h14',
  eject:'M12 3v12m-5-5 5 5 5-5M4 20h16',
  back:'M20 12H4m7-7-7 7 7 7',forward:'M4 12h16m-7-7 7 7-7 7',right:'M9 6l6 6-6 6',down:'M6 9l6 6 6-6',
  reload:'M20 10a8 8 0 1 0-1.6 7M20 4v6h-6',home:'M3 10l9-7 9 7v9a2 2 0 0 1-2 2h-5v-7h-4v7H5a2 2 0 0 1-2-2Z',
  plus:'M5 12h14M12 5v14',close:'M5 5l14 14M5 19 19 5',min:'M4 12h16',max:'M5 5h14v14H5Z',restore:'M8 8h12v12H8ZM4 16V4h12',
  game:'M8 5h8c3 0 3.8 2 4.5 5l1.5 7c.5 3-2.5 4-4.1 2l-2.5-3h-6.8l-2.5 3C4.5 21 1.5 20 2 17l1.5-7C4.2 7 5 5 8 5ZM6 10.5h4M8 8.5v4m7-1.2h.3M17.5 9h.3',
  gear:'M4 7h3m4 0h9M4 17h9m4 0h3M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  menu:'M4 6h16M4 12h16M4 18h16',get:'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  star:'m12 3 2.9 5.9 6.5 1-4.7 4.6 1.1 6.4-5.8-3-5.8 3 1.1-6.4-4.7-4.6 6.5-1Z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3q-8 9 0 18 8-9 0-18',
  lock:'M7 10V8a5 5 0 0 1 10 0v2M5 10h14v10H5Z',check:'m4 12 5 5L20 6',
  history:'M3 4v6h6M3 10a9 9 0 1 1 1.5 7M12 7v5l3 2',
  sleep:'M20.5 14a9 9 0 0 1-10-11A9 9 0 1 0 20.5 14Z',
  sound:'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 6q6 6 0 12',
  mute:'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5',
  warn:'M12 9v4m0 3v.2M11 4a1.2 1.2 0 0 1 2 0l9 15q.5 1.5-1 1.5H3Q1.5 20.5 2 19Z',
  edit:'M4 16 17 3l4 4L8 20l-5 1Zm10-10 4 4',folder:'M3 5h7l2 2h9v12H3Z',full:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6'
}
function icon(name,size=19){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[name]+'"/></svg>'
}
const logos={
  discord:'<path fill="#8993ff" d="M5 4q2-1 4-1l.6 1.4q2.4-.5 4.8 0L15 3q2 0 4 1 4 5 4.5 13-2.5 2-6 3l-1.3-2 2.2-1.2-.5-.4q-5.9 2.6-11.8 0l-.5.4 2.2 1.2-1.3 2q-3.5-1-6-3Q1 9 5 4Z"/><g fill="#191820"><ellipse cx="8" cy="12" rx="1.9" ry="2.3"/><ellipse cx="16" cy="12" rx="1.9" ry="2.3"/></g>',
  twitch:'<path fill="#a873ff" d="M3 1h20v14l-6 5h-5l-4 4v-4H2V5Z"/><path fill="#f3eaff" d="M6 3h15v11l-4 3h-5l-3 3v-3H6Z"/><path stroke="#5325a3" stroke-width="2" d="M12 6v6m5-6v6"/>',
  faceit:'<path fill="#ff661e" d="M0 10h16l7-9v21Z"/>',
  youtube:'<rect x="0" y="4" width="24" height="16" rx="5" fill="#ff153a"/><path fill="white" d="M10 8.5v7l6-3.5Z"/>',
  telegram:'<circle cx="12" cy="12" r="12" fill="#2aabee"/><path fill="white" d="M4.6 11.6 18 6.3q1-.3.8.9l-2.1 10.3q-.2 1-1.2.5l-5-3.7q-.5-.4 0-.9l5.2-4.8q.4-.5-.3-.1l-6.8 4.3q-.5.3-1.3.1l-2.7-.8q-.6-.2 0-.5"/>',
  vk:'<rect width="24" height="24" rx="7" fill="#1683ff"/><path fill="white" d="M3 6.7h3C6.3 11 8.3 13.8 10.3 14.3V6.7h2.9v4.4c2.1-.2 4.3-2.5 4.9-4.4h2.8c-.5 2.3-2.5 4.6-4 5.5 1.5.7 4 3.1 4.6 5.5h-3.2c-.7-2-2.6-3.8-5.1-4.1v4.1h-.4C6.9 17.7 3.4 13.9 3 6.7Z"/>',
  steam:'<circle cx="12" cy="12" r="12" fill="#143d62"/><g stroke="white" fill="none"><circle cx="15.8" cy="8.5" r="4.3" stroke-width="1.8"/><circle cx="15.8" cy="8.5" r="2.6"/><path stroke-width="3" d="m0 12 8 3.6"/><circle cx="7.5" cy="15.9" r="3.3" stroke-width="1.4"/></g><path fill="white" d="m7.4 12.5 4.1-5 5 5-5.9 4.7Z"/>',
  github:'<path fill="white" d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.2.8-.6V21c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.3 1.8 1.3 1.1 1.9 2.8 1.4 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.3.5-2.4 1.3-3.2-.1-.3-.5-1.6.1-3.3 0 0 1-.3 3.4 1.2a11 11 0 0 1 5.9 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 3 .1 3.3.9.9 1.3 1.9 1.3 3.2 0 4.7-2.8 5.7-5.5 6 .5.4.8 1.1.8 2.2v3.3c0 .4.2.7.8.6A12 12 0 0 0 12 .5"/>',
  google:'<path fill="#4285f4" d="M23.5 12.3q0-1.2-.2-2.3H12v4.5h6.4q-.5 2.2-2.4 3.5v3h3.9c2.4-2.2 3.6-5.1 3.6-8.7"/><path fill="#34a853" d="M12 24q4.9 0 8-3l-4-3q-1.5 1.1-4 1.1a7 7 0 0 1-6.7-4.9h-4V17A12 12 0 0 0 12 24"/><path fill="#fbbc05" d="M5.3 14.2a7 7 0 0 1 0-4.4V6.7H1.2A12 12 0 0 0 1.3 17.3Z"/><path fill="#ea4335" d="M12 4.9q2.9 0 4.9 1.9l3.5-3.5A12 12 0 0 0 1.2 6.7l4.1 3.1A7 7 0 0 1 12 4.9"/>',
  yandex:'<circle cx="12" cy="12" r="12" fill="#fc3f1d"/><text x="6" y="19" font-size="19" fill="white">Я</text>',
  duck:'<circle cx="12" cy="12" r="12" fill="#ee6137"/><text x="5" y="18" font-size="16">🦆</text>',
  bing:'<path fill="#48cafa" d="M5 0l5 2v14l6-3-4-2-2-5 10 4v7l-11 7-4-3Z"/>',
  brave:'<path fill="#fb5c16" d="M3 2h18l2 5-3 12-8 5-8-5L1 7Z"/><text x="6" y="17" font-size="15" font-weight="700" fill="white">B</text>'
}
function logo(key,size=28){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24">'+logos[key]+'</svg>'
}
