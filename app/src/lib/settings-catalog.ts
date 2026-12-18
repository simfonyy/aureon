export const SETTINGS_CATALOG = {
  audio: [
    "Качество воспроизведения",
    "Плавные переходы",
    "Длительность перехода",
    "Звуковая панель",
    "Темп",
    "Тональность",
    "Микрофон",
    "Выход",
    "Запись",
  ],
  local: [
    "Файлы на компьютере",
    "Теги",
    "Обложки",
    "Дубли",
    "Умные плейлисты",
    "BPM",
    "Энергия",
  ],
  listenbrainz: [
    "Токен",
    "Аккаунт",
    "История",
    "Отправлять прослушивания",
  ],
  backgrounds: [
    "Тип фона",
    "Живой фон",
    "Матовая тема",
    "Чёрная",
    "OLED",
    "Графит",
    "Сланец",
    "Ночная",
    "Лесная",
    "Сливовая",
    "Тёплая",
    "Светлая",
    "Бумага",
    "Небо",
    "Рисунок",
    "Контраст",
    "Скорость движения",
    "Глубина",
    "Яркость отражений",
    "Зернистость",
    "Реакция на курсор",
    "Движение фона",
    "Цвет отражений",
    "Номер рисунка",
    "Другой рисунок",
    "Размытие панелей",
    "Сила размытия",
  ],
  theme: [
    "Цвет выделения",
    "Из обложки",
    "Своя палитра",
    "Фон",
    "Панели",
    "Активные панели",
    "Текст",
  ],
  layout: [
    "Экономрежим",
    "Моя волна на главной",
    "Цвета обложки",
    "Свои цвета",
    "Масштаб текста",
    "Скругление",
    "Отступы страниц",
    "Размер карточек",
    "Ширина боковой панели",
    "Ширина поиска",
    "Плотность списков",
    "Форма обложек",
    "Анимации интерфейса",
    "Обложки плейлистов в боковой панели",
  ],
  behavior: [
    "Окно и запуск",
    "Закрытие сворачивает в трей",
    "Восстанавливать очередь после запуска",
    "Сразу продолжать воспроизведение",
    "Фильтры контента",
    "Обход цензуры",
    "Показывать пометку о подмене",
    "Автодизлайк AI-треков",
    "Не воспроизводить AI-треки",
  ],
  player: [
    "Вид нижнего плеера",
    "Кнопки и размеры",
    "Визуализатор",
    "Время воспроизведения",
    "Обложка трека в нижней панели",
    "Клип на фоне плеера",
    "Размытие клипа",
    "Когда очередь закончилась",
    "Повтор плейлиста",
    "Пропускать треки с дизлайком",
    "Пропускать тишину в конце трека",
    "Сбросить размеры плеера",
    "Сбросить раскладку кнопок",
    "Расположение кнопок",
  ],
  mini: [
    "Вид мини-плеера",
    "Анимации отклика",
    "Поверх всех окон",
    "Строка песни",
    "Размер окна",
    "Сбросить вид мини-плеера",
  ],
  equalizer: [
    "Пресеты",
    "Полосы частот",
    "Предусиление",
  ],
  lyrics: [
    "Источник текста",
    "Шрифт",
    "Свой шрифт",
    "Выравнивание",
    "Размер строк",
    "Межстрочный интервал",
    "Жирность",
    "Яркость остальных строк",
    "Размытие строк",
    "Фон и эффекты",
    "Фон панели",
    "Размытие фона",
    "Яркость фона",
    "Большая обложка",
    "Свечение активной строки",
    "Анимация строк",
    "Акценты в тексте",
    "Караоке по словам",
    "Выбор источника в плеере",
    "Кнопки рядом с поиском",
    "Текст поверх клипа",
    "Участники записи",
    "Подпись «Источник»",
    "Авторы и разборы Genius",
    "Разборы строк",
    "Как отмечать",
    "Сбросить вид текста",
  ],
  playlists: [
    "Экспорт плейлиста",
    "Импорт плейлиста",
    "Текст (.txt)",
    "Таблица (.csv)",
  ],
  downloads: [
    "Папка для загрузок",
    "Скачано",
    "Сначала искать скачанный файл",
  ],
  cache: [
    "Кешировать данные",
    "Занято",
    "Очистить кеш",
  ],
  together: [
    "Имя в комнате",
    "Своя комната",
    "Подключиться к комнате",
    "Адрес для друзей",
    "Права на управление",
    "Плашка комнаты поверх окна",
    "Вы управляете комнатой",
    "Журнал комнаты",
  ],
  genius: [
    "Включить Genius",
    "Показывать цитаты и разборы",
    "Client Access Token",
    "Проверка и ссылки",
  ],
  discord: [
    "Показывать статус",
    "Обложка трека",
    "Таймер трека",
    "Своё приложение Discord",
    "Application ID",
    "Подпись во время воспроизведения",
    "Текст кнопки",
    "Кнопка «Скачать Aureon»",
    "Первая строка",
    "Вторая строка",
    "Переподключиться",
  ],
  hotkeys: [
    "Горячие клавиши в приложении",
    "Глобальные горячие клавиши",
  ],
  about: [
    "Проверить обновления",
    "Версия",
    "Исходный код",
    "Обновления",
    "Сообщить о баге",
    "Используемые проекты",
  ],
};

