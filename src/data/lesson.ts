import type { Chapter, Cue, Interaction, InteractionType, Scene, Speaker, Track } from '../types';
import { uid } from '../lib/text';
import imgInterior from '../assets/images/cafe-interior.jpg';
import imgCounter from '../assets/images/counter.jpg';
import imgPayment from '../assets/images/payment.jpg';
import imgCup from '../assets/images/cappuccino.jpg';
import imgTable from '../assets/images/table.jpg';

export const DEMO_DURATION = 118;

export const LESSON_META = { title: 'В кафе', level: 'A1', number: 3 };

export const SPEAKERS: Record<string, Speaker> = {
  narrator: { id: 'narrator', names: { ru: 'Ди́ктор', en: 'Narrator', zh: '旁白' }, role: 'Narrator', color: '#6366f1', light: '#a5b4fc', pitch: 1 },
  anna: { id: 'anna', names: { ru: 'А́нна', en: 'Anna', zh: '安娜' }, role: 'бари́ста', color: '#e11d48', light: '#fda4af', pitch: 1.18 },
  tom: { id: 'tom', names: { ru: 'Том', en: 'Tom', zh: '汤姆' }, role: 'гость', color: '#0284c7', light: '#7dd3fc', pitch: 0.82 },
};

type Line = [number, number, string, string, string, string];

/* start, end, speaker, RU (with stress marks), EN, ZH */
const LINES: Line[] = [
  [0.8, 4.0, 'narrator', 'Уро́к тре́тий. В кафе́.', 'Lesson three. At the café.', '第三课：在咖啡馆。'],
  [4.4, 7.6, 'narrator', 'Слу́шайте диало́г и повторя́йте.', 'Listen to the dialogue and repeat.', '请听对话并跟读。'],
  [8.4, 11.0, 'anna', 'Здра́вствуйте! Добро́ пожа́ловать!', 'Hello! Welcome!', '您好！欢迎光临！'],
  [11.4, 16.0, 'tom', 'Здра́вствуйте! Мне, пожа́луйста, оди́н капучи́но.', 'Hello! One cappuccino for me, please.', '您好！请给我一杯卡布奇诺。'],
  [16.6, 19.2, 'anna', 'Большо́й и́ли ма́ленький?', 'Large or small?', '大杯还是小杯？'],
  [19.6, 22.0, 'tom', 'Большо́й, пожа́луйста.', 'Large, please.', '大杯，谢谢。'],
  [22.6, 25.0, 'anna', 'Здесь и́ли с собо́й?', 'For here or to go?', '在这儿喝还是带走？'],
  [25.4, 27.0, 'tom', 'Здесь.', 'For here.', '在这儿喝。'],
  [27.6, 30.6, 'anna', 'Что́-нибудь ещё?', 'Anything else?', '还需要别的吗？'],
  [31.0, 34.6, 'tom', 'Да, оди́н круасса́н, пожа́луйста.', 'Yes, one croissant, please.', '要，请给我一个可颂。'],
  [35.4, 39.4, 'narrator', '«Мне капучи́но» — э́то как «Я хочу́ капучи́но».', '“Мне капучино” is like “I want a cappuccino”.', '“Мне капучино”就相当于“我想要卡布奇诺”。'],
  [39.8, 44.4, 'narrator', 'А как пра́вильно сказа́ть: «Я хочу́…»?', 'So how do you say it correctly: “I want…”?', '那么“我想要……”该怎么正确地说呢？'],
  [45.6, 50.4, 'narrator', 'Ко́фе не изменя́ется: «Я хочу́ ко́фе».', '“Кофе” doesn’t change: “I want coffee”.', '“кофе”（咖啡）不变格：“我想要咖啡”。'],
  [50.8, 56.0, 'narrator', 'А чай — «Я хочу́ чай» и́ли «Я хочу́ ча́ю».', 'And tea: “Я хочу чай” or “Я хочу чаю” (some tea).', '而“茶”可以说“Я хочу чай”或“Я хочу чаю”（一些茶）。'],
  [57.0, 59.6, 'tom', 'Ско́лько сто́ит?', 'How much is it?', '多少钱？'],
  [60.0, 63.6, 'anna', 'Четы́реста рубле́й.', 'Four hundred rubles.', '四百卢布。'],
  [64.4, 67.0, 'tom', 'Мо́жно ка́ртой?', 'Can I pay by card?', '可以刷卡吗？'],
  [67.4, 71.0, 'anna', 'Да, коне́чно. Вот терми́нал.', 'Yes, of course. Here is the terminal.', '当然可以。这是刷卡机。'],
  [72.0, 75.4, 'anna', 'Ваш капучи́но и круасса́н.', 'Your cappuccino and croissant.', '这是您的卡布奇诺和可颂。'],
  [76.4, 78.0, 'tom', 'Спаси́бо!', 'Thank you!', '谢谢！'],
  [78.4, 81.6, 'anna', 'Пожа́луйста! Прия́тного аппети́та!', 'You’re welcome! Enjoy your meal!', '不客气！祝您用餐愉快！'],
  [83.0, 86.4, 'tom', 'Спаси́бо! До свида́ния!', 'Thanks! Goodbye!', '谢谢！再见！'],
  [86.8, 90.2, 'anna', 'До свида́ния! Приходи́те ещё!', 'Goodbye! Come again!', '再见！欢迎再来！'],
  [91.0, 94.4, 'narrator', 'Повтори́м гла́вные фра́зы.', 'Let’s review the key phrases.', '我们来复习重点句子。'],
  [95.0, 98.4, 'narrator', 'Мне, пожа́луйста, капучи́но.', 'A cappuccino for me, please.', '请给我一杯卡布奇诺。'],
  [99.0, 101.6, 'narrator', 'Ско́лько сто́ит?', 'How much is it?', '多少钱？'],
  [102.2, 104.8, 'narrator', 'Мо́жно ка́ртой?', 'Can I pay by card?', '可以刷卡吗？'],
  [107.0, 110.4, 'narrator', 'Отли́чно! Вы молоде́ц!', 'Excellent! Well done!', '太棒了！你真棒！'],
  [111.0, 115.6, 'narrator', 'Тепе́рь вы мо́жете заказа́ть ко́фе по-ру́сски!', 'Now you can order coffee in Russian!', '现在你可以用俄语点咖啡了！'],
];

