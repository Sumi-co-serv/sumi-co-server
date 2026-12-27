// Safe synthetic adaptations of the 24 historical Sumi-co exercises.
// Never load real targets, execute a supplied HTML/program, or query live profiles.
// The caller supplies the same server-only deterministic per-UID RNG used for v2-001..020.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const table = (headers, data) => [headers.join(' | '), ...data.map(row => row.join(' | '))].join('\n');
const asciiHex = n => n.toString(16).toUpperCase().padStart(2, '0');
const label = n => String(n).padStart(2, '0');
const rotate = (s, shift) => [...s].map(c => alphabet[(alphabet.indexOf(c) + shift + 26) % 26]).join('');
const escapeText = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function makeLegacyCatalog(make, challenge) {
  const legacy = (n, ...args) => ({ ...make(20 + n, ...args), legacyLevel: n });
  return [
    legacy(1, 'Source Inspection — чтение разметки', 'web', 'easy',
      'Изучите текстовый снимок вымышленной HTML-разметки (он не исполняется). Введите значение data-ref элемента со статусом review.',
      r => {
        const refs = [r.letters(4)+'-'+r.int(100,199),r.letters(4)+'-'+r.int(200,299),r.letters(4)+'-'+r.int(300,399)];
        return challenge([
          '<section aria-label="Учебный архив">',
          '  <article data-state="draft" data-ref="'+refs[0]+'">Черновик</article>',
          '  <article data-state="review" data-ref="'+refs[1]+'">На проверке</article>',
          '  <article data-state="closed" data-ref="'+refs[2]+'">Закрыт</article>',
          '</section>',
        ].join('\n'), refs[1], ['Смотрите на атрибут data-state.', 'Нужен data-ref именно у найденного элемента.']);
      }),
    legacy(2, 'Local Storage — область хранения', 'web', 'easy',
      'Прочитайте статический учебный снимок хранилища. Для текущего origin и указанного пространства ключей найдите значение color. Ответ: цвет-код ревизии.',
      r => {
        const rev=r.int(100,999), color=['BLUE','GREEN','VIOLET'][r.int(0,2)];
        return challenge('Текущий origin: https://portal.example.invalid\nСхема ключей: lesson/v4/\n\n'+table(
          ['Origin','Ключ','Значение'],[
            ['https://archive.example.invalid','lesson/v4/color','RED-'+(rev+1)],
            ['https://portal.example.invalid','lesson/v3/color','AMBER-'+(rev+2)],
            ['https://portal.example.invalid','lesson/v4/color',color+'-'+rev],
            ['https://portal.example.invalid','lesson/v4/font','NORMAL-'+(rev+3)],
          ]), color+'-'+rev, ['Хранилище привязано к origin.', 'Проверьте версию пространства ключей и имя настройки.']);
      }),
    legacy(3, 'Cookie Challenge — срок и атрибуты', 'web', 'easy',
      'Сравните статические учебные записи cookie. Политика: для настройки интерфейса нужны Secure, SameSite=Strict и ненулевой Max-Age. Введите имя выбранной записи и срок в секундах через дефис.',
      r => {
        const n=r.int(2,9)*60, name='prefs'+r.int(10,99);
        return challenge(table(['Cookie','Secure','SameSite','Max-Age'],[
          [name+'A','yes','Lax',n+60],[name+'B','no','Strict',n+120],
          [name+'C','yes','Strict',n],[name+'D','yes','Strict',0],
        ]), (name+'C-'+n).toUpperCase(), ['Нужны одновременно все три условия.', 'Max-Age измеряется в секундах; ноль не подходит.']);
      }),
    legacy(4, 'Console Trap — чтение вывода', 'web', 'easy',
      'Рассмотрите безопасный псевдокод учебной консоли. Выполните присваивания сверху вниз на бумаге. Введите точную строку после PRINT.',
      r => {
        const word=r.letters(5), n=r.int(10,35), step=r.int(2,9);
        return challenge('LET word = "'+word+'"\nLET n = '+n+'\nLET step = '+step+'\nn = n + step\nword = REVERSE(word)\nPRINT word + "-" + n',
          [...word].reverse().join('')+'-'+(n+step), ['REVERSE меняет порядок букв.', 'Сначала обновляется n, затем печатается строка.']);
      }),
    legacy(5, 'XSS через URL — безопасный вывод текста', 'web', 'medium',
      'В статическом сравнении выходов определите, какой вариант показывает учебную строку как текст, а не как разметку. Правило: литералы &, <, > кодируются в &amp;, &lt;, &gt;. Введите букву варианта и число сущностей.',
      r => {
        const code=r.letters(4), n=r.int(10,99), input='<NOTE '+code+'> & '+n;
        const safe=escapeText(input), variants=[safe.replace('&amp;','&'),safe,safe.replace('&lt;','<')];
        const shift=r.int(0,2), rotated=variants.slice(shift).concat(variants.slice(0,shift));
        const correct=rotated.indexOf(safe), count=(safe.match(/&(?:amp|lt|gt);/g)||[]).length;
        return challenge('Вход (только литеральный текст): '+input+'\n\n'+table(['Вариант','Сохранённая текстовая запись'],rotated.map((v,i)=>[alphabet[i],v])),
          alphabet[correct]+'-'+count, ['Сравнивайте все подлежащие кодированию символы.', 'Ни одну строку не нужно вставлять в HTML или исполнять.']);
      }),
    legacy(6, 'Base64 и безопасный текст', 'crypto', 'medium',
      'Декодируйте Base64 в ASCII, затем определите число символов, которые надо кодировать для текстового вывода в HTML: &, <, >. Ответ: число символов исходной строки-число таких символов.',
      r => {
        const code=r.letters(r.int(3,7)), text='<'+code+'> '+('&'.repeat(r.int(1,4)))+' '+r.int(10,99);
        return challenge('Base64: '+Buffer.from(text,'ascii').toString('base64'),text.length+'-'+[...text].filter(c=>'&<>'.includes(c)).length,
          ['Сначала обычное декодирование, без исполнения.', 'Посчитайте длину ASCII-строки и число буквальных символов &, <, >.']);
      }),
    legacy(7, 'Bypass Login — доверенный источник состояния', 'web', 'medium',
      'Сравните искусственные журналы интерфейса и решения сервера. Только серверный итог VERIFIED с совпадающим номером запроса подтверждает состояние. Введите идентификатор соответствующей записи журнала.',
      r => {
        const id=r.int(100,999), token=r.letters(4);
        return challenge('Номер текущего запроса: '+token+'\n\n'+table(['Запись','Запрос','Источник','Итог'],[
          [id+1,token,'UI','VERIFIED'],[id+2,token+'X','server','VERIFIED'],
          [id+3,token,'server','REJECTED'],[id,token,'server','VERIFIED'],
        ]), id, ['Интерфейс не является источником доверенного решения.', 'Должны совпать номер запроса, источник и итог.']);
      }),
    legacy(8, 'Robots.txt — чтение правил индексации', 'web', 'easy',
      'Прочитайте искусственный robots.txt. Для учебного робота LumenBot найдите названный в его блоке запрещённый каталог, без завершающего / и без первого /. Строки не являются адресами реального сайта.',
      r => {
        const name='archive-'+r.int(100,999);
        return challenge('User-agent: AtlasBot\nDisallow: /drafts-'+r.int(100,999)+'/\n\nUser-agent: LumenBot\nDisallow: /'+name+'/\n\nUser-agent: *\nDisallow: /cache-'+r.int(100,999)+'/',
          name.toUpperCase(), ['Выберите блок LumenBot.', 'robots.txt — рекомендация индексатору, а не механизм доступа. Ничего открывать не нужно.']);
      }),
    legacy(9, 'Hidden Admin Check — проверка данных формы', 'web', 'medium',
      'Вымышленная форма заказа передаёт количество и локальную оценку стоимости. Сервер использует только цену из учебного каталога. Рассчитайте верную сумму покупки, игнорируя оценку формы.',
      r => {
        const code='P'+r.int(100,999), quantity=r.int(2,7), price=r.int(11,79), local=price*quantity+r.int(1,9);
        return challenge('Форма (учебный снимок):\nproduct='+code+'\nquantity='+quantity+'\nclientEstimate='+local+'\n\n'+table(['Товар','Серверная цена'],[
          [code+'X',price+10],[code,price],[code+'Y',price+20],
        ]),price*quantity,['Найдите товар с точным кодом.', 'Умножьте его серверную цену на количество; не используйте clientEstimate.']);
      }),
    legacy(10, 'Cookie Bypass — проверка сеанса', 'web', 'medium',
      'По вымышленному отчёту проверки сеансов выберите запись, у которой подпись VALID, срок ACTIVE и пользовательский идентификатор совпадает с запрошенным. Введите номер записи.',
      r => {
        const uid='STU-'+r.int(100,999), n=r.int(1000,9999);
        return challenge('Запрошенный участник: '+uid+'\n\n'+table(['Запись','Участник','Подпись','Срок'],[
          [n+1,uid,'INVALID','ACTIVE'],[n+2,uid,'VALID','EXPIRED'],
          [n+3,uid+'X','VALID','ACTIVE'],[n,uid,'VALID','ACTIVE'],
        ]),n,['Надпись интерфейса не важна.', 'Нужны все три серверных условия.']);
      }),
    legacy(11, 'Discord Investigation — архив канала', 'osint', 'easy',
      'Полностью вымышленный архив учебного сообщества: найдите закреплённое объявление в канале #events с указанной датой. Введите код события. Не ищите людей или каналы в интернете.',
      r => {
        const day='2026-01-'+label(r.int(10,24)), key=r.letters(4)+'-'+r.int(100,999);
        return challenge('Нужная дата: '+day+'\n\n'+table(['Дата','Канал','Закреплено','Код события'],[
          [day,'#news','yes',key+'A'],[day,'#events','no',key+'B'],
          ['2026-02-01','#events','yes',key+'C'],[day,'#events','yes',key],
        ]),key,['Фильтруйте по каналу, дате и закреплению.', 'Нужен код только одной строки.']);
      }),
    legacy(12, 'Google Docs: скрытый след — версии документа', 'forensics', 'medium',
      'В искусственном журнале версий документа найдите первую опубликованную версию, в которой status=DONE. Введите ID версии и код проверки через дефис.',
      r => {
        const base=r.int(10,70), key=r.letters(5);
        return challenge(table(['Версия','Состояние публикации','status','Контроль'],[
          ['V'+base,'published','DRAFT',key+'A'],['V'+(base+1),'draft','DONE',key+'B'],
          ['V'+(base+2),'published','DONE',key],['V'+(base+3),'published','DONE',key+'C'],
        ]),'V'+(base+2)+'-'+key,['Пропустите неопубликованные снимки.', 'Из опубликованных с DONE выберите минимальный номер версии.']);
      }),
    legacy(13, 'PWN: открытый доступ — разрешения файла', 'pwn', 'medium',
      'Учебная проверка модели прав файла. Формат rwx; права чтения r, записи w, исполнения x. Если доступ запрошен участником группы, применяются только групповые права. Введите через дефис имя файла и итог ALLOW/DENY для указанной операции.',
      r => {
        const name='FILE'+r.int(100,999), op=['read','write','execute'][r.int(0,2)];
        const mask=r.int(0,7), group=[mask&4?'r':'-',mask&2?'w':'-',mask&1?'x':'-'].join('');
        const bit={read:4,write:2,execute:1}[op];
        return challenge('Файл: '+name+'\nВладелец: rwx\nГруппа: '+group+'\nОстальные: ---\nРоль: member-of-group\nОперация: '+op,
          name+'-'+((mask&bit)?'ALLOW':'DENY'),['В этой искусственной модели роль member-of-group использует права группы.', 'Для read ищите r, write — w, execute — x.']);
      }),
    legacy(14, 'Telegram: поиск лидера — верификация роли', 'osint', 'medium',
      'В вымышленном проекте есть зеркало каталога ролей и официальный архив. Определите условный позывной действующего координатора команды, номер которой указан в условии. Никаких внешних профилей.',
      r => {
        const team='TEAM-'+r.int(10,99), role=r.letters(5);
        return challenge('Команда: '+team+'\n\n'+table(['Команда','Источник','Роль','Статус','Позывной'],[
          [team,'mirror','coordinator','active',role+'A'],[team,'official','coordinator','archived',role+'B'],
          [team,'official','editor','active',role+'C'],[team,'official','coordinator','active',role],
        ]),role,['Проверяйте официальный источник.', 'Нужны именно действующий координатор и заданная команда.']);
      }),
    legacy(15, 'SteamID — сопоставление вымышленных игроков', 'osint', 'medium',
      'В закрытом учебном наборе игровой турнир использует локальные ID с префиксом PLAYER. Сопоставьте событие результата с каталогом игроков по ID. Ответ: псевдоним-очки. Все данные вымышлены.',
      r => {
        const base=r.int(100,999), alias=r.letters(5), score=r.int(250,750), id='PLAYER-'+base;
        return challenge('Событие: '+id+' | '+score+' очков\n\n'+table(['ID','Псевдоним'],[
          ['PLAYER-'+(base+1),alias+'A'],['PLAYER-'+(base+2),alias+'B'],[id,alias],['PLAYER-'+(base+3),alias+'C'],
        ]),alias+'-'+score,['Используйте точное совпадение локального ID.', 'Добавьте очки из события результата.']);
      }),
    legacy(16, 'Geo OSINT — маршрут на учебной сетке', 'osint', 'medium',
      'Найдите объект на вымышленной сетке: координаты (X,Y) считаются с 0, X растёт на восток, Y — на север. Сделайте указанные шаги. Введите координаты финиша через дефис, затем буквенный код ячейки.',
      r => {
        const x=r.int(1,4), y=r.int(1,4), east=r.int(1,2), north=r.int(1,2), targetX=x+east,targetY=y+north;
        const code=r.letters(3);
        return challenge('Старт: X='+x+', Y='+y+'\nШаги: восток '+east+'; север '+north+'\n\n'+table(['X','Y','Код'],[
          [targetX-1,targetY,code+'A'],[targetX,targetY-1,code+'B'],[targetX,targetY,code],[targetX+1,targetY,code+'C'],
        ]),targetX+'-'+targetY+'-'+code,['При движении на восток меняется X.', 'После вычисления X,Y найдите соответствующую строку таблицы.']);
      }),
    legacy(17, 'Git Photo — снимки истории файлов', 'forensics', 'medium',
      'В учебном архиве истории репозитория найдите самый ранний опубликованный снимок изображения с указанной контрольной меткой. Введите номер коммита.',
      r => {
        const mark=r.letters(5), base=r.int(100,999);
        return challenge('Целевая контрольная метка: '+mark+'\n\n'+table(['Коммит','Файл','Метка','Публикация'],[
          [base,'photo.png',mark+'X','yes'],[base+1,'photo.png',mark,'no'],
          [base+2,'photo.png',mark,'yes'],[base+3,'photo.png',mark,'yes'],
        ]),base+2,['Порядок задан номерами коммитов.', 'Нужны точная метка, публикация yes и минимальный номер.']);
      }),
    legacy(18, 'Git Crypto — координатный шифр', 'crypto', 'hard',
      'Учебный книжный шифр: каждая пара row-col указывает на букву в таблице. Строки и столбцы нумеруются с 1. Прочитайте буквы по порядку пар, введите полученную строку.',
      r => {
        const deck=[...alphabet].map(c=>({c,k:r.int(0,999999)})).sort((a,b)=>a.k-b.k||a.c.localeCompare(b.c)).map(o=>o.c);
        const grid=[deck.slice(0,6),deck.slice(6,12),deck.slice(12,18),deck.slice(18,24),deck.slice(24,26)];
        const seq=Array.from({length:9},()=>r.int(0,25));
        const coords=seq.map(i=>(Math.floor(i/6)+1)+'-'+(i%6+1)).join(' ');
        return challenge('Таблица (строка : буквы слева направо):\n'+grid.map((row,i)=>(i+1)+': '+row.join(' ')).join('\n')+'\nПары row-col: '+coords,
          seq.map(i=>deck[i]).join(''),['Первая координата — строка, вторая — столбец.', 'Считайте с единицы, обрабатывайте пары слева направо.']);
      }),
    legacy(19, 'Git Hidden — история изменения параметра', 'forensics', 'hard',
      'В искусственной истории конфигурации найдите первый коммит, где очередная запись mode стала отличаться от значения SAFE, а последующая запись вернула SAFE. Ответ: номер первого такого коммита и номер возврата через дефис.',
      r => {
        const b=r.int(100,900), alt=r.letters(4);
        return challenge(table(['Коммит','Ключ','Новое значение'],[
          [b,'mode','SAFE'],[b+1,'title',alt],[b+2,'mode',alt],
          [b+3,'title','SAFE'],[b+4,'mode','SAFE'],[b+5,'mode','SAFE'],
        ]),(b+2)+'-'+(b+4),['Не смешивайте ключи title и mode.', 'Отследите первое отклонение mode и первый последующий возврат.']);
      }),
    legacy(20, 'Base Bytes — обратная цепочка кодирований', 'crypto', 'hard',
      'В этом искусственном примере ASCII-слово сначала преобразовано XOR с одним указанным байтом ключа, далее байты перевёрнуты и закодированы Base64. Восстановите исходное слово. Ключ задан именно как hex-байт, а не текст.',
      r => {
        const word=r.letters(r.int(6,10)), key=r.int(5,63);
        const cipher=Buffer.from([...word].map(c=>c.charCodeAt(0)^key).reverse()).toString('base64');
        return challenge('Ключ hex: 0x'+asciiHex(key)+'\nBase64: '+cipher,word,
          ['Выполняйте операции в обратном порядке: Base64, переворот байтов, XOR.', 'XOR с тем же ключом восстанавливает исходные байты.']);
      }),
    legacy(21, 'CEA BAS — ROT13 и Base64', 'crypto', 'medium',
      'Учебная строка из букв A–Z сначала преобразована поворотом ROT13, затем закодирована Base64. Декодируйте Base64 и отмените ROT13. Ответ — только исходные буквы, без обёртки.',
      r => {
        const word=r.letters(9);
        return challenge('Base64: '+Buffer.from(rotate(word,13),'ascii').toString('base64'),word,
          ['Base64 — слой кодирования, не шифр.', 'ROT13 применяется к буквам и является обратным самому себе.']);
      }),
    legacy(22, 'Gravity Colors — чтение RGB-палитры', 'crypto', 'medium',
      'Учебная палитра переводит три точных RGB-цвета в цифры. Декодируйте последовательность образцов слева направо. Введите цифры подряд, включая возможные ведущие нули.',
      r => {
        const palette=['#'+asciiHex(r.int(16,79))+'1122','#22'+asciiHex(r.int(80,143))+'44','#5566'+asciiHex(r.int(144,207))];
        const indices=Array.from({length:7},()=>r.int(0,2));
        return challenge('Палитра:\n'+table(['RGB','Цифра'],palette.map((v,i)=>[v,i]))+'\nОбразцы: '+indices.map(i=>palette[i]).join(' '),
          indices.join(''),['RGB-записи здесь точны, без приближений по цвету.', 'Сохраняйте порядок и не убирайте ведущие нули.']);
      }),
    legacy(23, 'Hexahue Matrix — цветовая матрица', 'crypto', 'hard',
      'В вымышленной цветовой матрице код ячейки образуется из двух подписанных символами цветовых меток. Используйте таблицу переходов, читайте строки слева направо сверху вниз, до ячейки STOP. Ответ — буквы до STOP.',
      r => {
        const letters=r.letters(6), pairs=['RB','BR','GY','YG','RP','PR'];
        const seq=Array.from({length:5},()=>r.int(0,5));
        const matrix=[seq.slice(0,3).map(i=>pairs[i]),[...seq.slice(3).map(i=>pairs[i]),'STOP']];
        return challenge('Таблица переходов:\n'+table(['Пара','Буква'],pairs.map((v,i)=>[v,letters[i]]))+'\nМатрица:\n'+matrix.map(row=>row.join(' ')).join('\n'),
          seq.map(i=>letters[i]).join(''),['Сопоставляйте пары точно, RB и BR различны.', 'Чтение построчное; STOP не является буквой.']);
      }),
    legacy(24, 'Interactive Crypto — двоичный журнал', 'crypto', 'medium',
      'Статический журнал учебного терминала возвращает 8-битные ASCII-байты только для строк со статусом OK. Соберите байты по порядку номера, декодируйте в ASCII. Ответ — исходные буквы; никаких программ запускать не нужно.',
      r => {
        const word=r.letters(6), noise=r.letters(2);
        const bits=c=>c.charCodeAt(0).toString(2).padStart(8,'0');
        const data=Array.from(word,(c,i)=>[i*2+1,'OK',bits(c)]);
        data.splice(2,0,[4,'REJECTED',bits(noise[0])]);
        data.push([12,'REJECTED',bits(noise[1])]);
        return challenge(table(['№','Статус','Байт'],data),word,['Отфильтруйте только OK.', 'Каждая группа из восьми бит — ASCII-код одной буквы.']);
      }),
  ];
}
