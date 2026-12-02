// ============================================================
// tests/percentual.test.js — Testes da fórmula automática de percentual
// Executável sem dependências externas: node --test tests/percentual.test.js
// ============================================================

import test from "node:test";
import assert from "node:assert/strict";
import {
  PESOS,
  PONTOS_TOTAL,
  preenchido,
  normalizarStatus,
  calcularPercentual,
  calcularPercentualDetalhado,
  aplicarPercentualAutomatico,
  avaliarBusinessCase,
  calcularPontosPlanoAcao,
  calcularPontosW2H
} from "../js/percentual.js";

function kaizenCompleto() {
  return {
    incomodo: "Perda de matéria-prima acima de 5% na linha 3",
    causas: "Umidade irregular da biomassa e esteira desalinhada",
    meta: "Reduzir perdas em 5% até julho/2026",
    padronizacao: "POP-UTI-042 revisado e treinado",
    monitoramento: "Painel diário de consumo por turno",
    beneficio: 60000,
    custo: 15000,
    tipoBeneficio: "hard_saving",
    bcObs: "Economia de combustível comprovada em 3 meses",
    acoes: [
      { acao: "Mapear umidade por lote", responsavel: "Marcos", status: "concluida" },
      { acao: "Automatizar a esteira", responsavel: "Rita", status: "concluida" }
    ],
    w2h: {
      what: "Ajustar alimentação de biomassa",
      where: "Caldeira 1",
      when: "Mai-Jul 2026",
      who: "Carlos Silva",
      why: "Economia de combustível",
      how: "Automação da esteira",
      howMuch: "R$ 15.000"
    }
  };
}

// ------------------------------------------------------------
// preenchido()
// ------------------------------------------------------------
test("preenchido() trata texto, número 0, array e nulos", () => {
  assert.equal(preenchido("texto"), true);
  assert.equal(preenchido("   "), false);
  assert.equal(preenchido(""), false);
  assert.equal(preenchido(0), true, "o número 0 conta como preenchido");
  assert.equal(preenchido(12.5), true);
  assert.equal(preenchido(Number.NaN), false);
  assert.equal(preenchido(Number.POSITIVE_INFINITY), false);
  assert.equal(preenchido([]), false);
  assert.equal(preenchido(["a"]), true);
  assert.equal(preenchido(null), false);
  assert.equal(preenchido(undefined), false);
});

// ------------------------------------------------------------
// Tabela de pesos (v3.0.0)
// ------------------------------------------------------------
test("PESOS somam exatamente 100", () => {
  const soma = Object.values(PESOS).reduce((a, b) => a + b, 0);
  assert.equal(soma, 100);
  assert.equal(PONTOS_TOTAL, 100);
});

test("plano de ação é o maior bloco isolado da fórmula", () => {
  const outros = Object.entries(PESOS).filter(([k]) => k !== "planoAcao");
  for (const [nome, peso] of outros) {
    assert.ok(PESOS.planoAcao > peso, `planoAcao (${PESOS.planoAcao}) deve superar ${nome} (${peso})`);
  }
  // E maior que qualquer soma de dois blocos descritivos menores
  assert.ok(PESOS.planoAcao > PESOS.incomodo + PESOS.causas);
});

// ------------------------------------------------------------
// Casos-base da especificação
// ------------------------------------------------------------
test("kaizen vazio (ou ausente) resulta em 0%", () => {
  assert.equal(calcularPercentual({}), 0);
  assert.equal(calcularPercentual(null), 0);
  assert.equal(calcularPercentual(undefined), 0);
});

test("só incômodo + causas + meta + padronização => 28 pontos => 28%", () => {
  const k = {
    incomodo: "Perda",
    causas: "Causa raiz",
    meta: "Meta SMART",
    padronizacao: "POP"
  };
  const d = calcularPercentualDetalhado(k);
  assert.equal(d.pontos, 28);
  assert.equal(d.total, 100);
  assert.equal(d.percentual, 28);
  assert.equal(calcularPercentual(k), 28);
});

test("monitoramento vazio (0) vs preenchido (5 pontos)", () => {
  const base = { incomodo: "a", causas: "b", meta: "c", padronizacao: "d" };
  assert.equal(calcularPercentualDetalhado(base).pontos, 28);
  assert.equal(calcularPercentual(base), 28);

  const comMonitoramento = { ...base, monitoramento: "Painel diário" };
  const d = calcularPercentualDetalhado(comMonitoramento);
  assert.equal(d.etapas.monitoramento, 5);
  assert.equal(d.pontos, 33);
  assert.equal(d.percentual, 33);

  // Texto só com espaços não conta
  assert.equal(calcularPercentualDetalhado({ ...base, monitoramento: "   " }).pontos, 28);
});