const mk = (idx: 3 | 4 | 5): Cue[] =>
  LINES.map((l, i) => ({ id: `l${i}`, start: l[0], end: l[1], speaker: l[2], text: l[idx] }));

export const BUILTIN_TRACKS: Track[] = [
  { id: 'ru', lang: 'ru', label: 'Русский', cues: mk(3), source: 'builtin' },
  { id: 'en', lang: 'en', label: 'English', cues: mk(4), source: 'builtin' },
  { id: 'zh', lang: 'zh', label: '中文', cues: mk(5), source: 'builtin' },
];

export const DEFAULT_CHAPTERS: Chapter[] = [
  { id: 'ch1', time: 0, title: 'Введе́ние', tr: { en: 'Introduction', zh: '导入' } },
  { id: 'ch2', time: 8.2, title: 'Приве́тствие и зака́з', tr: { en: 'Greeting & ordering', zh: '问候与点单' } },
  { id: 'ch3', time: 35.2, title: 'Грамма́тика: «Я хочу́…»', tr: { en: 'Grammar: “I want…”', zh: '语法：“我想要……”' } },
  { id: 'ch4', time: 56.6, title: 'Опла́та', tr: { en: 'Paying', zh: '付款' } },
  { id: 'ch5', time: 82.6, title: 'Проща́ние', tr: { en: 'Saying goodbye', zh: '告别' } },
  { id: 'ch6', time: 90.8, title: 'Повторе́ние', tr: { en: 'Review', zh: '复习' } },
];

