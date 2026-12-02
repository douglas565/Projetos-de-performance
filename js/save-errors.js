export const MAX_SAVE_ATTEMPTS = 6;
export const RETRY_DELAYS_MS = [2000, 5000, 15000, 30000, 60000, 60000];

const PERMANENT_ERRORS = {
  "permission-denied": "Sem permissão para salvar. Se você acabou de se cadastrar, saia e entre novamente; se persistir, sua conta pode estar bloqueada — fale com o administrador.",
  unauthenticated: "Sessão expirada. Entre novamente.",
  "invalid-argument": "Os dados do Kaizen têm formato inválido.",
  "failed-precondition": "Documento em formato antigo ou índice ausente no banco.",
  "not-found": "Documento não encontrado no banco."
};

const TRANSIENT_MESSAGE = "Sem conexão com o banco. Nada foi salvo ainda.";

export function classifySaveError(err) {
  const code = typeof err?.code === "string" && err.code ? err.code : "unknown";
  const permanentMessage = PERMANENT_ERRORS[code];

  if (permanentMessage) {
    return { permanent: true, code, message: permanentMessage };
  }

  return {
    permanent: false,
    code,
    message: typeof err?.message === "string" && err.message ? err.message : TRANSIENT_MESSAGE
  };
}

export function retryDelayMs(attempt) {
  const index = Math.min(Math.max(Number(attempt) - 1 || 0, 0), RETRY_DELAYS_MS.length - 1);
  const jitter = typeof Math.random === "function" ? Math.floor(Math.random() * 501) : 0;
  return RETRY_DELAYS_MS[index] + jitter;
}

/**
 * Decide se vale repetir a gravação como CREATE direto (sem transação).
 *
 * Por que isso existe: as regras do Firestore avaliam `allow get` contra o
 * documento — e num documento que ainda NÃO existe `resource` é nulo, então
 * qualquer regra que leia `resource.data` (ownerUid, etc.) falha. Resultado:
 * `runTransaction()` faz um get antes de gravar, esse get é negado para quem
 * não é admin, e o primeiro save de um Kaizen novo morre com permission-denied.
 * O create em si é permitido — só a leitura prévia não é.
 *
 * Só tentamos o fallback para o primeiro save (rev 1) e apenas quando o erro
 * é permission-denied; qualquer outro caso segue o fluxo normal de erro.
 */
export function podeCriarSemTransacao(err, kaizenData) {
  if (!err || err.code !== "permission-denied") return false;
  const rev = Number(kaizenData?.rev);
  return !Number.isFinite(rev) || rev <= 1;
}
