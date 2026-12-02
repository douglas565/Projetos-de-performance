// ============================================================
// js/percentual.js — Percentual de conclusão automático do Kaizen
// Módulo puro (sem DOM, sem Firebase), usável no navegador e no Node.
//
// FÓRMULA v3.0.0 — denominador fixo = 100 pontos (o número É a porcentagem):
//
//   BLOCO                     PESO   REGRA
//   plano de ação ..........  50,0  50 * (ações CONCLUÍDAS) / (total de ações)
//                                   status === "concluida"; 0 ações = 0
//   5W2H ...................  12,0  proporcional aos campos preenchidos (7 campos)
//   padronização ...........   8,0  texto preenchido (binário)
//   incômodo ...............   7,0  texto preenchido (binário)
//   causas .................   7,0  texto preenchido (binário)
//   meta ...................   6,0  texto preenchido (binário)
//   monitoramento ..........   5,0  texto preenchido (binário)
//   business case ..........   5,0  SOMENTE com os 4 campos completos:
//                                   beneficioPrevisto > 0 (fallback para beneficio
//                                   legado), custo numérico finito >= 0,
//                                   tipoBeneficio e bcObs preenchidos
//   ---------------------------------------------------------------
//   TOTAL ................... 100,0
//
//   pontos = soma exata das etapas (NENHUM arredondamento intermediário)
//   percentual = clamp(round(pontos), 0, 100)  -> inteiro 0..100
//
// O plano de ação é o maior bloco isolado e só cresce com ação CONCLUÍDA:
// sem nenhuma ação concluída o kaizen não passa de 50%.
//
// preenchido(v): string -> trim não vazio; número -> finito (o 0 CONTA como
// preenchido); array -> length > 0; null/undefined -> false.
// ============================================================

export const PERCENTUAL_VERSAO = "3.0.0";

export const PESOS = Object.freeze({
  planoAcao: 50,
  w2h: 12,
  padronizacao: 8,
  incomodo: 7,
  causas: 7,
  meta: 6,
  monitoramento: 5,
  businessCase: 5
});

export const PONTOS_TOTAL = Object.values(PESOS).reduce((acc, v) => acc + v, 0); // 100

export const CAMPOS_W2H = ["what", "where", "when", "who", "why", "how", "howMuch"];

/**
 * Regra única de "campo preenchido" usada por toda a fórmula.
 */
export function preenchido(valor) {
  if (valor === null || valor === undefined) return false;
  if (typeof valor === "string") return valor.trim().length > 0;
  if (typeof valor === "number") return Number.isFinite(valor);
  if (Array.isArray(valor)) return valor.length > 0;
  return false;
}

function textoPreenchido(valor) {
  return typeof valor === "string" && valor.trim().length > 0;
}

/**
 * Normaliza status de ação: minúsculas, sem acento e sem espaços nas pontas.
 * "CONCLUÍDA" e " Concluída " passam a contar; grafias fora do enum não.
 */
export function normalizarStatus(valor) {
  if (typeof valor !== "string") return "";
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

const STATUS_CONCLUIDA = "concluida";

/**
 * Converte um campo monetário em número, distinguindo "vazio" de "zero".
 * Retorna null quando o campo está ausente/vazio/não numérico.
 */
function numeroPreenchido(valor) {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor === "string" && valor.trim() !== "") {
    const n = Number(valor.trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Business Case (step 8): 5 pontos apenas com os 4 campos completos.
 * v2.5.0 — a regra usa o benefício PREVISTO (fallback para o `beneficio`
 * legado quando o campo novo está ausente). O benefício REALIZADO não entra
 * na regra: é informativo e pode ficar vazio.
 */
export function avaliarBusinessCase(kaizen) {
  const k = kaizen || {};
  const temPrevisto = k.beneficioPrevisto !== undefined && k.beneficioPrevisto !== null;
  const beneficio = temPrevisto ? numeroPreenchido(k.beneficioPrevisto) : numeroPreenchido(k.beneficio);
  const custo = numeroPreenchido(k.custo);
  const completo =
    beneficio !== null &&
    beneficio > 0 &&
    custo !== null &&
    custo >= 0 &&
    textoPreenchido(k.tipoBeneficio) &&
    textoPreenchido(k.bcObs);

  return {
    completo,
    pontos: completo ? PESOS.businessCase : 0,
    beneficio,
    custo
  };
}

/**
 * Plano de ação: maior bloco da fórmula (50 pontos), proporcional às ações
 * CONCLUÍDAS. Uma ação só pontua quando `status === "concluida"` — descrição
 * preenchida ou ação em andamento valem zero.
 */
export function calcularPontosPlanoAcao(acoes) {
  const lista = Array.isArray(acoes) ? acoes : [];
  const total = lista.length;
  if (total === 0) return { pontos: 0, total: 0, concluidas: 0 };

  const concluidas = lista.filter(
    (a) => a && typeof a === "object" && normalizarStatus(a.status) === STATUS_CONCLUIDA
  ).length;
  const pontos = Math.min(PESOS.planoAcao, (PESOS.planoAcao * concluidas) / total);
  return { pontos, total, concluidas };
}

/**
 * Ferramenta 5W2H: 12 pontos proporcionais aos campos preenchidos (7 campos).
 */
export function calcularPontosW2H(w2h) {
  const w = w2h || {};
  const preenchidos = CAMPOS_W2H.filter((campo) => textoPreenchido(w[campo]));
  const pontos = (PESOS.w2h * preenchidos.length) / CAMPOS_W2H.length;
  return {
    pontos: Math.min(PESOS.w2h, pontos),
    preenchidos: preenchidos.length,
    campos: preenchidos
  };
}

/**
 * Detalhamento por etapa (debug e testes). Não usar arredondamento por etapa.
 */
export function calcularPercentualDetalhado(kaizen) {
  const k = kaizen || {};

  const etapas = {
    incomodo: textoPreenchido(k.incomodo) ? PESOS.incomodo : 0,
    causas: textoPreenchido(k.causas) ? PESOS.causas : 0,
    meta: textoPreenchido(k.meta) ? PESOS.meta : 0,
    padronizacao: textoPreenchido(k.padronizacao) ? PESOS.padronizacao : 0,
    monitoramento: textoPreenchido(k.monitoramento) ? PESOS.monitoramento : 0,
    businessCase: avaliarBusinessCase(k).pontos,
    planoAcao: calcularPontosPlanoAcao(k.acoes).pontos,
    w2h: calcularPontosW2H(k.w2h).pontos
  };

  const pontos = Object.values(etapas).reduce((acc, v) => acc + v, 0);
  const percentual = Math.max(0, Math.min(100, Math.round(pontos)));

  return { pontos, total: PONTOS_TOTAL, percentual, etapas };
}

/**
 * Percentual inteiro 0..100 de conclusão do Kaizen.
 */
export function calcularPercentual(kaizen) {
  return calcularPercentualDetalhado(kaizen).percentual;
}

/**
 * Aplica o percentual automático no próprio objeto (mutação controlada).
 * Ponto único usado pelo modelo, pelo pipeline de gravação e pela UI.
 * Retorna o percentual calculado.
 */
export function aplicarPercentualAutomatico(kaizen) {
  if (!kaizen || typeof kaizen !== "object") return 0;
  const percentual = calcularPercentual(kaizen);
  kaizen.percentual = percentual;
  kaizen.percentualOrigem = "auto";
  kaizen.percentualVersao = PERCENTUAL_VERSAO;
  return percentual;
}