export const DEFAULT_INTERACTIONS: Interaction[] = [
  /* ---------- word cards (hints) ---------- */
  { id: 'h-zdr', type: 'hint', time: 8.6, duration: 4.4, word: 'Здра́вствуйте', transcription: '[ZDRAST-vuy-tye]', ipa: '/ˈzdrastvʊjtʲe/', tr: { en: 'Hello (formal)', zh: '您好' }, note: 'Пе́рвая «в» не чита́ется: [здра́ствуйте]', emoji: '👋', corner: 'tr' },
  { id: 'h-pzh', type: 'hint', time: 13.0, duration: 4.6, word: 'пожа́луйста', transcription: '[pa-ZHA-lu-sta]', ipa: '/pɐˈʐaləstə/', tr: { en: 'please', zh: '请' }, note: 'В бы́строй ре́чи: [pa-ZHAL-sta]', emoji: '🙏', corner: 'tr' },
  { id: 'h-size', type: 'hint', time: 17.6, duration: 4.8, word: 'большо́й / ма́ленький', transcription: '[bal-SHOY / MA-lin-kiy]', tr: { en: 'large / small', zh: '大杯 / 小杯' }, emoji: '☕', corner: 'tr' },
  { id: 'h-sobo', type: 'hint', time: 22.6, duration: 4.8, word: 'с собо́й', transcription: '[s sa-BOY]', tr: { en: 'to go, takeaway', zh: '带走' }, note: 'Здесь и́ли с собо́й? — For here or to go?', emoji: '🥡', corner: 'tr' },
  { id: 'h-esche', type: 'hint', time: 27.6, duration: 4.6, word: 'Что́-нибудь ещё?', transcription: '[SHTO-ni-bud yi-SHCHO]', tr: { en: 'Anything else?', zh: '还需要别的吗？' }, note: '«Что» чита́ется [што]', emoji: '➕', corner: 'tr' },
  { id: 'h-sk', type: 'hint', time: 57.2, duration: 3.6, word: 'Ско́лько сто́ит?', transcription: '[SKOL-ka STO-it]', tr: { en: 'How much is it?', zh: '多少钱？' }, emoji: '💬', corner: 'tr' },
  { id: 'h-400', type: 'hint', time: 60.8, duration: 3.8, word: 'четы́реста рубле́й', transcription: '[chi-TY-ri-sta rub-LYEY]', tr: { en: '400 rubles', zh: '四百卢布' }, note: '1 рубль · 2–4 рубля́ · 5–20 рубле́й', emoji: '💰', corner: 'tr' },
  { id: 'h-kart', type: 'hint', time: 64.8, duration: 5.4, word: 'ка́ртой', transcription: '[KAR-tay]', tr: { en: 'by card', zh: '用卡（刷卡）' }, note: 'Твори́тельный паде́ж: ка́рта → ка́ртой', emoji: '💳', corner: 'tr' },
  { id: 'h-pzh2', type: 'hint', time: 78.6, duration: 4.0, word: 'Пожа́луйста!', transcription: '[pa-ZHA-lu-sta]', tr: { en: 'You’re welcome!', zh: '不客气！' }, note: 'Отве́т на «спаси́бо» — то́же «пожа́луйста»', emoji: '😊', corner: 'tr' },
  { id: 'h-dosv', type: 'hint', time: 83.4, duration: 5.0, word: 'До свида́ния', transcription: '[da svi-DA-ni-ya]', tr: { en: 'Goodbye', zh: '再见' }, note: 'Неформа́льно: пока́! [pa-KA]', emoji: '👋', corner: 'tr' },

  /* ---------- graphic pointers ---------- */
  { id: 'p-barista', type: 'pointer', time: 8.8, duration: 4.0, x: 70, y: 62, label: 'бари́ста', tr: { en: 'barista', zh: '咖啡师' }, side: 'right' },
  { id: 'p-guest', type: 'pointer', time: 11.6, duration: 4.4, x: 22, y: 52, label: 'посети́тель', tr: { en: 'customer', zh: '顾客' }, side: 'right' },
  { id: 'p-menu', type: 'pointer', time: 17.0, duration: 5.6, x: 68, y: 12, label: 'меню́', tr: { en: 'menu', zh: '菜单' }, side: 'left' },
  { id: 'p-machine', type: 'pointer', time: 22.8, duration: 4.4, x: 40, y: 47, label: 'кофема́шина', tr: { en: 'coffee machine', zh: '咖啡机' }, side: 'right' },
  { id: 'p-vitrine', type: 'pointer', time: 27.8, duration: 3.6, x: 87, y: 78, label: 'витри́на', tr: { en: 'display case', zh: '展示柜' }, side: 'left' },
  { id: 'p-croissant', type: 'pointer', time: 31.2, duration: 3.8, x: 84, y: 84, label: 'круасса́н', tr: { en: 'croissant', zh: '可颂' }, side: 'top' },
  { id: 'p-receipt', type: 'pointer', time: 60.6, duration: 3.6, x: 16, y: 66, label: 'чек', tr: { en: 'receipt', zh: '小票' }, side: 'right' },
  { id: 'p-card', type: 'pointer', time: 64.6, duration: 4.4, x: 72, y: 44, label: 'ка́рта', tr: { en: 'bank card', zh: '银行卡' }, side: 'top' },
  { id: 'p-terminal', type: 'pointer', time: 67.6, duration: 4.0, x: 57, y: 66, label: 'терми́нал', tr: { en: 'card terminal', zh: '刷卡机' }, side: 'right' },
  { id: 'p-cup', type: 'pointer', time: 72.3, duration: 4.4, x: 29, y: 52, label: 'ча́шка', tr: { en: 'cup', zh: '杯子' }, side: 'left' },
  { id: 'p-croissant2', type: 'pointer', time: 73.4, duration: 4.6, x: 70, y: 48, label: 'круасса́н', tr: { en: 'croissant', zh: '可颂' }, side: 'top' },
  { id: 'p-spoon', type: 'pointer', time: 77.0, duration: 4.4, x: 52, y: 79, label: 'ло́жка', tr: { en: 'spoon', zh: '勺子' }, side: 'right' },

  /* ---------- buttons & links ---------- */
  { id: 'b-cases', type: 'button', time: 35.4, duration: 20.8, x: 72, y: 7, label: 'Табли́ца падеже́й', icon: '📋', action: { kind: 'resource', resource: 'cases', highlight: 'acc' } },
  { id: 'b-numbers', type: 'button', time: 60.0, duration: 4.6, x: 3, y: 12, label: 'Чи́сла 100–1000', icon: '🔢', action: { kind: 'resource', resource: 'numbers' } },
  { id: 'b-instr', type: 'button', time: 64.6, duration: 7.0, x: 3, y: 12, label: 'Твори́тельный паде́ж', icon: '💳', action: { kind: 'resource', resource: 'cases', highlight: 'ins' } },
  { id: 'b-replay', type: 'button', time: 91.0, duration: 14.4, x: 2.5, y: 12, label: 'Пересмотре́ть диало́г', icon: '↺', action: { kind: 'seek', time: 8.2 } },
  { id: 'b-vocab', type: 'button', time: 91.0, duration: 14.4, x: 2.5, y: 21, label: 'Слова́рь уро́ка', icon: '📚', action: { kind: 'resource', resource: 'vocab' } },
  { id: 'b-next', type: 'button', time: 107.0, duration: 11.0, x: 3, y: 12, label: 'Сле́дующий уро́к: «В магази́не»', icon: '➡️', action: { kind: 'url', url: '#next-lesson' } },

  /* ---------- pop-up questions (video pauses) ---------- */
  {
    id: 'q-case', type: 'question', time: 44.5, kind: 'multi', inlineBoard: true,
    prompt: 'Како́й паде́ж ну́жен? Вы́берите вариа́нт:',
    promptTr: { en: 'Which case is needed? Choose the correct option(s):', zh: '需要用哪个格？请选择正确的选项：' },
    sentence: 'Я хочу́ …',
    options: [
      { id: 'a', text: 'ко́фе', correct: true, feedback: 'Ве́рно! Вини́тельный паде́ж, но «ко́фе» не склоня́ется.' },
      { id: 'b', text: 'ко́фея', correct: false, feedback: 'Тако́й фо́рмы нет: «ко́фе» не изменя́ется.' },
      { id: 'c', text: 'ча́ю', correct: true, feedback: 'То́же ве́рно! Роди́тельный паде́ж (часть): «немно́го ча́ю».' },
    ],
    explanation: 'По́сле «хочу́» — вини́тельный паде́ж (что?). «Ко́фе» — несклоня́емое сло́во: хочу́ ко́фе. «Ча́ю» — роди́тельный паде́ж со значе́нием «немно́го»: хочу́ ча́ю.',
    link: { label: 'Табли́ца падеже́й', action: { kind: 'resource', resource: 'cases', highlight: 'acc' } },
  },
  {
    id: 'q-thanks', type: 'question', time: 76, kind: 'input',
    prompt: 'Что ска́жет Том? Напиши́те по-ру́сски «Thank you!»',
    promptTr: { en: 'What will Tom say? Write “Thank you!” in Russian.', zh: '汤姆会说什么？请用俄语写出“谢谢！”' },
    answers: ['спаси́бо', 'спаси́бо большо́е', 'большо́е спаси́бо'],
    explanation: 'Спаси́бо [spa-SEE-ba] — thank you. А отве́т на «спаси́бо» — «пожа́луйста!»',
  },
  {
    id: 'q-price', type: 'question', time: 82, kind: 'single',
    prompt: 'Ско́лько сто́ят капучи́но и круасса́н?',
    promptTr: { en: 'How much do the cappuccino and the croissant cost?', zh: '卡布奇诺和可颂一共多少钱？' },
    options: [
      { id: 'a', text: '300 ₽ — три́ста рубле́й', correct: false, feedback: '300 = три́ста. Послу́шайте ещё раз!' },
      { id: 'b', text: '400 ₽ — четы́реста рубле́й', correct: true, feedback: 'Да! А́нна сказа́ла: «Четы́реста рубле́й».' },
      { id: 'c', text: '40 ₽ — со́рок рубле́й', correct: false, feedback: '40 = со́рок. Э́то сли́шком дёшево для кафе́ 🙂' },
    ],
    explanation: '400 = четы́реста. По́сле 5–20 и кру́глых чи́сел — «рубле́й».',
    link: { label: 'Чи́сла 100–1000', action: { kind: 'resource', resource: 'numbers' } },
  },
  {
    id: 'q-order', type: 'question', time: 105.6, kind: 'order',
    prompt: 'Собери́те фра́зу: закажи́те чай с лимо́ном',
    promptTr: { en: 'Build the phrase: order a tea with lemon', zh: '组句：点一杯柠檬茶' },
    tokens: ['чай', 'пожа́луйста', 'с лимо́ном', 'Мне'],
    answers: ['Мне, пожа́луйста, чай с лимо́ном.', 'Мне чай с лимо́ном, пожа́луйста.', 'Пожа́луйста, мне чай с лимо́ном.', 'Чай с лимо́ном мне, пожа́луйста.'],
    explanation: 'Поря́док слов в ру́сском свобо́дный — пра́вильных вариа́нтов не́сколько!',
  },
];

