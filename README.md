<p align="center">
  <img src="app/public/icons/aureon-256.png" width="96" height="96" alt="">
</p>

<h1 align="center">Aureon</h1>

<p align="center">
  Неофициальный плеер Яндекс Музыки для Windows и Linux.<br>
  Клипы на весь экран, текст в такт музыке и комнаты для друзей.
</p>

<p align="center">
  <strong><a href="https://github.com/simfonyy/aureon/releases/latest">↓ Скачать Aureon</a></strong>
</p>

![Главная Aureon с Моей волной, релизами и историей прослушивания](docs/screenshots/v2/home.png)

## С чего начать

**Включи «Мою волну».** Попробуй «Бодрое» и «Незнакомое» вместе. Язык выбирается отдельно. Сфера на главной двигается в такт музыке, а её цвета можно поменять в настройках интерфейса.

**Поставь свой трек следующим.** Нажми <kbd>Ctrl</kbd> + <kbd>K</kbd>, найди песню и нажми <kbd>Shift</kbd> + <kbd>Enter</kbd>. Текущий трек доиграет до конца. Если забыл название, в поиске можно ввести строчку из припева.

**Позови друга.** Открой «Настройки → Слушать вместе» и создай комнату. У каждого музыка играет из своего аккаунта. Сначала треки выбираешь ты, потом можешь передать управление другу.

## Когда хочется подпевать

Открой клип и переключись на «Текст». Обложка уйдёт в угол, а слова появятся поверх видео. Если строчки чуть спешат, поправь сдвиг прямо в плеере. Aureon запомнит его для этой песни.

![Синхронный текст поверх клипа в Aureon](docs/screenshots/v2/lyrics.png)

Хочешь оставить на экране только обложку и строчку из песни? Открой мини-плеер и нажми на булавку. Он останется поверх окон.

<details>
<summary><strong>Ещё несколько фишек</strong></summary>

- В «Продолжить слушать» можно вернуться к той секунде, на которой ты остановился.
- В библиотеке можно собрать треки из разных плейлистов по исполнителю, длительности и лайкам. Очередь можно сохранить как приватный плейлист.
- Папки с музыкой на диске подключаются в «Локальной музыке».
- В Discord можно показывать название трека или имя исполнителя. Из статуса друзья могут перейти к песне.
- В статистике видно, кого ты слушаешь чаще всего и сколько времени провёл за музыкой.

<p>
  <img src="docs/screenshots/v2/wave.png" width="49%" alt="Настройки Моей волны и следующие треки">
  <img src="docs/screenshots/v2/library.png" width="49%" alt="Поиск по библиотеке">
</p>

</details>

## Установка

Для каталога Яндекс Музыки нужен аккаунт с Яндекс Плюсом.

Нажми **«Скачать Aureon»** вверху страницы. В открывшемся релизе прокрути вниз до **Assets**. Если у тебя Windows и ты сомневаешься, выбирай **MSI**.

| Система | Какой файл скачать | Что дальше |
| :--- | :--- | :--- |
| Windows x64 | `…_x64_ru-RU.msi` | Открой файл, пройди установку и запусти Aureon через «Пуск». |
| Windows x64 без установки | `…_windows-x64_portable.zip` | Нажми «Извлечь всё» и открой `Aureon.exe` внутри распакованной папки. |
| Ubuntu / Debian x64 | `…_amd64.deb` | Открой пакет в установщике приложений и нажми «Установить». |
| Linux x64 | `…_amd64.AppImage` | Разреши запуск файла в его свойствах и открой двойным кликом. |

`Source code` нужен для сборки из исходников. Файлы `.sig` отдельно скачивать не нужно.

На Windows автообновление работает с версии 1.2.2. Более старую версию один раз обнови вручную.

В планах у меня Android и `.ipa` для iPhone. Чтобы не пропустить выход, на странице репозитория выбери **Watch → Custom → Releases**.

## Как собрать Aureon

<details>
<summary>Собрать MSI для Windows</summary>

Понадобятся Git, Node.js 22 с npm, Rust через rustup (x64 MSVC) и Visual Studio Build Tools с набором «Разработка классических приложений на C++» и Windows SDK. Для запуска нужен Microsoft Edge WebView2 Runtime.

```powershell
git clone https://github.com/simfonyy/aureon.git
cd aureon/app
.\scripts\build\Build-MSI.bat
```

Скрипт установит зависимости и откроет папку с MSI после сборки. Результат лежит в `app/src-tauri/target/release/bundle/msi/`, журнал сборки — в `app/build-logs/`.

Для разработки из `aureon/app` запусти `npm.cmd run tauri:dev` после установки зависимостей через `npm.cmd ci`.

</details>

<details>
<summary>Собрать DEB и AppImage для Linux</summary>

Команды рассчитаны на Ubuntu 22.04 x64. Понадобятся Node.js 22 с npm, Rust stable через rustup и системные пакеты.

```bash
sudo apt update
sudo apt install git build-essential curl wget file pkg-config patchelf xdg-utils \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libssl-dev \
  libsecret-1-dev libdbus-1-dev libfuse2 gstreamer1.0-plugins-base \
  gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-libav

git clone https://github.com/simfonyy/aureon.git
cd aureon/app
npm ci
bash scripts/build/Build-Linux.sh
```

Пакеты появятся в `app/src-tauri/target/release/bundle/deb/` и `app/src-tauri/target/release/bundle/appimage/`. Для разработки запусти `npm run tauri:dev` из `aureon/app`.

</details>

## Авторы и лицензия

Aureon вырос из [Mashiro](https://github.com/aeviww/yandex-music-client). Спасибо [@aeviww](https://github.com/aeviww) за исходный плеер. Код Aureon доступен по [GPL-3.0-or-later](LICENSE).

<details>
<summary>Источники и лицензии</summary>

Тексты ищутся в Яндекс Музыке, [LRCLIB](https://lrclib.net), [Genius](https://genius.com), NetEase, KuGou и QQ Music. Если доступны только тайминги строк, подсветка слов приблизительная.

Для работы с каталогом использованы [MarshalX/yandex-music-api](https://github.com/MarshalX/yandex-music-api) и [vyfor/yandex-music-rs](https://github.com/vyfor/yandex-music-rs). Фильтр AI-треков использует [Slopless](https://github.com/alexeyfv/slopless). Источники версий без цензуры — [FckCensor](https://github.com/Hazzz895/FckCensor) и [FckCensorData](https://github.com/Hazzz895/FckCensorData).

Уведомления об авторских правах собраны в [NOTICE](docs/NOTICE). Лицензия шаблона установщика лежит в [app/src-tauri/installer](app/src-tauri/installer).

</details>
