'use strict'
// Recognise self-contained toolbar actions without executing extension JS in Vela's main process.
function member(n){
  if(n?.type==='Identifier')return n.name
  if(n?.type==='MemberExpression'&&!n.computed)return member(n.object)+'.'+n.property.name
  return ''
}
function call(n){return n?.type==='CallExpression'?member(n.callee):''}
function tabTarget(code){
  if(typeof code!=='string'||code.length>262144||!code.includes('onClicked'))return ''
  let body
  try{body=require('./vendor/acorn').parse(code,{ecmaVersion:'latest',sourceType:'module'}).body}
  catch{return ''}
  const targets=[]
  for(const statement of body){
    const listener=statement.expression
    if(!/^(?:chrome|browser)\.(?:action|browserAction|pageAction)\.onClicked\.addListener$/.test(call(listener)))continue
    let fn=listener.arguments[0]
    if(fn?.type==='Identifier')fn=body.find(n=>n.type==='FunctionDeclaration'&&n.id?.name===fn.name)
    if(!fn||!['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(fn.type))continue
    let action=fn.body
    if(action.type==='BlockStatement'){
      const lines=action.body.filter(x=>x.type!=='EmptyStatement'&&!x.directive)
      if(lines.length!==1)continue
      action=lines[0].type==='ReturnStatement'?lines[0].argument:lines[0].expression
    }
    if(action?.type==='AwaitExpression')action=action.argument
    if(!/^(?:chrome|browser)\.(?:tabs|windows)\.create$/.test(call(action)))continue
    const arg=action.arguments[0]
    if(arg?.type!=='ObjectExpression'||arg.properties.some(p=>p.type!=='Property'||p.computed))continue
    const props=arg.properties.filter(p=>(p.key.name??p.key.value)==='url')
    if(props.length!==1)continue
    let value=props[0].value
    if(/^(?:chrome|browser)\.(?:runtime|extension)\.getURL$/.test(call(value)))value=value.arguments[0]
    if(value?.type==='Literal'&&typeof value.value==='string')targets.push(value.value)
    if(value?.type==='TemplateLiteral'&&!value.expressions.length)targets.push(value.quasis[0].value.cooked)
  }
  return targets.length===1?targets[0]:''
}
function localPage(ext,rel){
  if(typeof rel!=='string'||!rel||rel.length>2048||/[\x00-\x1f\\]/.test(rel))return ''
  try{
    const url=new URL(rel,ext.url)
    if(url.protocol!=='chrome-extension:'||url.host!==ext.id||url.username||url.password)return ''
    return url.href
  }catch{return ''}
}
function assetPath(rel){
  if(typeof rel!=='string'||rel.length>1024)return ''
  const clean=rel.replace(/^\/|^\.\//,'')
  if(clean.split('/').some(part=>!part||/[<>:"\\|?*\x00-\x1f]|[ .]$|^(?:con|nul|aux|prn|com\d|lpt\d)(?:\.|$)|\.asar$/i.test(part)))return ''
  return clean
}
module.exports={tabTarget,localPage,assetPath}