const K0 = { s: 1, x: 0, y: 0 };

export const SCENES: Scene[] = [
  { id: 's-title', kind: 'title', start: 0, end: 8.2, image: imgInterior, from: { s: 1.12, x: 0, y: 0 }, to: { s: 1.22, x: -3, y: -2 } },
  { id: 's-counter', kind: 'image', start: 8.2, end: 16.3, image: imgCounter, from: { s: 1.02, x: 0, y: 0 }, to: { s: 1.08, x: 1, y: 0 } },
  { id: 's-barista', kind: 'image', start: 16.3, end: 27.3, image: imgCounter, from: { s: 1.35, x: -16, y: 15 }, to: { s: 1.45, x: -20, y: 19 } },
  { id: 's-vitrine', kind: 'image', start: 27.3, end: 35.2, image: imgCounter, from: { s: 1.3, x: -13, y: -13 }, to: { s: 1.38, x: -17, y: -17 } },
  { id: 's-board', kind: 'board', start: 35.2, end: 56.6, from: K0, to: K0 },
  { id: 's-pay', kind: 'image', start: 56.6, end: 71.8, image: imgPayment, from: { s: 1.04, x: 0, y: 0 }, to: { s: 1.14, x: -2, y: -2 } },
  { id: 's-cup', kind: 'image', start: 71.8, end: 82.6, image: imgCup, from: { s: 1.02, x: 0, y: 0 }, to: { s: 1.12, x: 2, y: -1 } },
  { id: 's-table', kind: 'image', start: 82.6, end: 90.8, image: imgTable, from: { s: 1.05, x: 0, y: 0 }, to: { s: 1.15, x: 0, y: -2 } },
  { id: 's-review', kind: 'review', start: 90.8, end: 106.6, image: imgInterior, from: { s: 1.1, x: 0, y: 0 }, to: { s: 1.2, x: 3, y: 0 } },
  { id: 's-outro', kind: 'outro', start: 106.6, end: DEMO_DURATION, image: imgTable, from: { s: 1.1, x: 0, y: 0 }, to: { s: 1.2, x: 0, y: -3 } },
];

