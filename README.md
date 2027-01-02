# NO SIGNAL: 03:17

Аналоговый хорор-приключение от первого лица в эстетике PS1 / PS2 / Dreamcast.
Молл 2009 года, застрявший в 03:17. Электроника жива, людей нет. Ты — запись,
которую система пытается опознать.

Стек: чистый JavaScript (ES modules) + Three.js, **без сборки и без зависимостей
в рантайме**. Вся графика, все текстуры, весь звук и вся музыка генерируются
кодом — сторонних ассетов и чужих торговых марок в проекте нет.

---

## 1. Как запустить

### Windows: просто EXE

В репозитории лежит готовый `NO-SIGNAL-03.17.exe` (1.8 МБ, PE32+ x86-64).
Двойной клик — игра откроется отдельным окном. Внутри бинарника уже всё есть:
код игры, three.js, процедурные текстуры и музыка. Никакой установки, никакого
Python, никакого интернета. `NO-SIGNAL-03.17-windowed.exe` — то же самое без
служебного окна консоли.

Собрать себя самому:

```bash
python3 -m venv exe/.zig && exe/.zig/bin/pip install ziglang==0.13.0
bash exe/build-exe.sh          # -> exe/dist/NO-SIGNAL-03.17.exe
```

### Из исходников (любая ОС)

ES-модули не работают с `file://`, нужен любой статический сервер.

```bash
# вариант 1 — Python (уже стоит почти везде)
python3 -m http.server 8080

# вариант 2 — Node
npx serve -l 8080 .

# затем открыть в браузере
http://localhost:8080
```

Рекомендуемые браузеры: Chrome / Edge / Firefox последних версий (нужен WebGL).

## 2. Управление

| Клавиша | Действие |
|---|---|
| `W A S D` | движение |
| `Shift` | бег (быстрее сажает батарею фонаря) |
| мышь | осмотр (клик по экрану — захват курсора) |
| `E` | взаимодействие / продолжить диалог / попасть в мини-игру |
| `1 – 4` | выбор варианта ответа в диалоге |
| `F` | фонарь (разряжается, нужны батарейки) |
| `V` | вид от первого / третьего лица |
| `Q` | электронный каталог |
| `Tab` | инвентарь |
| `J` | журнал заданий |
| `Esc` | пауза, сохранения |

**Геймпад:** стик — движение и камера, `A` — действие, `L3` — бег, `Start` — пауза.

## 3. Структура проекта

```
index.html          каркас страницы, все панели интерфейса, importmap
style.css           UI начала 2000-х: панели, неон, EAS-баннер, VHS-хром
js/game.js          ядро: состояние, районы, квесты, бой, сохранения, цикл
js/models.js        процедурные персонажи (риг, ткань, анимация, Глитч)
js/psx.js           рендер-конвейер PS1/PS2/DC + аналоговые постэффекты
js/audio.js         WebAudio: генеративный эмбиент, synthwave, SFX, EAS-сирены
js/data.js          предметы, каталог, квесты, диалоги, зоны
exe/launcher.zig    нативный лаунчер: embedded-бандл, http на loopback, браузер
exe/net_win.zig     winsock2 + ShellExecute/MessageBox (PE32+ без CRT)
exe/net_posix.zig   то же для linux/mac — чтобы логику можно было тестировать
exe/mkpak.py        пакует игру в exe/game.pak (вшивается через @embedFile)
exe/build-exe.sh    сборка: windows console + windowed + linux
exe/test-exe.py     проверка отдачи байт-в-байт, heartbeat, авто-выход
exe/verify-bundle.py разбор PE + сверка бандла внутри .exe с деревом
docs/STORY.md       дизайн-библия кампании на ~16 часов
vendor/             three.js r160 (MIT) — лежит локально, CDN не нужен
NO-SIGNAL-03.17.exe готовый билд для Windows x64
```

## 4. Проверка механик

```bash
bash tests/run-tests.sh
```

Скрипт подсовывает игровым модулям заглушки DOM и three.js и **реально прогоняет
код игры** на Node: катсцена → EAS-оповещение → фонарь → кассета → ТВ → предохранитель
→ щиток → преследование Глитча → пошаговый бой (крит по уязвимости, оглушение,
аптечка, побег) → смерть и рестарт от чекпойнта → серверная → концовка → сохранение
в слот и загрузка → зеркала/секреты → мини-игра → перезапуск новой игры.
Вторая проверка покрывает аналоговый слой: батарея фонаря, страх, помехи, EAS.

