'use strict'
const fs=require('node:fs'),path=require('node:path')
const {pipeline}=require('node:stream/promises')
const crypto=require('node:crypto')
// Chromium components/crx_file/crx_verifier.cc, production Web Store signing key fingerprint.
const publisher='61f7f2a6bfcf74cd0bc1fe2497cc9b04254c658f79f2145392867ea8366367cf'
const validId=id=>typeof id==='string'&&/^[a-p]{32}$/.test(id)
function listing(value){
  try{
    const url=new URL(value)
    if(url.origin!=='https://chromewebstore.google.com'||url.username||url.password)return ''
    return url.pathname.match(/^\/detail\/(?:[^/]+\/)?([a-p]{32})\/?$/)?.[1]||''
  }catch{return ''}
}
function check(ok,msg='Не удалось проверить подпись пакета Chrome Web Store.'){
  if(!ok)throw Error(msg)
}
// The current CRX3 messages contain length-delimited fields only. Fail closed on unexpected encodings.
function fields(bytes){
  let i=0
  function uint(){
    let n=0
    for(let shift=0;shift<=28;shift+=7){
      check(i<bytes.length)
      const b=bytes[i++]
      n+=(b&127)*2**shift
      if(b<128)return n
    }
    throw Error('Неверный заголовок расширения.')
  }
  const map=new Map()
  while(i<bytes.length){
    const tag=uint(),len=uint()
    check(tag>0&&tag%8===2&&len<=bytes.length-i)
    const key=Math.floor(tag/8)
    if(!map.has(key))map.set(key,[])
    const list=map.get(key)
    check(list.length<12)
    list.push(bytes.subarray(i,i+len));i+=len
  }
  return k=>map.get(k)||[]
}
function one(a){check(a.length===1);return a[0]}
function verifyCRX(file,id){
  check(validId(id)&&file.length>16&&file.toString('ascii',0,4)==='Cr24'&&file.readUInt32LE(4)===3)
  const offset=12+file.readUInt32LE(8)
  check(offset<file.length&&offset<1024*1024)
  const archive=file.subarray(offset),header=fields(file.subarray(12,offset))
  const signed=one(header(10000)),rawId=one(fields(signed)(1))
  const wanted=Buffer.from([...id].map(c=>(c.charCodeAt(0)-97).toString(16)).join(''),'hex')
  check(wanted.equals(rawId))
  const len=Buffer.alloc(4)
  len.writeUInt32LE(signed.length)
  let publisherOK=false,developer
  for(const kind of [2,3])for(const entry of header(kind)){
    const proof=fields(entry),key=one(proof(1)),signature=one(proof(2))
    const digest=crypto.createHash('sha256').update(key).digest()
    const pub=crypto.createPublicKey({key,format:'der',type:'spki'})
    check(pub.asymmetricKeyType===(kind===2?'rsa':'ec'))
    const verifier=crypto.createVerify('SHA256')
    verifier.update(Buffer.from('CRX3 SignedData\0'));verifier.update(len);verifier.update(signed);verifier.update(archive)
    check(verifier.verify(pub,signature))
    if(digest.toString('hex')===publisher)publisherOK=true
    if(digest.subarray(0,16).equals(wanted))developer=key
  }
  check(publisherOK&&developer)
  return {archive,key:developer.toString('base64')}
}
async function download(id,version){
  check(validId(id))
  const query=new URLSearchParams({response:'redirect',prodversion:version,acceptformat:'crx3',x:'id='+id+'&installsource=ondemand&uc'})
  let url=new URL('https://clients2.google.com/service/update2/crx?'+query)
  const signal=AbortSignal.timeout(60000)
  for(let n=0;n<5;n++){
    check(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
      ['clients2.google.com','clients2.googleusercontent.com','storage.googleapis.com','redirector.gvt1.com'].includes(url.hostname))
    const res=await fetch(url,{signal,redirect:'manual',credentials:'omit'})
    if([301,302,303,307,308].includes(res.status)){
      await res.body?.cancel()
      url=new URL(res.headers.get('location'),url);continue
    }
    check(res.status===200&&res.body,'Магазин не предоставил это расширение для данной версии Chromium.')
    let total=0
    const chunks=[]
    for await(const part of res.body){
      total+=part.length
      check(total<=96*1024*1024,'Пакет больше 96 МБ.')
      chunks.push(part)
    }
    return verifyCRX(Buffer.concat(chunks),id)
  }
  throw Error('Слишком много перенаправлений магазина.')
}
async function unpack({archive,key},directory){
  const zip=await require('./vendor/yauzl').fromBufferPromise(archive,{strictFileNames:true,validateEntrySizes:true})
  let bytes=0,count=0
  try{
    for await(const entry of zip.eachEntry()){
      const f=entry.fileName,parts=f.replace(/\/$/,'').split('/')
      const mode=(entry.externalFileAttributes>>>16)&0xf000
      check(!mode||mode===0x8000||mode===0x4000)
      check(!entry.isEncrypted()&&parts.length<64&&parts.every(p=>p&&!/[<>:"\\|?*\x00-\x1f]|[ .]$|^(?:con|nul|aux|prn|com\d|lpt\d)(?:\.|$)|\.asar$/i.test(p)))
      bytes+=entry.uncompressedSize
      check(bytes<=300*1024*1024&&++count<=20000,'Слишком большой архив расширения.')
      if(f.endsWith('/')||parts[0]==='_metadata')continue
      const target=path.resolve(directory,...parts)
      check(target.startsWith(directory+path.sep))
      await fs.promises.mkdir(path.dirname(target),{recursive:true})
      const read=await zip.openReadStreamPromise(entry)
      await pipeline(read,fs.createWriteStream(target,{flags:'wx'}))
    }
  }finally{zip.close()}
  const filename=path.join(directory,'manifest.json')
  check((await fs.promises.stat(filename)).size<2000000)
  const m=JSON.parse((await fs.promises.readFile(filename,'utf8')).replace(/^\uFEFF/,''))
  check(m.manifest_version===3&&!m.theme&&!m.app,'Для установки из магазина нужен пакет расширения Manifest V3.')
  if(m.key)check(Buffer.from(m.key,'base64').equals(Buffer.from(key,'base64')))
  else await fs.promises.writeFile(filename,JSON.stringify({...m,key}))
  return m.name
}
module.exports={listing,validId,download,verifyCRX,unpack}
