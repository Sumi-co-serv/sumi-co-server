// Synthetic, self-contained exercises only. No real systems, targets or live vulnerable services.
// The public artifact is sufficient to solve the task. Expected values are recomputed
// from the authenticated UID and a server-only key, never included in API responses.
import { createHmac } from 'node:crypto';
import { makeLegacyCatalog } from './legacy-catalog.js';

const POINTS = { easy: 100, medium: 200, hard: 300 };
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function rng(secret, uid, id) {
  let counter = 0;
  return {
    int(min, max) {
      // Each task has independent, deterministic per-user randomness.
      const bytes = createHmac('sha256', secret)
        .update(JSON.stringify([uid, id, counter++]))
        .digest();
      return min + bytes.readUInt32BE(0) % (max - min + 1);
    },
    letters(n) {
      return Array.from({ length: n }, () => alphabet[this.int(0, 25)]).join('');
    },
  };
}
const caesar = (s, shift) => [...s].map(c => alphabet[(alphabet.indexOf(c) + shift) % 26]).join('');
const vign = (s, key) => [...s].map((c, i) => alphabet[(alphabet.indexOf(c) + alphabet.indexOf(key[i % key.length])) % 26]).join('');
const hex = (num, width = 2) => num.toString(16).toUpperCase().padStart(width, '0');
const rows = (headers, data) => [headers.join(' | '), ...data.map(r => r.join(' | '))].join('\n');
const make = (n, title, category, difficulty, description, create) => ({
  id: `v2-${String(n).padStart(3, '0')}`,
  title, category, difficulty, points: POINTS[difficulty], description, create,
});
const challenge = (artifact, answer, hints) => ({ artifact, answer: String(answer), hints });

