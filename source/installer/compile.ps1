param(
    [Parameter(Mandatory=$true)][string]$Build,
    [Parameter(Mandatory=$true)][string]$Output,
    [switch]$Preview
)
$ErrorActionPreference = 'Stop'
$p = (Resolve-Path $Build).Path
$s = $PSScriptRoot
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
if ((Get-Content "$p\Product.cs" -Raw) -notmatch 'Name="Vela"') { throw 'Expected a production MSI' }
if ((Get-Content "$s\Payload.cs" -Raw) -notmatch (Get-FileHash "$p\app.gz").Hash) { throw 'Unexpected app package' }
$flags = @(
    '/nologo', '/codepage:65001', '/t:winexe', '/platform:x64', '/optimize+', '/r:System.IO.Compression.dll',
    '/r:System.Xaml.dll', "/r:$framework\WPF\PresentationFramework.dll", "/r:$framework\WPF\PresentationCore.dll",
    "/r:$framework\WPF\WindowsBase.dll", "/win32icon:$s\..\app\vela.ico",
    "/resource:$s\Setup.xaml,Setup.xaml", "/resource:$p\cover.jpg,cover.jpg", "/resource:$p\Vela.msi,Vela.msi",
    "/resource:$p\brand.gz,brand.gz", "/out:$Output"
)
if ($Preview) { $flags += '/define:PREVIEW' }
& "$framework\csc.exe" @flags "$s\Engine.cs" "$s\Payload.cs" "$s\Setup.cs" "$p\Product.cs" "$p\Hashes.cs"
if ($LASTEXITCODE) {throw 'Compilation failed'}
if ((Get-Item $Output).Length -gt 20000000) {throw '20 MB size limit exceeded'}
Get-Item $Output | Select-Object Name,Length
