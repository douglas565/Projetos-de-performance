// Regressão v2.5.2 — fluxo REAL de save do app (js/db.js):
// a transação lê o documento antes de gravar e, num documento que ainda não
// existe, essa leitura é negada pelas regras para quem não é admin. O create
// em si é autorizado — o app precisa cair no fallback de create direto.
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, runTransaction, setDoc } from "firebase/firestore";
import { after, before, test } from "node:test";
import { podeCriarSemTransacao } from "../js/save-errors.js";

let env;
const now = new Date("2026-01-01T00:00:00Z");

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "kaizen-save-flow",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8")
    }
  });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const [uid, role, status] of [
      ["comum", "user", "active"],
      ["novato", "user", "pending"],
      ["admin", "admin", "active"]
    ]) {
      await setDoc(doc(db, "users", uid), { uid, role, status });
    }
  });
});

after(async () => env?.cleanup());

const novoKaizen = (uid, projeto) => ({
  ownerUid: uid,
  schemaVersion: 2,
  rev: 1,
  arquivado: false,
  atualizadoEm: now,
  projeto
});

// Cópia fiel do caminho de gravação do js/db.js: transação e, se a leitura
// prévia for negada num documento novo, create direto sem leitura.
async function salvarComoOApp(uid, id) {
  const db = env.authenticatedContext(uid).firestore();
  const ref = doc(db, "kaizens", id);
  const data = novoKaizen(uid, `Kaizen de ${uid}`);

  try {
    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists()) transaction.set(ref, data);
    });
  } catch (err) {
    if (!podeCriarSemTransacao(err, data)) throw err;
    await setDoc(ref, data);
  }

  const snap = await getDoc(ref);
  return snap.exists();
}

test("transação em documento novo é negada a usuário comum (causa raiz)", async () => {
  const db = env.authenticatedContext("comum").firestore();
  let negado = false;
  try {
    await runTransaction(db, async (transaction) => {
      const ref = doc(db, "kaizens", "tx-direta");
      const snap = await transaction.get(ref);
      if (!snap.exists()) transaction.set(ref, novoKaizen("comum", "tx direta"));
    });
  } catch (err) {
    negado = err.code === "permission-denied";
  }
  if (!negado) throw new Error("esperava permission-denied na leitura de documento inexistente");
});

test("usuário comum (active) cria o primeiro kaizen pelo fluxo do app", async () => {
  const criou = await salvarComoOApp("comum", "fluxo-comum");
  if (!criou) throw new Error("documento não foi criado");
});

test("usuário recém-cadastrado (pending) cria o primeiro kaizen pelo fluxo do app", async () => {
  const criou = await salvarComoOApp("novato", "fluxo-novato");
  if (!criou) throw new Error("documento não foi criado");
});

test("admin continua criando pela transação, sem fallback", async () => {
  const db = env.authenticatedContext("admin").firestore();
  await assertSucceeds(
    runTransaction(db, async (transaction) => {
      const ref = doc(db, "kaizens", "fluxo-admin");
      const snap = await transaction.get(ref);
      if (!snap.exists()) transaction.set(ref, novoKaizen("admin", "kaizen do admin"));
    })
  );
});