test("business case: 3 de 4 campos => 0; 4 de 4 => 5", () => {
  const bc = (over) => ({
    beneficio: 10000,
    custo: 2000,
    tipoBeneficio: "hard_saving",
    bcObs: "Observação do business case",
    ...over
  });

  assert.equal(avaliarBusinessCase(bc({})).completo, true);
  assert.equal(avaliarBusinessCase(bc({})).pontos, 5);

  // Sem custo (campo ausente)
  assert.equal(avaliarBusinessCase(bc({ custo: undefined })).completo, false);
  assert.equal(avaliarBusinessCase(bc({ custo: undefined })).pontos, 0);
  // Sem tipo de benefício
  assert.equal(avaliarBusinessCase(bc({ tipoBeneficio: "" })).completo, false);
  assert.equal(avaliarBusinessCase(bc({ tipoBeneficio: "" })).pontos, 0);
  // Sem observação
  assert.equal(avaliarBusinessCase(bc({ bcObs: "  " })).completo, false);
  assert.equal(avaliarBusinessCase(bc({ bcObs: "  " })).pontos, 0);
  // Sem benefício
  assert.equal(avaliarBusinessCase(bc({ beneficio: undefined })).completo, false);

  // Custo 0 conta como preenchido
  assert.equal(avaliarBusinessCase(bc({ custo: 0 })).completo, true);
  assert.equal(avaliarBusinessCase(bc({ custo: 0 })).pontos, 5);
});

test("business case: benefício 0 não completa o BC", () => {
  const k = {
    beneficio: 0,
    custo: 0,
    tipoBeneficio: "hard_saving",
    bcObs: "Sem ganho financeiro ainda"
  };
  const bc = avaliarBusinessCase(k);
  assert.equal(bc.completo, false);
  assert.equal(bc.pontos, 0);
  assert.equal(calcularPercentualDetalhado(k).etapas.businessCase, 0);
});

test("business case v2.5: previsto 0 reprova mesmo com legado > 0; previsto > 0 aprova", () => {
  const base = {
    custo: 1000,
    tipoBeneficio: "hard_saving",
    bcObs: "Premissas do business case"
  };

  const zerado = avaliarBusinessCase({ ...base, beneficio: 45000, beneficioPrevisto: 0 });
  assert.equal(zerado.completo, false);
  assert.equal(zerado.pontos, 0);

  const comPrevisto = avaliarBusinessCase({ ...base, beneficioPrevisto: 45000 });
  assert.equal(comPrevisto.completo, true);
  assert.equal(comPrevisto.pontos, 5);

  const legado = avaliarBusinessCase({ ...base, beneficio: 45000 });
  assert.equal(legado.completo, true);
  assert.equal(legado.pontos, 5);
});

test("business case v2.5: beneficioRealizado não entra na regra", () => {
  const base = {
    beneficioPrevisto: 10000,
    custo: 2000,
    tipoBeneficio: "cost_avoidance",
    bcObs: "Observação"
  };

  assert.equal(avaliarBusinessCase(base).pontos, 5);
  assert.equal(avaliarBusinessCase({ ...base, beneficioRealizado: 0 }).pontos, 5);

  const realizadoTbd = avaliarBusinessCase({ ...base, beneficioRealizado: "TBD" });
  assert.equal(realizadoTbd.completo, true, "'TBD' no realizado não invalida o BC");
  assert.equal(realizadoTbd.pontos, 5);
});

// ------------------------------------------------------------
// Plano de ação — maior peso, só concluída pontua
// ------------------------------------------------------------
test("plano de ação: sem ações => 0 (sem NaN)", () => {
  assert.deepEqual(calcularPontosPlanoAcao([]), { pontos: 0, total: 0, concluidas: 0 });
  assert.equal(calcularPontosPlanoAcao(undefined).pontos, 0);
  assert.equal(calcularPercentual({ acoes: [] }), 0);
});

test("plano de ação: descrição preenchida NÃO pontua sem status concluida", () => {
  const semConcluir = calcularPontosPlanoAcao([
    { acao: "Mapear umidade", status: "pendente" },
    { acao: "Automatizar esteira", status: "andamento" },
    { acao: "Treinar equipe", status: "" },
    { acao: "Revisar POP", status: "nao_iniciada" }
  ]);
  assert.equal(semConcluir.pontos, 0);
  assert.equal(semConcluir.concluidas, 0);
  assert.equal(semConcluir.total, 4);
});