const CATALOG = [
  make(1, 'Длина HTTP-ответа', 'web', 'easy',
    'В учебном HTTP-ответе посчитайте размер тела в байтах UTF-8. Введите только число.',
    r => {
      const body = `${r.letters(r.int(4, 9))}=${r.int(10, 99)}`;
      return challenge(`HTTP/1.1 200 OK\nContent-Type: text/plain; charset=utf-8\n\n${body}`, Buffer.byteLength(body, 'utf8'),
        ['Пустая строка между заголовками и телом — не часть тела.', 'Все символы данного тела принадлежат ASCII: каждый занимает один байт.']);
    }),
  make(2, 'Параметр URL', 'web', 'easy',
    'Это локальный учебный URL, открывать его не нужно. Декодируйте значение параметра code (percent-encoding), введите значение без имени параметра.',
    r => {
      const answer = `${r.letters(5)}-${r.int(1000, 9999)}`;
      const encoded = [...answer].map(c => '%' + hex(c.charCodeAt(0))).join('');
      return challenge(`https://example.invalid/lesson?mode=demo&code=${encoded}`, answer,
        ['Каждая последовательность %XX обозначает байт в шестнадцатеричной системе.', 'Пример: %41 — буква A.']);
    }),
  make(3, 'Кеш и валидатор', 'web', 'medium',
    'Изучите условный HTTP GET в искусственном примере. Если ETag совпадает с If-None-Match, сервер отвечает 304, иначе 200. Введите код через дефис и номер записи (например 304-42).',
    r => {
      const rev = r.int(100, 999);
      const key = r.letters(5);
      const same = r.int(0, 1) === 1;
      return challenge(`Номер записи: ${rev}\nТекущий ETag: "${key}"\n\nGET /synthetic/record HTTP/1.1\nIf-None-Match: "${same ? key : key + 'X'}"\n\nОтвет: <код>-${rev}`, `${same ? 304 : 200}-${rev}`,
        ['Сравните строковые значения ETag без кавычек.', 'Если значения отличаются, 200 означает актуальное тело.']);
    }),
  make(4, 'Маршрут HTTP', 'web', 'medium',
    'По статическому журналу учебного сайта определите размер последнего успешного ответа GET /docs в байтах. Сеть использовать не нужно.',
    r => {
      const n = r.int(120, 900), m = r.int(1000, 1900), d = r.int(2000, 3000);
      return challenge(rows(['Время','Метод','Путь','Код','Байт'], [
        ['10:00','GET','/docs','200',n], ['10:01','POST','/docs','201',d],
        ['10:02','GET','/docs','304',0], ['10:03','GET','/news','200',d],
        ['10:04','GET','/docs','200',m], ['10:05','GET','/docs','404',87],
      ]), m, ['Успешный ответ для этого задания — 200.', 'Отбросьте остальные методы, пути и коды. Выберите самую позднюю строку.']);
    }),
  make(5, 'Base64 — это кодирование', 'crypto', 'easy',
    'Декодируйте учебную строку Base64 в ASCII. В качестве ответа введите исходную строку без кавычек. Важно: Base64 не является шифрованием.',
    r => {
      const answer = `${r.letters(7)}-${r.int(10, 99)}`;
      return challenge(Buffer.from(answer).toString('base64'), answer,
        ['В Base64 используются латинские буквы, цифры, +, / и иногда = для дополнения.', 'Можно декодировать строку офлайн через любой учебный декодер Base64.']);
    }),
  make(6, 'Шифр Цезаря', 'crypto', 'easy',
    'Учебное слово зашифровано сдвигом по латинскому алфавиту (A–Z). Верните исходное слово. Регистр не важен.',
    r => {
      const original = r.letters(8), shift = r.int(2, 12);
      return challenge(`Сдвиг при шифровании: +${shift}\nШифртекст: ${caesar(original, shift)}`, original,
        ['При расшифровке сдвигайте буквы в обратную сторону.', 'После A при обратном сдвиге идёт Z.']);
    }),
  make(7, 'XOR на бумаге', 'crypto', 'medium',
    'Небольшой искусственный пример побитового XOR: каждый байт преобразован одним указанным байтом ключа. Восстановите исходное ASCII-слово.',
    r => {
      const original = r.letters(5), key = r.int(8, 63);
      return challenge(`Ключ (hex): 0x${hex(key)}\nШифртекст (hex): ${[...original].map(c => hex(c.charCodeAt(0) ^ key)).join(' ')}`,
        original, ['Примените XOR каждого байта к одному и тому же ключу.', 'Переведите получившиеся значения в ASCII.']);
    }),
  make(8, 'Таблица Виженера', 'crypto', 'hard',
    'Расшифруйте слово классическим учебным шифром Виженера, A=0..Z=25. Ключ повторяется циклически. Введите исходные буквы.',
    r => {
      const original = r.letters(12), key = r.letters(4);
      return challenge(`Ключ: ${key}\nШифртекст: ${vign(original, key)}`,
        original, ['Расшифровка: индекс шифробуквы минус индекс соответствующей буквы ключа по модулю 26.', 'Ключ из 4 букв повторяется три раза.']);
    }),
  make(9, 'Сопоставление открытых данных', 'osint', 'easy',
    'Ниже полностью вымышленные расписания и запись камеры. Найдите номер остановки по совпадению цвета, времени и маршрута; введите номер-номер маршрута.',
    r => {
      const route = r.int(20, 89), a = r.int(100, 199), b = r.int(200, 299), c = r.int(300, 399), d = r.int(400, 499);
      return challenge(`Фрагмент записи: красная машина маршрута ${route}, 08:40.\n\n` +
        rows(['Остановка','Цвет','Время','Маршрут'], [[a,'красный','08:30',route],[b,'синий','08:40',route],[c,'красный','08:40',route],[d,'красный','08:40',route+1]]),
        `${c}-${route}`, ['Нужна строка, совпадающая по трём полям.', 'Нельзя использовать данные из внешних источников: вселенная задачи целиком искусственная.']);
    }),
  make(10, 'Часовые пояса', 'osint', 'medium',
    'Два искусственных журнала используют разные часовые пояса. Переведите локальное время события в UTC и найдите совпавшую запись. Ответ: HH:MM-номер записи.',
    r => {
      const hour = r.int(9, 19), minute = r.int(10, 49), shift = r.int(2, 6), id = r.int(1000, 9999);
      const utc = `${String(hour - shift).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
      return challenge(`Локальное событие: ${hour}:${minute}, UTC+${shift}\n\n` +
        rows(['Время UTC','Запись'], [[`${String(hour-shift-1).padStart(2,'0')}:${minute}`,id+1],[utc,id],[`${String(hour-shift).padStart(2,'0')}:${minute+1}`,id+2]]),
        `${utc}-${id}`, ['UTC получается вычитанием смещения часового пояса.', 'В этой задаче переход на предыдущий день не нужен.']);
    }),
  make(11, 'Проверка источника', 'osint', 'hard',
    'В вымышленном архиве авторитетная запись должна иметь тип official, квитанцию VALID и максимальный номер версии. Введите её идентификатор и контрольный номер через дефис.',
    r => {
      const ident = r.letters(4), check = r.int(1000, 9999), v = r.int(2, 8);
      return challenge(rows(['ID','Источник','Квитанция','Версия','Контроль'], [
        [r.letters(4),'official','VALID',v-1,r.int(1000,9999)],
        [r.letters(4),'mirror','VALID',v+3,r.int(1000,9999)],
        [r.letters(4),'official','INVALID',v+1,r.int(1000,9999)],
        [ident,'official','VALID',v,check],
      ]), `${ident}-${check}`, ['Сначала отфильтруйте источник и статус квитанции.', 'Только после этого выбирайте последнюю версию.']);
    }),
  make(12, 'SQL: SUM и WHERE', 'sql', 'easy',
    'Стенд не требуется. Вычислите результат безопасного SELECT на маленькой учебной таблице. Введите число.',
    r => {
      const a = r.int(5, 27), b = r.int(30, 60), c = r.int(2, 11);
      return challenge(`Таблица lessons:\n${rows(['category','minutes'], [['web',a],['linux',999],['web',b],['web',c]])}\n\nSELECT SUM(minutes) FROM lessons WHERE category = 'web';`,
        a+b+c, ['WHERE оставляет строки подходящей категории.', 'SUM складывает их значения.']);
    }),
  make(13, 'SQL: INNER JOIN', 'sql', 'medium',
    'Определите значение SUM запроса на двух безопасных вымышленных таблицах. Ответ — одно число.',
    r => {
      const key = r.int(10, 99), a = r.int(80, 120), b = r.int(30, 70), c = r.int(1, 25);
      return challenge(`teams:\n${rows(['id','name'], [[key,'blue'],[key+1,'red'],[key+2,'green']])}\n\nscores:\n${rows(['team_id','points'], [[key,a],[key+1,999],[key,b],[key+2,888],[key,c]])}\n\nSELECT SUM(s.points) FROM scores s INNER JOIN teams t ON s.team_id=t.id WHERE t.name='blue';`,
        a+b+c, ['Найдите id команды blue.', 'Суммируйте очки только тех строк scores, где team_id равен найденному id.']);
    }),
  make(14, 'SQL: GROUP BY и HAVING', 'sql', 'medium',
    'По таблице вычислите результат запроса. Условие HAVING применяется к группе после SUM. Введите имя группы и итог через дефис.',
    r => {
      const a = r.int(10,40), b = r.int(10,40), total = a+b, threshold = total-1;
      return challenge(`events:\n${rows(['grp','n'], [['A',a],['B',threshold-2],['A',b],['C',threshold-1]])}\n\nSELECT grp, SUM(n) AS total FROM events GROUP BY grp HAVING SUM(n) > ${threshold};`,
        `A-${total}`, ['Сначала сгруппируйте A, B и C.', 'Сложите значения группы, затем примените строгое условие >.']);
    }),
  make(15, 'SQL: DISTINCT и связи', 'sql', 'hard',
    'Учебные таблицы описывают участников и выполненные задания. Вычислите COUNT(DISTINCT participant_id) для уровня medium с успешным статусом. Введите число.',
    r => {
      const a = r.int(10,99), b = r.int(100,299), c = r.int(300,499), d = r.int(500,699), e=r.int(700,999);
      const add = r.int(0,1);
      const item = r.int(1000,9000);
      const data = [[a,item,'ok'],[a,item,'ok'],[b,item+1,'ok'],[c,item,'failed'],[d,item+2,'ok'],[a,item+1,'ok'],[e,item+1,add?'ok':'failed'],[b,item,'ok']];
      return challenge(`challenges:\n${rows(['id','difficulty'], [[item,'medium'],[item+1,'medium'],[item+2,'hard']])}\n\nprogress:\n${rows(['participant_id','challenge_id','status'],data)}\n\nSELECT COUNT(DISTINCT p.participant_id) FROM progress p JOIN challenges c ON c.id=p.challenge_id WHERE c.difficulty='medium' AND p.status='ok';`,
        2+add, ['Оставьте уровни medium и успешные строки.', 'DISTINCT оставляет каждое значение participant_id ровно один раз.']);
    }),
  make(16, 'Разбор журнала защиты', 'forensics', 'medium',
    'В синтетическом журнале политики ровно одно событие имеет outcome=denied и action=change_policy. Введите идентификатор события и минуту через дефис.',
    r => {
      const id=r.int(100,999), m=r.int(10,50);
      return challenge(rows(['UTC','event_id','action','outcome'], [
        [`14:${m-2}`,id+1,'read_policy','denied'],[`14:${m-1}`,id+2,'change_policy','allowed'],
        [`14:${m}`,id,'change_policy','denied'],[`14:${m+1}`,id+3,'login','denied'],
      ]), `${id}-${m}`, ['Фильтр должен включать оба поля одновременно.', 'Минута — две цифры после двоеточия.']);
    }),
  make(17, 'Связь двух записей', 'forensics', 'hard',
    'В искусственных DNS и HTTP логах найдите цепочку: один request_id, DNS outcome=OK и HTTP status=200. Ответ: HTTP bytes и последние две октеты DNS-адреса через дефисы (например 120-2-41).',
    r => {
      const prefix=r.letters(3), a=r.int(11,99), b=r.int(100,900), c=r.int(3,20);
      return challenge(`DNS (адреса из документационного диапазона 192.0.2.0/24):\n${rows(['request_id','outcome','address'], [[prefix+'A','OK',`192.0.2.${a}`],[prefix+'B','NXDOMAIN','-'],[prefix+'C','OK',`192.0.2.${c}`]])}\n\nHTTP:\n${rows(['request_id','status','bytes'], [[prefix+'B',404,12],[prefix+'A',200,b],[prefix+'C',500,9]])}`,
        `${b}-2-${a}`, ['Сначала соедините строки по request_id.', 'Оставьте только пару с OK и 200; адрес состоит из четырёх октетов.']);
    }),
  make(18, 'Порядок байтов', 'pwn', 'easy',
    'Безопасный анализ представления числа: интерпретируйте четыре учебных байта как unsigned 32-bit little-endian. Ответ — десятичное число.',
    r => {
      const a=r.int(1,255), b=r.int(1,8), c=r.int(0,2), n=a+b*256+c*65536;
      return challenge(`Байты (hex): ${hex(a)} ${hex(b)} ${hex(c)} 00`, n,
        ['Младший байт находится первым.', 'Формула: b0 + b1×256 + b2×65536 + b3×16777216.']);
    }),
  make(19, 'Битовые флаги', 'pwn', 'medium',
    'Учебный байт состояния: бит 0 — запись включена, бит 1 — чтение включено, бит 2 — проверка включена, бит 3 — журналирование включено. Введите десятичное значение маски после включения проверки и выключения записи; остальные биты неизменны.',
    r => {
      const n=r.int(16,63);
      return challenge(`Начальное значение (hex): 0x${hex(n)}`, (n|4)&~1,
        ['Биты нумеруются с нуля, самый младший — 0.', 'Установить проверку: включить бит 2. Выключить запись: убрать бит 0.']);
    }),
  make(20, 'Границы безопасного чтения', 'pwn', 'hard',
    'Это задача на корректность проверки границ, не на эксплуатацию. В искусственном формате пакета первые 2 байта дают длину заголовка (little-endian), следующие 2 — длину полезной нагрузки. Определите: ACCEPT или REJECT, затем суммарный требуемый размер через дефис. Правило: заголовок ≥4, заголовок + полезная нагрузка ≤ реально получено байт.',
    r => {
      const h=r.int(3,10), p=r.int(17,78), size=h+p+r.int(-6,5);
      const ok=h>=4 && h+p<=size;
      return challenge(`Начало пакета (hex): ${hex(h)} 00 ${hex(p)} 00\nРеально получено байт: ${size}`,
        `${ok?'ACCEPT':'REJECT'}-${h+p}`, ['Расшифруйте два little-endian числа.', 'Проверяйте длину заголовка и сумму; безопасная программа отклоняет недостаточный пакет.']);
    }),
  ...makeLegacyCatalog(make, challenge),
];

const byId = new Map(CATALOG.map(c => [c.id,c]));
export const metadata = Object.freeze(CATALOG.map(({ create, ...meta }) => Object.freeze(meta)));
export const challengeIds = Object.freeze(CATALOG.map(c => c.id));

export function getInstance(secret, uid, id) {
  const c = byId.get(id);
  if (!c) return null;
  const { create, ...publicMeta } = c;
  return { ...publicMeta, ...create(rng(secret, uid, id)) };
}

export function asPublic(instance, solved, detail = false) {
  const { answer, hints, ...meta } = instance;
  return { ...meta, solved: Boolean(solved), ...(detail ? { hints } : {}) };
}

// Only the expected response is canonicalized; raw answers are not sent to the DB.
export function normalizeAnswer(value) {
  return value.trim().replace(/^SUMI\{([^{}]+)\}$/i, '$1').trim().toUpperCase();
}
