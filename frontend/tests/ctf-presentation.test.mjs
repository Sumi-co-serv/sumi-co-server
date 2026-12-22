import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontend = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = await mkdtemp(join(tmpdir(), "sumi-ctf-presentation-"));
try {
  const bundle = join(scratch, "overview.cjs");
  await build({
    stdin: {
      contents: `
        import React from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { StaticRouter } from "react-router-dom/server";
        import { CTFOverview } from "./src/pages/ctf-presentation/CTFOverview";
        export function render(grouped, userData) {
          return renderToStaticMarkup(<StaticRouter location="/ctf">
            <CTFOverview grouped={grouped} userData={userData} />
          </StaticRouter>);
        }`,
      resolveDir: frontend,
      loader: "tsx",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    jsx: "automatic",
    loader: { ".css": "empty" },
    outfile: bundle,
  });
  const { render } = await import(pathToFileURL(bundle));
  test("lists synthetic categories, preserves level routes and completion marker", () => {
    const html = render({
      web: [
        { id: "901", title: "Учебный пример" },
        { id: "902", title: "Другое упражнение" },
      ],
      "прочее": [{ id: "903", title: "Новый раздел" }],
    }, { completed: [902] });
    assert.match(html, /CTF Задания/);
    assert.match(html, /href="\/portal"/);
    assert.match(html, /href="\/ctf\/levels\/901"/);
    assert.match(html, /href="\/ctf\/levels\/902"/);
    assert.match(html, /href="\/ctf\/levels\/903"/);
    assert.equal((html.match(/class="ctf-level-card(?: ctf-level-card-complete)?"/g) || []).length, 3);
    assert.equal((html.match(/✓ Пройдено/g) || []).length, 1);
    assert.equal((html.match(/Не пройдено/g) || []).length, 2);
    assert.match(html, /Учебный пример/);
    assert.match(html, /Новый раздел/);
  });

  test("empty and guest states do not invent completed items", () => {
    const empty = render({}, null);
    assert.match(empty, /Пока нет заданий/);
    const guest = render({ web: [{ id: "901", title: "Учебный пример" }] }, null);
    assert.doesNotMatch(guest, /✓ Пройдено/);
    assert.match(guest, /Не пройдено/);
  });
} finally {
  await rm(scratch, { recursive: true, force: true });
}