test("plano de ação: proporcional às concluídas, teto 50", () => {
  const umaDeDuas = calcularPontosPlanoAcao([
    { acao: "Mapear umidade", status: "concluida" },
    { acao: "Automatizar esteira", status: "pendente" }
  ]);
  assert.equal(umaDeDuas.pontos, 25);
  assert.equal(umaDeDuas.concluidas, 1);

  const duasDeQuatro = calcularPontosPlanoAcao([
    { acao: "a", status: "concluida" },
    { acao: "b", status: "concluida" },
    { acao: "c", status: "pendente" },
    { acao: "d", status: "pendente" }
  ]);
  assert.equal(duasDeQuatro.pontos, 25);

  const todas = calcularPontosPlanoAcao([
    { acao: "a", status: "concluida" },
    { acao: "b", status: "concluida" },
    { acao: "c", status: "concluida" }
  ]);
  assert.equal(todas.pontos, 50, "teto de 50 pontos");
});

test("plano de ação: status tolera caixa, acento e espaços", () => {
  assert.equal(normalizarStatus("  CONCLUÍDA "), "concluida");
  assert.equal(calcularPontosPlanoAcao([{ acao: "a", status: "CONCLUÍDA" }]).pontos, 50);
  assert.equal(calcularPontosPlanoAcao([{ acao: "a", status: " Concluída " }]).pontos, 50);
  // Grafias fora do enum continuam valendo zero
  assert.equal(calcularPontosPlanoAcao([{ acao: "a", status: "concluido" }]).pontos, 0);
  assert.equal(calcularPontosPlanoAcao([{ acao: "a", status: "finalizada" }]).pontos, 0);
});

test("plano de ação: ação nula divide o total e não pontua", () => {
  assert.equal(calcularPontosPlanoAcao([null, { acao: "ok", status: "concluida" }]).pontos, 25);
});

test("concluir uma ação nunca reduz o percentual (monotonicidade)", () => {
  const base = {
    incomodo: "a", causas: "b", meta: "c", padronizacao: "d", monitoramento: "e",
    w2h: { what: "a", where: "b", when: "c", who: "d", why: "e", how: "f", howMuch: "g" }
  };
  const acoes = [
    { acao: "a1", status: "pendente" },
    { acao: "a2", status: "pendente" },
    { acao: "a3", status: "pendente" }
  ];
  const antes = calcularPercentual({ ...base, acoes });
  const depois = calcularPercentual({
    ...base,
    acoes: [{ ...acoes[0], status: "concluida" }, acoes[1], acoes[2]]
  });
  assert.ok(depois > antes, `concluir ação deve subir (${antes} -> ${depois})`);
});

// ------------------------------------------------------------
// 5W2H
// ------------------------------------------------------------
test("5W2H: 12 pontos proporcionais aos campos (7 campos)", () => {
  const w = calcularPontosW2H({ what: "O quê", how: "Como", who: "Quem" });
  assert.equal(w.preenchidos, 3);
  assert.ok(Math.abs(w.pontos - 36 / 7) < 1e-9, "3/7 de 12");
  assert.deepEqual(w.campos, ["what", "who", "how"]);

  assert.equal(calcularPontosW2H({}).pontos, 0);
  assert.equal(calcularPontosW2H(undefined).pontos, 0);
  assert.equal(calcularPontosW2H({ what: "   " }).pontos, 0);

  const completo = calcularPontosW2H({
    what: "a", where: "b", when: "c", who: "d", why: "e", how: "f", howMuch: "g"
  });
  assert.equal(completo.pontos, 12, "teto de 12 pontos");
});

test("6 de 7 campos do 5W2H valem 10,2857 pontos", () => {
  const w = calcularPontosW2H({
    what: "a", where: "b", when: "c", who: "d", why: "e", how: "f"
  });
  assert.equal(w.preenchidos, 6);
  assert.ok(Math.abs(w.pontos - 72 / 7) < 1e-9);
});

// ------------------------------------------------------------
// Totais e integração
// ------------------------------------------------------------
test("tudo preenchido => 100 pontos => 100%", () => {
  const k = kaizenCompleto();
  const d = calcularPercentualDetalhado(k);
  assert.equal(d.pontos, PONTOS_TOTAL);
  assert.equal(d.pontos, 100);
  assert.equal(d.total, 100);
  assert.equal(d.percentual, 100);
  assert.equal(calcularPercentual(k), 100);

  const somaEtapas = Object.values(d.etapas).reduce((a, b) => a + b, 0);
  assert.equal(somaEtapas, 100);
});

