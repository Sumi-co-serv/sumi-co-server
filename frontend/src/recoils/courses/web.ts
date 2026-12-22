import { ICourse } from "../../types/course";
import { moduleOf as m, section as s } from "./buildCourse";

export const webCourse: ICourse = {
  id: 5,
  name: "Мини-курс: Web для начинающих",
  description: "Создайте собственную страницу с семантической разметкой, адаптивным дизайном и интерактивными элементами.",
  imageUrl: "/courses/web.svg",
  category: "Разработка", level: "Начальный",
  skills: ["HTML", "CSS", "JavaScript", "Адаптивность"],
  resources: [{label:"MDN: обучение веб-разработке",url:"https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started"}],
  lessons: [
    m(1, "Глава 1. Что такое Web?", [
      s(1, "Краткое введение", "HTML задаёт содержимое, CSS — внешний вид, JavaScript — поведение. Браузер интерпретирует эти файлы и рисует страницу. Для практики используйте отдельную папку с index.html, style.css и app.js; можно открывать HTML напрямую без сервера.", "<h1>Мой первый сайт</h1>\n<p>Я учусь создавать Web.</p>", "Создайте новую папку и файл index.html с этим текстом. Откройте файл в браузере.", "Отображаются заголовок и абзац, а не сами HTML-теги.", "HTML"),
    ]),
    m(2, "Глава 2. Основы HTML", [
      s(1, "Структура HTML-документа", "DOCTYPE сообщает браузеру стандартный режим. head — метаданные, body — видимое содержимое. lang и meta charset помогают доступности и отображению языка; viewport нужен для мобильной адаптации.", "<!doctype html>\n<html lang=\"ru\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>Sumi Lab</title>\n  <link rel=\"stylesheet\" href=\"style.css\">\n</head>\n<body>\n  <main>\n    <h1>Мои курсы</h1>\n    <p>HTML, CSS, JavaScript</p>\n  </main>\n</body>\n</html>", "Замените содержимое index.html, задайте свой заголовок и текст.", "Вкладка браузера показывает Sumi Lab; на странице виден ваш заголовок. Кириллица читается корректно.", "HTML"),
      s(2, "Изображения и ссылки", "img отображает изображение, alt описывает его для вспомогательных технологий. a создаёт переход. Ссылки можно относить к локальным файлам. Добавьте учебную картинку, которую создали сами или имеете право использовать.", "<img src=\"course.png\" alt=\"Рабочая тетрадь по Web\" width=\"240\">\n<a href=\"https://developer.mozilla.org/\">Документация MDN</a>", "Положите рядом своё изображение course.png и добавьте разметку в main.", "Изображение открывается; при выключении картинки остаётся понятный alt, ссылка ведёт на MDN.", "HTML"),
    ]),
    m(3, "Глава 3. Основы CSS", [
      s(1, "Что такое CSS?", "Селектор выбирает элементы, свойство задаёт оформление. box-sizing: border-box включает padding и border в заданную ширину. max-width ограничивает строку на больших экранах; margin: auto центрирует блок.", "* { box-sizing: border-box; }\nbody { margin: 0; font: 16px system-ui; background: #edf2f8; }\nmain { max-width: 760px; margin: auto; padding: 24px; }\nh1 { color: #183b60; }\nimg { max-width: 100%; height: auto; }", "Сохраните как style.css и обновите страницу. Сузьте браузер.", "Заголовок стал синим, боковых полос прокрутки нет, изображение не превышает ширину контейнера.", "CSS"),
      s(2, "Адаптивная сетка", "CSS Grid позволяет формировать карточки, количество столбцов автоматически меняется при уменьшении ширины. minmax(min(100%, 230px), 1fr) не заставляет карточки выходить за узкий экран.", ".grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));\n  gap: 16px;\n}\n.card { padding: 20px; background: white; border-radius: 12px; }", "Добавьте в main div с class=grid и три вложенных article с class=card и разным текстом.", "На широком экране карточки стоят рядом, на узком — перестраиваются в один столбец.", "CSS"),
    ]),
    m(4, "Глава 4. Основы JavaScript", [
      s(1, "JavaScript для начинающих", "DOM представляет элементы страницы в виде объектов. querySelector ищет элемент, addEventListener подписывается на событие. textContent изменяет текст без интерпретации HTML.", "const button = document.querySelector('#learn');\nconst result = document.querySelector('#result');\nbutton.addEventListener('click', () => {\n  result.textContent = 'Первый урок пройден!';\n});", "Создайте app.js и добавьте в HTML кнопку <button id=\"learn\">Готово</button>, абзац <p id=\"result\"></p> и <script src=\"app.js\" defer></script> в head.", "При нажатии на кнопку текст результата меняется. До клика результат пуст.", "JavaScript"),
      s(2, "Мини-проект: счётчик", "События позволяют обновлять состояние. Сохраним значение в переменной, добавим его при клике и отобразим через textContent. Не подставляйте пользовательский ввод через innerHTML.", "let count = 0;\nconst button = document.querySelector('#learn');\nconst result = document.querySelector('#result');\nbutton.addEventListener('click', () => {\n  count += 1;\n  result.textContent = 'Пройдено: ' + count;\n});", "Замените app.js этим кодом и нажмите три раза. Добавьте отдельную кнопку сброса по своему решению.", "После трёх кликов отображается Пройдено: 3. Обработчик сброса устанавливает count=0 и обновляет текст.", "JavaScript", 25),
    ]),
  ],
};
