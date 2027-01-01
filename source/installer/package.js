'use strict'
const fs=require('node:fs'),path=require('node:path')
const out=path.resolve(process.argv[2]),qa=process.argv.includes('--qa')
const root=path.resolve(__dirname,'..','..','Vela-0.3.2')
const name=qa?'VelaSetupTest031':'Vela'
const code=qa?'{E1318C66-4225-4957-B175-BEDE5857ECFE}':'{998E9146-AF8F-4293-B14A-D5B9AC1CA721}'
const upgrade=qa?'{650A39EE-3A18-47BE-945B-32B50C975993}':'{AE6E8085-6E20-4FE1-916D-37DB8BE12CCB}'
function files(dir){
  return fs.readdirSync(dir,{withFileTypes:true}).map(file=>{
    const f=file.name,src=path.join(dir,f),id=f.replace(/[^\w]/g,'_')
    if(file.isDirectory())return '<Directory Id="dir_'+id+'" Name="'+f+'">'+files(src)+'</Directory>'
    const input=f==='app.asar'?path.join(out,f):src
    return '<Component Id="c_'+id+'" Guid="*" Win64="yes"><File Id="f_'+id+'" Source="'+input.replaceAll('&','&amp;')+'" Name="'+f+'" KeyPath="yes" /></Component>'
  }).join('\n')
}
function shortcut(place){
  const desk=place==='Desktop'
  return '<Directory Id="'+place+'Folder"><Component Id="shortcut'+place+'" Guid="*" Win64="yes" Transitive="yes">'+
    (desk?'<Condition>DESKTOPICON = 1</Condition>':'')+
    '<RegistryValue Root="HKCU" Key="Software\\'+name+'\\Setup" Name="'+place+'" Type="integer" Value="1" KeyPath="yes"/>'+
    '<Shortcut Id="link'+place+'" Name="'+name+'" Target="[#f_Vela_exe]" Arguments="[PROFILEARG]" WorkingDirectory="INSTALLFOLDER" Description="Vela Browser"/>'+
    '</Component></Directory>'
}
const tree=files(root)
const refs=[...tree.matchAll(/<Component Id="(.*?)"/g)].map(m=>'<ComponentRef Id="'+m[1]+'"/>').join('')
const wxs='<?xml version="1.0" encoding="utf-8"?>'+
'<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi"><Product Id="'+code+'" Name="'+name+'" Language="1033" Version="0.3.2" Manufacturer="Vela" UpgradeCode="'+upgrade+'">'+
'<Package InstallerVersion="500" Compressed="no" InstallScope="perUser" InstallPrivileges="limited" Platform="x64"/>'+
'<Media Id="1"/><MajorUpgrade DowngradeErrorMessage="A newer version of Vela is installed."/>'+
'<Icon Id="Vela.ico" SourceFile="'+path.join(__dirname,'..','app','vela.ico').replaceAll('&','&amp;')+'"/>'+
'<Property Id="ARPPRODUCTICON" Value="Vela.ico"/><Property Id="ARPNOMODIFY" Value="1"/><Property Id="ARPNOREPAIR" Value="1"/>'+
'<SetProperty Id="PROFILEARG" Value="--user-data-dir=&quot;[AppDataFolder]Vela-03-Preview&quot;" After="CostFinalize" Sequence="execute">USEPREVIEW = 1</SetProperty>'+
'<Directory Id="TARGETDIR" Name="SourceDir"><Directory Id="LocalAppDataFolder" Name="Local" SourceName=".">'+
'<Directory Id="ProgramRoot" Name="Programs"><Directory Id="INSTALLFOLDER" Name="'+name+'">'+tree+'</Directory></Directory></Directory>'+
'<Directory Id="AppDataFolder"/>'+shortcut('ProgramMenu')+shortcut('Desktop')+'</Directory>'+
'<Feature Id="VelaBrowser" Title="Vela" Level="1">'+refs+'<ComponentRef Id="shortcutProgramMenu"/><ComponentRef Id="shortcutDesktop"/></Feature>'+
'</Product></Wix>'
fs.writeFileSync(path.join(out,'Vela.wxs'),wxs)
fs.writeFileSync(path.join(out,'Product.cs'),'static class Product {public const string Name="'+name+'", Code="'+code+'";}')
