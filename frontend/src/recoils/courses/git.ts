import { ICourse } from "../../types/course";
import { moduleOf as m, section as s } from "./buildCourse";

export const gitCourse: ICourse = {
  id: 3,
  name: "Мини-курс: Основы Git",
  description: "Научитесь сохранять историю проекта, сравнивать изменения и работать с ветками без потери кода.",
  imageUrl: "/courses/git.svg",
  category: "Разработка", level: "Начальный",
  skills: ["Коммиты", "Ветки", "Diff", "Совместная работа"],
  resources: [{ label: "Официальное руководство Git", url: "https://git-scm.com/docs/gittutorial" }],
  lessons: [
    m(1, "Глава 1. Введение в Git", [
      s(1, "Что такое Git?", "Git хранит историю снимков файлов. Рабочий каталог — текущие файлы; индекс — выбранные изменения для коммита; коммит — запись истории. GitHub — один из хостингов Git, но локальный Git работает и без интернета.", "git --version\ngit status", "Объясните, почему git status вне репозитория сообщает об ошибке, хотя git --version работает.", "Программа Git установлена, но в текущем каталоге или выше нет Git-репозитория.", "Терминал"),
      s(2, "Установка Git", "Устанавливайте Git с официального git-scm.com. Настройте имя и email только в учебном репозитории (эти данные войдут в коммит). Не используйте здесь рабочий репозиторий. Команды даны для Bash или Git Bash.", "mkdir sumi-git-lab\ncd sumi-git-lab\ngit init -b main\ngit config user.name 'Student'\ngit config user.email 'student@example.invalid'", "Проверьте текущую ветку и имя автора.", "git status сообщает On branch main; git config user.name выводит Student.", "Git Bash"),
    ]),
    m(2, "Глава 2. Основные команды", [
      s(1, "git init, git clone, git status", "git init создаёт новый репозиторий, git clone копирует существующий. git status показывает неотслеживаемые, изменённые и подготовленные файлы. На этом этапе создаём обычный текстовый файл в sumi-git-lab.", "printf '# Git lab\\n' > README.md\ngit status --short\ngit add README.md\ngit status --short", "Сравните статус README.md до и после git add.", "До git add — ?? README.md, после — A  README.md. Изменение ещё не стало коммитом.", "Git Bash"),
      s(2, "git add, git commit, git push", "git commit записывает снимок индекса. git push передаёт локальные коммиты на настроенный удалённый сервер; в упражнении отправка не требуется. git diff показывает неподготовленные изменения, git diff --staged — индекс.", "git diff --staged\ngit commit -m 'Add lab README'\nprintf 'Practice\\n' >> README.md\ngit diff\ngit status --short", "Сохраните дополнение строки Practice вторым коммитом.", "git add README.md; git commit -m 'Add practice note'; git log --oneline показывает два коммита.", "Git Bash"),
      s(3, "История изменений", "git log --oneline показывает краткую историю, git show — содержимое выбранного коммита. HEAD — текущий коммит. Сначала изучайте историю без изменения файлов.", "git log --oneline\ngit show HEAD\ngit diff HEAD~1 HEAD", "Найдите, какая строка добавлена последним коммитом.", "В git show HEAD или git diff HEAD~1 HEAD добавленная строка помечена +Practice.", "Git Bash"),
    ]),
    m(3, "Глава 3. Ветвление и слияние", [
      s(1, "Работа с ветками", "Ветка — изменяемая ссылка на коммит. git switch -c создаёт ветку и переключает на неё. Слияние объединяет историю веток. Работайте только в учебной папке с сохранёнными изменениями.", "git switch -c feature/notes\nprintf 'New notes\\n' > notes.txt\ngit add notes.txt\ngit commit -m 'Add notes'\ngit switch main\ngit merge feature/notes", "Убедитесь, что notes.txt существует в main и история чистая.", "git status сообщает clean; cat notes.txt выводит New notes; git log --oneline --all --graph содержит коммит Add notes.", "Git Bash"),
      s(2, "Восстановление своей правки", "Перед отменой проверяйте git diff. git restore --staged убирает файл из индекса, сохраняя изменение в каталоге. Это безопасно для подготовленной учебной правки; не путайте с git restore без --staged.", "printf 'Draft\\n' >> notes.txt\ngit add notes.txt\ngit diff --staged\ngit restore --staged notes.txt\ngit diff", "Докажите, что Draft не исчезла из файла после снятия с индекса.", "git diff показывает +Draft, а git diff --staged пуст. Файл изменён, но не подготовлен к коммиту.", "Git Bash"),
    ]),
  ],
};
