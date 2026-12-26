import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontend = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = await mkdtemp(join(tmpdir(), "sumi-leaderboard-view-"));
try {
  const bundle = join(scratch, "view.cjs");
  await build({
    stdin: {
      contents: `
        import React from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { StaticRouter } from "react-router-dom/server";
        import { LeaderboardView } from "./src/pages/ctf-leaderboard/LeaderboardView";
        export function render(props) {
          return renderToStaticMarkup(<StaticRouter location="/ctf/leaderboard">
            <LeaderboardView {...props} />
          </StaticRouter>);
        }`,
      resolveDir: frontend, loader: "tsx",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    jsx: "automatic",
    loader: { ".css": "empty" },
    outfile: bundle,
  });
  const { render } = await import(pathToFileURL(bundle));
  const entries = [
    { uid: "profile-a", name: "Али", points: 100, avatarEmoji: "🛡️" },
    { uid: "profile-b", name: "Бек", points: 200 },
    { uid: "profile-c", name: "Сара", points: 0 },
    { uid: "profile-d", name: "Дана", points: 150 },
  ];

  test("renders podium, ranked participant links and current-user marker at leaderboard entry point", () => {
    const html = render({ entries, viewer: { uid: "profile-a", photo: null }, sourceLabel: "CTF · прежние задания" });
    assert.match(html, /Рейтинг участников/);
    assert.match(html, /CTF · прежние задания/);
    assert.match(html, /Лидеры соревнования/);
    assert.equal((html.match(/lb-podium-card--[123]/g) || []).length, 3);
    assert.equal((html.match(/class="lb-row(?: lb-is-current)?"/g) || []).length, 4);
    assert.match(html, /href="\/ctf\/user\/profile-b"/);
    assert.match(html, /href="\/ctf\/user\/profile-d"/);
    assert.match(html, /href="\/ctf\/user\/profile-c"/);
    assert.match(html, /Это ты/);
    assert.match(html, /🛡️/);
    assert.match(html, /aria-label="Место 1\. Бек, 200 баллов\. Профиль участника"/);
    assert.match(html, /type="search"/);
    assert.doesNotMatch(html, /profile-b@/);
  });

  test("loading, error, and empty states show no rankings", () => {
    const loading = render({ entries, loading: true });
    assert.match(loading, /Загружаем рейтинг/);
    const error = render({ entries, error: "Ошибка связи", onRetry: () => {} });
    assert.match(error, /Рейтинг временно недоступен/);
    assert.match(error, /Повторить загрузку/);
    const empty = render({ entries: [] });
    assert.match(empty, /Рейтинг пока пуст/);
    for (const state of [loading, error, empty]) {
      assert.doesNotMatch(state, /lb-podium-card/);
      assert.doesNotMatch(state, /Лидеры соревнования/);
    }
  });

  test("verified data source can omit old profile links and labels scores independently", () => {
    const html = render({
      entries: [entries[0]],
      title: "Рейтинг новой платформы",
      sourceLabel: "Серверная проверка",
      sourceNote: "Только новые баллы.",
      profilePath: () => null,
    });
    assert.match(html, /Рейтинг новой платформы/);
    assert.match(html, /Только новые баллы/);
    assert.doesNotMatch(html, /href="\/ctf\/user\//);
  });
} finally {
  await rm(scratch, { recursive: true, force: true });
}
