import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const demo = readFileSync(new URL("../public/demo.html", import.meta.url), "utf8");
const doc = readFileSync(new URL("../docs/mvp-publico.md", import.meta.url), "utf8");

test("demo pública é sintética, sem segredo e com auto-merge desligado", () => {
  assert.match(demo, /SIM-1/);
  assert.match(demo, /auto-merge desligado/i);
  assert.doesNotMatch(demo, /(sk-[A-Za-z0-9]|ghp_|github_pat_|BEGIN .*PRIVATE KEY)/);
});

test("MVP público declara gates honestos e piloto com PR rascunho", () => {
  assert.match(doc, /G1 Triagem confiável \| Não atingido/);
  assert.match(doc, /PR sempre em rascunho/);
  assert.match(doc, /npm run simular/);
});