export type SectionId = keyof typeof SETTINGS_CATALOG;

interface Section {
  id: SectionId;
  label: string;
  keywords: string;
}

interface Category {
  label: string;
  icon: string;
  items: Section[];
}

const categories: Category[] = [
  { label: "Оформление", icon: "album", items: [
    { id: "backgrounds", label: "Фон", keywords: "тема цвет матовый матовая темная живой liquid metal beauty рисунок" },
    { id: "theme", label: "Палитра", keywords: "тема акцент цвет выделения свои цвета" },
  ] },
  { label: "Интерфейс", icon: "layout", items: [
    { id: "layout", label: "Интерфейс", keywords: "макет шрифт масштаб сайдбар панели сфера волна анимации" },
  ] },
  { label: "Плеер", icon: "play", items: [
    { id: "player", label: "Основной", keywords: "воспроизведение очередь кнопки редактирование редактор скип видео" },
    { id: "mini", label: "Мини-плеер", keywords: "маленькое окно поверх всех закрепить" },
    { id: "lyrics", label: "Текст песни", keywords: "слова караоке строки лирика lyrics lrclib провайдер" },
  ] },
  { label: "Звук", icon: "volume", items: [
    { id: "audio", label: "Воспроизведение", keywords: "качество битрейт кроссфейд переход crossfade lossless аудио soundtouch устройство запись" },
    { id: "equalizer", label: "Эквалайзер", keywords: "бас басы частоты eq усиление" },
  ] },
  { label: "Медиатека", icon: "library", items: [
    { id: "downloads", label: "Файлы", keywords: "загрузки скачивание папка офлайн сохраненные" },
    { id: "local", label: "Локальная музыка", keywords: "библиотека теги дубликаты" },
    { id: "cache", label: "Кеш", keywords: "очистка место кэш память" },
    { id: "playlists", label: "Плейлисты", keywords: "скрытые сортировка экспорт импорт" },
  ] },
  { label: "Слушать вместе", icon: "person", items: [
    { id: "together", label: "Слушать вместе", keywords: "комната радмин radmin локалка синхрон друзья совместное" },
  ] },
  { label: "Сервисы", icon: "globe", items: [
    { id: "discord", label: "Discord", keywords: "дискорд статус rpc rich presence" },
    { id: "genius", label: "Genius", keywords: "джениус тексты токен аннотации" },
    { id: "listenbrainz", label: "ListenBrainz", keywords: "история прослушиваний синхронизация скробблинг" },
  ] },
  { label: "Система", icon: "settings", items: [
    { id: "behavior", label: "Поведение", keywords: "трей запуск закрытие окно фильтры контент" },
    { id: "hotkeys", label: "Горячие клавиши", keywords: "кнопки сочетания глобальные хоткеи шорткаты" },
  ] },
  { label: "О проекте", icon: "info", items: [
    { id: "about", label: "О проекте", keywords: "версия github автор разработчик обновление баги" },
  ] },
];

