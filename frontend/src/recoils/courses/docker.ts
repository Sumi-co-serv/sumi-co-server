import { ICourse } from "../../types/course";
import { moduleOf as m, section as s } from "./buildCourse";

export const dockerCourse: ICourse = {
  id: 4,
  name: "Мини-курс: Основы Docker",
  description: "Поймите образы и контейнеры, запустите локальный веб-сервис, соберите свой образ и изучите логи.",
  imageUrl: "/courses/docker.svg",
  category: "Инфраструктура", level: "Начальный",
  skills: ["Образы", "Контейнеры", "Dockerfile", "Логи"],
  resources: [{label:"Документация Docker",url:"https://docs.docker.com/get-started/"},{label:"Dockerfile",url:"https://docs.docker.com/build/concepts/dockerfile/"}],
  lessons: [
    m(1, "Глава 1. Что такое Docker?", [
      s(1, "Понятие контейнеризации", "Образ — шаблон файлов и настроек. Контейнер — запущенный или остановленный экземпляр образа со своим состоянием. Контейнеризация изолирует приложение, но обычно использует ядро хоста (в Windows — ядро Linux предоставляется специальной средой). Для учебных задач используйте собственный Docker.", "docker version\ndocker run --rm hello-world", "Запустите hello-world и определите, где находится образ после выхода контейнера.", "Сообщение Hello from Docker! подтверждает успешный запуск; docker image ls покажет скачанный образ; --rm удаляет только завершившийся контейнер.", "Терминал"),
      s(2, "Установка Docker", "На Windows установите Docker Desktop из официального источника и включите поддерживаемый Linux backend. На Linux используйте официальный Docker Engine. Запустите Docker и проверьте, что клиент соединяется с сервером.", "docker version\ndocker info", "Найдите версии Client и Server. Если Server недоступен, проверьте, запущен ли Docker.", "docker version должен показать обе части; сообщения о невозможности подключения требуют запуска среды Docker.", "Терминал"),
    ]),
    m(2, "Глава 2. Основные команды Docker", [
      s(1, "docker run, docker ps, docker stop", "docker run создаёт новый контейнер. -d запускает в фоне, --name присваивает имя, -p связывает порт хоста с портом внутри контейнера. Привяжите учебный HTTP-сервис к 127.0.0.1, чтобы он не слушал внешние интерфейсы.", "docker run --name sumi-lab-nginx -d -p 127.0.0.1:8080:80 nginx:alpine\ndocker ps\n# Откройте http://127.0.0.1:8080\ndocker stop sumi-lab-nginx", "Посмотрите состояние остановленного контейнера и запустите его повторно командой docker start.", "docker ps -a покажет Exited, после docker start sumi-lab-nginx статус изменится на Up.", "Терминал"),
      s(2, "Работа с образами", "docker pull загружает образ, docker image ls выводит локальные образы. Имя:тег определяет релиз/вариант, но тег не всегда неизменяемый. Для воспроизводимости в реальных проектах закрепляют проверенные версии или digest.", "docker pull alpine:3.22\ndocker image ls alpine\ndocker run --rm alpine:3.22 cat /etc/os-release", "Назовите образ и контейнер. Почему docker run --rm не удаляет сам образ?", "alpine:3.22 — образ; при run появляется контейнер. --rm удаляет экземпляр контейнера после выхода, не образ.", "Терминал"),
      s(3, "Логи и проверка сервиса", "docker logs выводит stdout/stderr процесса контейнера. Если сайт не открывается, проверяйте состояние контейнера и port mapping до изменений. Не делайте вывод о доступности только по факту существования образа.", "docker start sumi-lab-nginx\ndocker port sumi-lab-nginx\ndocker logs --tail 10 sumi-lab-nginx\ndocker stop sumi-lab-nginx", "Откройте 127.0.0.1:8080, пока контейнер запущен; затем сравните логи до и после запроса.", "docker port показывает 80/tcp -> 127.0.0.1:8080; в логах может быть GET / и код 200.", "Терминал"),
    ]),
    m(3, "Глава 3. Создание Docker-контейнера", [
      s(1, "Dockerfile", "Dockerfile — рецепт сборки. FROM задаёт базовый образ, COPY добавляет файлы, WORKDIR — рабочую папку, CMD — команду старта. Для примера создайте новую папку с файлами Dockerfile и index.html. Не копируйте .git, пароли, ключи и другие секреты.", "FROM nginx:alpine\nCOPY index.html /usr/share/nginx/html/index.html", "Создайте index.html с <h1>Sumi Docker Lab</h1> и сохраните Dockerfile из примера рядом.", "В папке ровно эти два учебных файла; Dockerfile копирует созданный HTML в каталог Nginx.", "Dockerfile"),
      s(2, "Сборка и запуск контейнера", "docker build создаёт образ из Dockerfile и контекста сборки. -t задаёт имя. Запустите собственный образ на отдельном порту 8081, затем проверьте страницу и остановите именно свой контейнер.", "docker build -t sumi-web-lab .\ndocker run --rm -d --name sumi-web-lab -p 127.0.0.1:8081:80 sumi-web-lab\n# Откройте http://127.0.0.1:8081\ndocker stop sumi-web-lab", "Измените заголовок на Version 2, пересоберите образ и повторите запуск.", "Браузер на порту 8081 показывает новый заголовок; пересборка без перезапуска не обновляет уже запущенный экземпляр.", "Терминал"),
    ]),
    m(4, "Глава 4. Хранение данных", [
      s(1, "Тома", "Файлы внутри контейнера могут потеряться вместе с экземпляром. Named volume позволяет сохранить данные отдельно. Используем уникальный учебный том и не удаляем другие тома.", "docker volume create sumi-lab-data\ndocker run --rm -v sumi-lab-data:/data alpine:3.22 sh -c 'echo hello > /data/note.txt'\ndocker run --rm -v sumi-lab-data:/data alpine:3.22 cat /data/note.txt", "Объясните, почему файл сохранился, хотя первый контейнер удалён.", "Оба контейнера монтировали один и тот же том sumi-lab-data, существующий независимо от контейнера. Ожидаемый вывод hello.", "Терминал"),
    ]),
  ],
};
