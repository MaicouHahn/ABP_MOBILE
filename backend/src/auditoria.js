// Auditoria de acessos: quem entrou, quem viu cada prontuário e quem alterou ou excluiu cada dado.
import { randomUUID } from "node:crypto";
import { responder } from "./http.js";

/**
 * Grava um evento na auditoria. Nunca derruba a ação principal: se a gravação falhar,
 * só registra o erro no log do servidor.
 * @param {import("pg").Pool} banco
 * @param {{ quem?: { sub?: string, id?: string, nome: string } | null, categoria: "acesso"|"alteracao"|"exclusao",
 *   acao: string, entidade?: string, entidadeId?: string, descricao: string }} evento
 */
export async function auditar(banco, { quem, categoria, acao, entidade, entidadeId, descricao }) {
  try {
    await banco.query(
      `INSERT INTO auditoria (id, usuario_id, nome, categoria, acao, entidade, entidade_id, descricao)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [randomUUID(), quem?.sub ?? quem?.id ?? null, quem?.nome ?? null, categoria, acao,
        entidade ?? null, entidadeId ?? null, descricao.slice(0, 500)],
    );
  } catch (erro) {
    console.error("Não foi possível gravar a auditoria:", erro.message);
  }
}

/**
 * GET /auditoria?categoria=acesso|alteracao|exclusao&busca=texto&antes=ISO&entidade=acolhido&entidadeId=a1
 * Devolve os 50 eventos mais recentes (use `antes` com o `quando` do último para ver mais).
 */
export async function listarAuditoria({ req, res, banco }) {
  const q = new URL(req.url, "http://x").searchParams;
  const filtros = [];
  const valores = [];
  // Cada "?" do trecho vira o mesmo parâmetro ($1, $2...), com o valor informado.
  const adicionar = (sql, valor) => {
    valores.push(valor);
    filtros.push(sql.replaceAll("?", `$${valores.length}`));
  };
  const categoria = q.get("categoria");
  if (categoria) {
    if (!["acesso", "alteracao", "exclusao"].includes(categoria)) {
      return responder(res, 400, { erro: "categoria deve ser acesso, alteracao ou exclusao." });
    }
    adicionar("categoria = ?", categoria);
  }
  const busca = q.get("busca")?.trim();
  if (busca) adicionar("(nome ILIKE ? OR descricao ILIKE ?)", `%${busca}%`);
  const antes = q.get("antes");
  if (antes) {
    if (Number.isNaN(Date.parse(antes))) return responder(res, 400, { erro: "antes deve ser uma data ISO." });
    adicionar("quando < ?", antes);
  }
  if (q.get("entidade")) adicionar("entidade = ?", q.get("entidade"));
  if (q.get("entidadeId")) adicionar("entidade_id = ?", q.get("entidadeId"));

  const { rows } = await banco.query(
    `SELECT id, quando, usuario_id, nome, categoria, acao, entidade, entidade_id, descricao FROM auditoria
     ${filtros.length ? `WHERE ${filtros.join(" AND ")}` : ""}
     ORDER BY quando DESC, id DESC LIMIT 50`,
    valores,
  );
  return responder(res, 200, rows.map((l) => ({
    id: l.id,
    quando: new Date(l.quando).toISOString(),
    usuarioId: l.usuario_id,
    nome: l.nome,
    categoria: l.categoria,
    acao: l.acao,
    entidade: l.entidade,
    entidadeId: l.entidade_id,
    descricao: l.descricao,
  })));
}