const aliases: Record<string, string> = {
  "Качество воспроизведения": "битрейт качество lossless flac",
  "Плавные переходы": "фейд кроссфейд crossfade",
  "Скачано": "файлы офлайн",
  "Кешировать данные": "кэш",
  "Очистить кеш": "очистка кэша очистить кэш память",
  "Экономрежим": "экономия памяти эконом режим оперативная память производительность нагрузка батарея оптимизация ram cpu gpu сфера эффекты",
  "Моя волна на главной": "шар сфера станция закрепить",
  "Анимации интерфейса": "анимация движения",
  "Цвет выделения": "акцент",
  "Разборы строк": "аннотации",
  "Источник текста": "провайдер lrclib",
  "Показывать статус": "rpc rich presence",
  "Ширина боковой панели": "сайдбар",
  "Визуализатор": "спектр",
  "Поверх всех окон": "закрепить булавка",
  "Вид нижнего плеера": "панель в строку классика",
  "Вид мини-плеера": "обложка классика",
  "Кнопки и размеры": "редактор плеера",
  "Папка для загрузок": "куда скачивать путь",
  "Проверить обновления": "апдейтер новая версия",
  "Участники записи": "продюсеры авторы",
  "Звуковая панель": "темп тональность микрофон выход устройство",
  "Глобальные горячие клавиши": "хоткеи шорткаты",
};

const mobile = new Set<SectionId>(["theme", "player", "equalizer", "playlists", "cache", "genius", "listenbrainz", "about"]);
const embedded: Partial<Record<SectionId, SectionId>> = { theme: "backgrounds", local: "downloads", cache: "downloads" };

export function settingsCatalog(phone: boolean) {
  const groups = categories.map(category => {
    const items = category.items.filter(item => !phone || mobile.has(item.id));
    const tabs = items.filter(item => phone || !embedded[item.id]);
    return { ...category, items, tabs };
  }).filter(group => group.tabs.length);
  const entries = groups.flatMap(group => group.items.map(item => ({
    ...item,
    group,
    page: (!phone && embedded[item.id]) || item.id,
    terms: normalizeSetting([group.label, item.label, item.keywords].join(" ")),
    options: SETTINGS_CATALOG[item.id].map(label => ({ label, terms: normalizeSetting(label + " " + (aliases[label] ?? "")) })),
  })));
  const resolve = (id: unknown) => entries.find(item => item.id === id) ?? entries[0];

  function search(query: string) {
    const needle = normalizeSetting(query);
    if (!needle) return [];
    const words = needle.split(/\s+/);
    return entries.flatMap(item => {
      const matched = item.options.filter(option => words.some(w => option.terms.includes(w)) &&
        words.every(w => option.terms.includes(w) || item.terms.includes(w)));
      const exact = [item.label, item.group.label].some(label => normalizeSetting(label) === needle);
      if (!matched.length && !words.every(w => item.terms.includes(w))) return [];
      const direct = matched.findIndex(m => normalizeSetting(m.label) === needle);
      if (direct > 0) matched.unshift(...matched.splice(direct, 1));
      const rank = direct >= 0 ? 0 : exact ? 1 : matched.length ? 2 : 3;
      return [{ ...item, rank, hits: matched.map(m => m.label) }];
    }).sort((a, b) => a.rank - b.rank);
  }

  return { groups, resolve, search };
}

export function normalizeSetting(text: string) {
  return text.toLowerCase().replaceAll("ё", "е").replace(/[-‐‑–]/g, " ").trim();
}