test("golden: KZ-20261125-UIJ (incômodo, causas, meta, monitoramento e 5W2H 6/7, nenhuma ação) => 35%", () => {
  // Estado real do kaizen em 02/12/2026: 9,5/17 na fórmula antiga (56%).
  // Na v3.0.0: 7 + 7 + 6 + 5 + 12*(6/7) = 35,2857 -> 35%.
  const kz = {
    codigo: "KZ-20261125-UIJ",
    projeto: "Mapeamento de critérios de garantias contratuais",
    areaNegocio: "Suprimentos",
    incomodo: "Não existe processo mapeado para acionamento de garantias contratuais.",
    causas: "Aplicação operacional insuficiente dos critérios contratuais e falta de treinamento.",
    meta: "Mapear e padronizar o processo de garantia nas três plantas até abril/2027.",
    padronizacao: "",
    monitoramento: "Acompanhamento mensal do plano de ação.",
    acoes: [],
    w2h: {
      what: "Falta de alinhamento e padronização do processo de garantia",
      where: "Três plantas",
      when: "Até abril/2027",
      who: "Suprimentos e operação treinada",
      why: "Evitar perdas por garantia não acionada",
      how: "Execução conforme plano de ação",
      howMuch: ""
    }
  };

  const d = calcularPercentualDetalhado(kz);
  assert.equal(d.etapas.incomodo, 7);
  assert.equal(d.etapas.causas, 7);
  assert.equal(d.etapas.meta, 6);
  assert.equal(d.etapas.monitoramento, 5);
  assert.equal(d.etapas.padronizacao, 0);
  assert.equal(d.etapas.planoAcao, 0);
  assert.equal(d.etapas.businessCase, 0);
  assert.ok(Math.abs(d.etapas.w2h - 72 / 7) < 1e-9);
  assert.ok(Math.abs(d.pontos - 35.2857142857) < 1e-6);
  assert.equal(d.percentual, 35);
  assert.equal(calcularPercentual(kz), 35);
});

test("sem nenhuma ação concluída o kaizen não passa de 50%", () => {
  const k = kaizenCompleto();
  k.acoes = [
    { acao: "a", status: "pendente" },
    { acao: "b", status: "andamento" }
  ];
  const d = calcularPercentualDetalhado(k);
  assert.equal(d.etapas.planoAcao, 0);
  assert.ok(d.percentual <= 50, `esperado <= 50, veio ${d.percentual}`);
  assert.equal(d.percentual, 50);
});

test("percentual é sempre inteiro entre 0 e 100 (clamp)", () => {
  const valores = [
    {},
    { incomodo: "x" },
    { monitoramento: "x" },
    { w2h: { what: "a", where: "b", when: "c" } },
    kaizenCompleto()
  ];
  for (const k of valores) {
    const p = calcularPercentual(k);
    assert.equal(Number.isInteger(p), true, `percentual inteiro para ${JSON.stringify(k)}`);
    assert.ok(p >= 0 && p <= 100);
  }
});

test("calcularPercentualDetalhado() expõe etapas e total=100 (debug)", () => {
  const d = calcularPercentualDetalhado(kaizenCompleto());
  assert.deepEqual(Object.keys(d).sort(), ["etapas", "percentual", "pontos", "total"]);
  assert.deepEqual(Object.keys(d.etapas).sort(), [
    "businessCase", "causas", "incomodo", "meta", "monitoramento", "padronizacao", "planoAcao", "w2h"
  ]);
  assert.equal(d.etapas.incomodo, 7);
  assert.equal(d.etapas.monitoramento, 5);
  assert.equal(d.etapas.businessCase, 5);
  assert.equal(d.etapas.planoAcao, 50);
  assert.equal(d.etapas.w2h, 12);
});

test("aplicarPercentualAutomatico() sobrescreve valor manual e marca origem auto", () => {
  const k = {
    incomodo: "a",
    causas: "b",
    meta: "c",
    padronizacao: "d",
    percentual: 99,
    percentualOrigem: "manual"
  };
  const pct = aplicarPercentualAutomatico(k);
  assert.equal(pct, 28);
  assert.equal(k.percentual, 28, "valor manual é descartado");
  assert.equal(k.percentualOrigem, "auto");
  assert.equal(k.percentualVersao, "3.0.0");
  assert.equal(aplicarPercentualAutomatico(null), 0);
});
