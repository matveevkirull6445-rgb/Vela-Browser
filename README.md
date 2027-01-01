# Vela-Browser
Vela — браузер для Windows на Chromium с игровым режимом, темами и поддержкой расширений.

## Vela 0.3.2 для Windows x64

**[Скачать установщик · 520 КБ](https://github.com/matveevkirull6445-rgb/Vela-Browser/raw/refs/heads/main/downloads/VelaSetup-0.3.2.exe)** · [Скачать ZIP с установщиком · 447 КБ](https://github.com/matveevkirull6445-rgb/Vela-Browser/raw/refs/heads/main/downloads/VelaSetup-0.3.2.zip)

[Релиз v0.3.2](https://github.com/matveevkirull6445-rgb/Vela-Browser/releases/tag/v0.3.2) · [Готовая сборка с Chromium](https://github.com/matveevkirull6445-rgb/Vela-Browser/releases/download/v0.3.2/Vela-0.3.2-Windows-x64.zip) · [Исходники ZIP](https://github.com/matveevkirull6445-rgb/Vela-Browser/releases/download/v0.3.2/Vela-0.3.2-Source.zip) · [Инструкции по сборке](source/README.md#разработка)

1. Запустите `VelaSetup-0.3.2.exe`. Если скачали ZIP, предварительно распакуйте его.
2. Нажмите «Установить». Понадобятся интернет и около 1 ГБ свободного места для временных файлов.
3. Нажмите «Открыть Vela». В дальнейшем браузер можно запустить через меню «Пуск».

![Установка Vela](downloads/Setup.png)

Установщик скачивает [пакет Vela](https://github.com/matveevkirull6445-rgb/Vela-Browser/tree/7f273eed12f6e00241a1c2ce973bae47e0300d59/packages/0.3.2) и [Electron 45.8.3 с Chromium](https://github.com/electron/electron/releases/tag/v45.8.3), сверяет SHA-256 и устанавливает браузер для текущего пользователя. Объём загрузки при первой установке составляет примерно 162 МБ. Установленная программа занимает около 380 МБ. Используется .NET Framework 4.8. Тестовая сборка без цифровой подписи и автообновлений.

## Управление

- **Вкладки.** Перетащите вкладку вниз для открытия в новом окне или на панель другого обычного окна для переноса. Эти же действия доступны по правому клику. Сеансы инкогнито изолированы друг от друга.
- **Полный экран.** F11 скрывает панели. Подведите мышь к верхнему краю для доступа к вкладкам. Esc закрывает полноэкранное видео.
- **Игровой режим.** Ctrl+G переключает режим. Ctrl+Shift+G открывает управление фоновыми вкладками, звуком и ограничением загрузки.
- **Расширения.** Откройте меню пазла и выберите Chrome Web Store. На странице расширения нажмите «Установить в Vela». Поддерживается часть API Chrome.
- **Настройки.** Нажмите Ctrl+, или откройте `vela://settings`. Ctrl+Shift+N открывает инкогнито.

## Контрольные суммы SHA-256

```text
5b51f6692a8206880d7eec017504310ddbcec657c9eaf224bfda54dc742d9d10  VelaSetup-0.3.2.exe
13fe9d308b6f0b4e46c3ab5c35757eacd31e4c9e122035d06eef702e574d92fc  VelaSetup-0.3.2.zip
```