/** Word-by-word glossary for transcript tooltips: key → [English, 中文] */
export const GLOSSARY: Record<string, [string, string]> = {
  урок: ['lesson', '课'], третий: ['third', '第三'], в: ['in, at', '在'], кафе: ['café', '咖啡馆'],
  слушайте: ['listen', '听'], диалог: ['dialogue', '对话'], и: ['and', '和'], повторяйте: ['repeat', '跟读'],
  здравствуйте: ['hello (formal)', '您好'], добро: ['(добро пожаловать) welcome', '欢迎'], пожаловать: ['(добро пожаловать) welcome', '欢迎'],
  мне: ['to me, for me', '给我'], пожалуйста: ['please; you’re welcome', '请；不客气'], один: ['one', '一'],
  капучино: ['cappuccino', '卡布奇诺'], большой: ['large, big', '大的'], или: ['or', '还是；或者'], маленький: ['small', '小的'],
  здесь: ['here', '这里'], с: ['with', '和；带'], собой: ['(с собой) to go', '（带走）'], 'что-нибудь': ['anything', '什么东西'],
  еще: ['else, more', '还'], да: ['yes', '是的'], круассан: ['croissant', '可颂'], это: ['this is, it is', '这是'],
  как: ['like; how', '像；怎么'], я: ['I', '我'], хочу: ['I want', '我想要'], а: ['and, but', '而'],
  правильно: ['correctly', '正确地'], сказать: ['to say', '说'], кофе: ['coffee', '咖啡'], не: ['not', '不'],
  изменяется: ['changes', '变化'], чай: ['tea', '茶'], чаю: ['(some) tea', '（一些）茶'], сколько: ['how much', '多少'],
  стоит: ['costs', '值（多少钱）'], четыреста: ['four hundred', '四百'], рублей: ['rubles', '卢布'], можно: ['may I, can I', '可以'],
  картой: ['by card', '用卡'], конечно: ['of course', '当然'], вот: ['here is', '这是'], терминал: ['card terminal', '刷卡机'],
  ваш: ['your', '您的'], спасибо: ['thank you', '谢谢'], приятного: ['pleasant', '愉快的'], аппетита: ['appetite', '胃口'],
  до: ['(до свидания) goodbye', '（再见）'], свидания: ['(до свидания) goodbye', '（再见）'], приходите: ['come', '来'],
  повторим: ['let’s review', '我们复习'], главные: ['main, key', '主要的'], фразы: ['phrases', '句子'], отлично: ['excellent', '太好了'],
  вы: ['you', '您'], молодец: ['well done', '真棒'], теперь: ['now', '现在'], можете: ['you can', '您能'],
  заказать: ['to order', '点（餐）'], 'по-русски': ['in Russian', '用俄语'],
};

export function makeItem(type: InteractionType, t: number): Interaction {
  switch (type) {
    case 'question':
      return {
        id: uid('q'), type, time: t, kind: 'single',
        prompt: 'Но́вый вопро́с?', promptTr: { en: 'New question?', zh: '新问题？' },
        options: [
          { id: uid('o'), text: 'Вариа́нт 1', correct: true },
          { id: uid('o'), text: 'Вариа́нт 2', correct: false },
        ],
        explanation: '',
      };
    case 'hint':
      return { id: uid('h'), type, time: t, duration: 5, word: 'сло́во', transcription: '[SLO-va]', tr: { en: 'word', zh: '词' }, emoji: '💡', corner: 'tr' };
    case 'pointer':
      return { id: uid('p'), type, time: t, duration: 5, x: 50, y: 45, label: 'предме́т', tr: { en: 'object', zh: '物品' }, side: 'right' };
    case 'button':
      return { id: uid('b'), type, time: t, duration: 6, x: 3, y: 12, label: 'Табли́ца падеже́й', icon: '📋', action: { kind: 'resource', resource: 'cases' } };
  }
}