## 5. Настройки под слабые ПК

`Settings` в главном меню:
- **Качество картинки** — внутреннее разрешение 320 / 448 / 576 px;
- **Яркость кинескопа** и **Аналоговый шум (VHS)** — ползунки влияют на шейдер сразу;
- громкость музыки и эффектов, чувствительность, инверсия Y, отключение CRT-оверлея.

Динамических теней нет, свет — несколько point-лайтов, текстуры рисуются на canvas
один раз. Игра стабильно идёт на встроенной графике.

## 6. Нативный EXE (`exe/`)

`exe/launcher.zig` — лаунчер на Zig, кросс-компилируемый в `PE32+ x86-64`.
Он не «обёртка над папкой», а самостоятельный бинарник: файлы игры зашиты
внутрь (`exe/game.pak`, собирается `exe/mkpak.py`) и отдаются из памяти.

Что происходит по двойному клику:

1. сокет **только** на `127.0.0.1`, порты 8735–8745 (иначе любой свободный);
2. статика отдаётся из встроенного бандла, на диск не пишется ничего;
3. ищется Edge → Chrome, игра открывается приложенческим окном
   (`--app=...`, свой `--user-data-dir` в `%LOCALAPPDATA%\NO-SIGNAL-0317`),
   то есть без вкладок и адресной строки;
4. если Chromium не найден — дефолтный браузер через `ShellExecuteW`;
5. страница шлёт heartbeat на `/__beat` каждые 10 с и `sendBeacon` при закрытии,
   поэтому windowed-сборка завершается сама и не оставляет процесс.

Исключительно нативные вызовы (`WS2_32`, `KERNEL32`, `SHELL32`, `USER32`) —
без CRT, без DLL рядом с файлом, без установщика.

```bash
bash exe/build-exe.sh       # windows console + windowed + linux build
python3 exe/test-exe.py     # сервис/байты/heartbeat/shutdown на linux-сборке
python3 exe/verify-bundle.py exe/dist/NO-SIGNAL-03.17.exe   # PE + целостность бандла
python3 exe/package.py    # оба архива: -WINDOWS.zip и .zip
```

Флаги лаунчера (для отладки): `--port=NNNN`, `--no-browser`, `--idle-exit=SEC`,
`--max-requests=N`, `--version`.

### Хочется другую обёртку

| Вариант | Команда | Итог |
|---|---|---|
| Neutralino (~3 МБ) | `npm i -g @neutralinojs/neu && neu build --release` | `dist/nosignal-windows_x64.exe` |
| Electron (~90 МБ) | `npm i -D electron electron-builder && npx electron-builder --win portable --x64` | portable/Setup .exe |
| Tauri (~2 МБ, Rust) | `npm i -D @tauri-apps/cli && npx tauri init && npx tauri build` | `src-tauri/target/release/*.exe` |

`main.js` для Electron:

```js
const { app, BrowserWindow } = require("electron");
const create = () => {
  const w = new BrowserWindow({ width: 1280, height: 720, fullscreen: true,
    autoHideMenuBar: true, icon: "icon.png" });
  w.loadFile("index.html");
};
app.whenReady().then(create);
app.on("window-all-closed", () => app.quit());
```

Сохранения лежат в `localStorage` (`nosignal_save_slot1..3`, `nosignal_autosave`,
`nosignal_completed`, `nosignal_settings`) — в любой обёртке (и в профиле
`%LOCALAPPDATA%\NO-SIGNAL-0317`) они переживают перезапуск.

## 7. Порт на Godot 4

Логика разведена по модулям и переносится один-к-одному:
`data.js` → ресурс `.tres`/JSON, `models.js` → `MeshInstance3D` + `Skeleton3D`,
`psx.js` → `WorldEnvironment` + шейдер на `canvas_item`, `audio.js` →
`AudioStreamGenerator`/`AudioServer`, `game.js` → сцена `Node3D` с `_process`.
Пошаговый бой, каталог и система квестов не зависят от рендера.

## 8. Лицензии

- three.js r160 — MIT, текст в `vendor/THREE-LICENSE.txt`.
- Всё остальное (модели, принты ткани, музыка, звуки, текст) — оригинальное,
  сгенерировано кодом этого проекта.
