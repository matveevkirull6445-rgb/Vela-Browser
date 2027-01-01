# Установщик Vela

Для сборки нужны Windows x64, .NET Framework 4.8, Node.js 24, ImageMagick 7 с командой `magick.exe` и [WiX Toolset 3.14.1](https://github.com/wixtoolset/wix3/releases/tag/wix3141rtm). Распакуйте `wix314-binaries.zip` в отдельную папку, например рядом с каталогом исходников в `wix`.

Сначала в корне исходников выполните `npm.cmd ci`, `npm.cmd test` и `npm.cmd run build`. Для новой сборки используйте пустую рабочую папку. Все команды ниже выполняются в том же каталоге исходников.

```powershell
$stage = Join-Path (Get-Location) '../installer-build'
New-Item -ItemType Directory -Path $stage
node installer/prepare.js $stage
node installer/package.js $stage
& ../wix/candle.exe -nologo -out "$stage/Vela.wixobj" "$stage/Vela.wxs"
& ../wix/light.exe -nologo -sval -spdb -out "$stage/Vela.msi" "$stage/Vela.wixobj"
Get-FileHash "$stage/app.gz" -Algorithm SHA256
(Get-Item "$stage/app.gz").Length
```

`prepare.js` кодирует копии обоев в WebP, создаёт app.asar, упаковывает его в app.gz и сохраняет изменения ресурсов значка и версии для Windows в brand.gz. Файлы установки приложения перечислены в MSI. Версии движка, npm-зависимостей и ресурсов должны соответствовать сборке.

Перед компиляцией проверьте `installer/Payload.cs`. Он содержит URL конкретного коммита, размер и SHA-256 опубликованного app.asar.gz. Если байты локального app.gz отличаются, загрузите свой пакет в собственный репозиторий и укажите его неизменяемый URL, размер и хеш. Контрольная сумма распакованного app.asar берётся из созданного файла Hashes.cs. Для собственного выпуска также обновите версию и ProductCode в package.js. Не переиспользуйте идентификаторы Vela для другого приложения.

```powershell
& ./installer/compile.ps1 -Build $stage -Output "$stage/VelaSetup.exe"
```

В установщик включены интерфейс, MSI и данные ресурсов Windows. Код браузера загружается с GitHub, движок берётся из официального релиза Electron либо из локального архива соответствующей версии. Оба пакета проверяются по SHA-256. Установка использует каталог `%LOCALAPPDATA%\Programs\Vela`. Удаление выполняется через список приложений Windows. Профили пользователей при этом сохраняются.
