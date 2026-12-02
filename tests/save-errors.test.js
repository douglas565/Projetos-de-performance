import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classifySaveError,
  MAX_SAVE_ATTEMPTS,
  RETRY_DELAYS_MS,
  retryDelayMs,
  podeCriarSemTransacao
} from "../js/save-errors.js";

test("classifySaveError identifica permission-denied como permanente", () => {
  assert.deepEqual(classifySaveError({ code: "permission-denied" }), {
    permanent: true,
    code: "permission-denied",
    message: "Sem permissão para salvar. Se você acabou de se cadastrar, saia e entre novamente; se persistir, sua conta pode estar bloqueada — fale com o administrador."
  });
});

test("classifySaveError identifica unauthenticated como permanente", () => {
  const result = classifySaveError({ code: "unauthenticated" });
  assert.equal(result.permanent, true);
  assert.equal(result.message, "Sessão expirada. Entre novamente.");
});

test("classifySaveError identifica unavailable como transitório", () => {
  const result = classifySaveError({ code: "unavailable", message: "Serviço indisponível" });
  assert.equal(result.permanent, false);
  assert.equal(result.code, "unavailable");
  assert.equal(result.message, "Serviço indisponível");
});

test("erros desconhecidos são transitórios e têm mensagem de fallback", () => {
  const result = classifySaveError({});
  assert.equal(result.permanent, false);
  assert.equal(result.code, "unknown");
  assert.equal(result.message, "Sem conexão com o banco. Nada foi salvo ainda.");
});

test("retryDelayMs segue a sequência configurada e limita tentativas excedentes", () => {
  const originalRandom = Math.random;
  try {
    Math.random = () => 0;
    assert.deepEqual(Array.from({ length: 6 }, (_, i) => retryDelayMs(i + 1)), RETRY_DELAYS_MS);
    assert.equal(retryDelayMs(7), RETRY_DELAYS_MS.at(-1));
  } finally {
    Math.random = originalRandom;
  }
});

test("retryDelayMs adiciona jitter entre 0 e 500 ms", () => {
  const originalRandom = Math.random;
  try {
    Math.random = () => 0.999;
    assert.equal(retryDelayMs(1), RETRY_DELAYS_MS[0] + 500);
  } finally {
    Math.random = originalRandom;
  }
});

test("MAX_SAVE_ATTEMPTS limita salvamentos a seis tentativas", () => {
  assert.equal(MAX_SAVE_ATTEMPTS, 6);
});

// v2.5.2 — fallback de create direto quando a transação não consegue ler doc novo
test("podeCriarSemTransacao aceita permission-denied no primeiro save", () => {
  assert.equal(podeCriarSemTransacao({ code: "permission-denied" }, { rev: 1 }), true);
  assert.equal(podeCriarSemTransacao({ code: "permission-denied" }, {}), true);
});

test("podeCriarSemTransacao ignora outros erros e revisões já gravadas", () => {
  assert.equal(podeCriarSemTransacao({ code: "unavailable" }, { rev: 1 }), false);
  assert.equal(podeCriarSemTransacao({ code: "conflict" }, { rev: 1 }), false);
  assert.equal(podeCriarSemTransacao(null, { rev: 1 }), false);
  assert.equal(podeCriarSemTransacao({ code: "permission-denied" }, { rev: 4 }), false);
});
