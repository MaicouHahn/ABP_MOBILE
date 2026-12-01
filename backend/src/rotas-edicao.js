// Editar e excluir: registros do plantão, acolhidos, estoque e recibos. Tudo vai para a auditoria.
import { auditar } from "./auditoria.js";
import { dataValida, inteiroValido, responder, textoValido } from "./http.js";
import { eCoordenacao, podeDespensa } from "./perfis.js";
import {
  COLUNAS_DOACAO, COLUNAS_ESTOQUE, SELECT_ACOLHIDO, VALIDADORES_ACOLHIDO, acolhidoJson, anosCompletos, corpoOu400,
  doacaoJson, estoqueJson, iniciaisDe, idadeEmTexto, semPermissao,
} from "./rotas.js";

/** Prazo para a autora editar ou excluir o próprio registro (um plantão). */
export const PRAZO_EDICAO_MS = 12 * 60 * 60 * 1000;
const CATEGORIAS = ["Alimentos", "Higiene", "Limpeza", "Outros"];

const motivoValido = (m) => typeof m === "string" && m.trim().length >= 3 && m.length <= 300;

// ---------------- Registros do plantão ----------------

async function buscarRegistro(banco, id) {
  const { rows } = await banco.query("SELECT * FROM registros WHERE id = $1 AND excluido_em IS NULL", [id]);
  return rows[0];
}

/** A autora pode mexer no próprio registro por 12 h; a coordenação, em qualquer um. */
function podeMexer(r, logado) {
  if (eCoordenacao(logado)) return true;
  const minha = r.autora_id ? r.autora_id === logado.sub : r.autora === logado.nome;
  return minha && Date.now() - new Date(r.quando).getTime() <= PRAZO_EDICAO_MS;
}

const SEM_PERMISSAO_REGISTRO = "Você só pode alterar os seus registros, até 12 horas depois de fazê-los. Fale com a coordenação.";

/** PATCH /registros/:id  { observacao?, quantidade? } */
async function editarRegistro({ req, res, banco, logado, id, paraJson }) {
  const r = await buscarRegistro(banco, id);
  if (!r) return responder(res, 404, { erro: "Registro não encontrado." });
  if (!podeMexer(r, logado)) return semPermissao(res, SEM_PERMISSAO_REGISTRO);
  const d = await corpoOu400(req, res);
  if (!d) return;
  if (d.observacao === undefined && d.quantidade === undefined) return responder(res, 400, { erro: "Nada para alterar." });
  for (const campo of ["observacao", "quantidade"]) {
    if (d[campo] != null && (typeof d[campo] !== "string" || d[campo].length > 2000)) {
      return responder(res, 400, { erro: `${campo}: informe um texto de até 2000 caracteres.` });
    }
  }
  const observacao = d.observacao !== undefined ? d.observacao?.trim() || null : r.observacao;
  const quantidade = d.quantidade !== undefined ? d.quantidade?.trim() || null : r.quantidade;
  if (!r.acolhido_id && !observacao) return responder(res, 400, { erro: "Descreva a ronda ou ocorrência." });

  const { rows } = await banco.query(
    `UPDATE registros SET observacao = $2, quantidade = $3, editado_em = now(), editado_por = $4
     WHERE id = $1 RETURNING *`,
    [id, observacao, quantidade, logado.nome],
  );
  await auditar(banco, {
    quem: logado, categoria: "alteracao", acao: "editou", entidade: "registro", entidadeId: id,
    descricao: `Editou o registro de ${r.tipo} feito por ${r.autora} às ${new Date(r.quando).toISOString().slice(11, 16)} UTC`
      + (r.observacao !== observacao ? ` · antes: “${(r.observacao ?? "").slice(0, 120)}”` : ""),
  });
  return responder(res, 200, paraJson(rows[0]));
}

/** DELETE /registros/:id  { motivo } — não apaga do banco: marca como excluído. */
async function excluirRegistro({ req, res, banco, logado, id }) {
  const r = await buscarRegistro(banco, id);
  if (!r) return responder(res, 404, { erro: "Registro não encontrado." });
  if (!podeMexer(r, logado)) return semPermissao(res, SEM_PERMISSAO_REGISTRO);
  const d = await corpoOu400(req, res);
  if (!d) return;
  if (!motivoValido(d.motivo)) return responder(res, 400, { erro: "Informe o motivo da exclusão (pelo menos 3 letras)." });
  await banco.query(
    "UPDATE registros SET excluido_em = now(), excluido_por = $2, motivo_exclusao = $3 WHERE id = $1",
    [id, logado.nome, d.motivo.trim()],
  );
  await auditar(banco, {
    quem: logado, categoria: "exclusao", acao: "excluiu", entidade: "registro", entidadeId: id,
    descricao: `Excluiu o registro de ${r.tipo} feito por ${r.autora} · motivo: ${d.motivo.trim()}`,
  });
  return responder(res, 200, { ok: true });
}

// ---------------- Acolhidos (coordenação) ----------------

/** Coluna no banco de cada campo que pode ser editado. */
const COLUNAS_ACOLHIDO = {
  nome: "nome", apelido: "apelido", nascimento: "nascimento", sexo: "sexo", cpf: "cpf", certidao: "certidao",
  acolhidoEm: "acolhido_em", encaminhadoPor: "encaminhado_por", municipio: "municipio", processo: "processo",
  estagio: "estagio", cartaoSus: "cartao_sus", ubs: "ubs", cuidados: "comportamento", escola: "escola",
  visivelEquipe: "visivel_equipe", permitePdf: "permite_pdf",
};
const ROTULOS_ACOLHIDO = {
  nome: "nome", apelido: "apelido", nascimento: "nascimento", sexo: "sexo", cpf: "CPF", certidao: "certidão",
  acolhidoEm: "data de acolhimento", encaminhadoPor: "encaminhamento", municipio: "município", processo: "processo",
  estagio: "estágio da medida", cartaoSus: "Cartão SUS", ubs: "UBS", cuidados: "cuidados e observações", escola: "escola",
  visivelEquipe: "visibilidade do prontuário", permitePdf: "download do PDF", alergias: "alergias",
  medicacoes: "medicações", documentos: "documentos",
};

/** PATCH /acolhidos/:id — só os campos enviados mudam. */
async function editarAcolhido({ req, res, banco, logado, id }) {
  const { rows: [atual] } = await banco.query(`${SELECT_ACOLHIDO} WHERE id = $1 AND desligado_em IS NULL`, [id]);
  if (!atual) return responder(res, 404, { erro: "Acolhido não encontrado." });
  const d = await corpoOu400(req, res);
  if (!d) return;
  const campos = Object.keys(d).filter((c) => c in ROTULOS_ACOLHIDO);
  if (campos.length === 0) return responder(res, 400, { erro: "Nada para alterar." });
  for (const c of campos) {
    const erro = VALIDADORES_ACOLHIDO[c](d[c]);
    if (erro) return responder(res, 400, { erro });
  }

  const sets = [];
  const valores = [];
  const definir = (coluna, valor, cast = "") => {
    valores.push(valor);
    sets.push(`${coluna} = $${valores.length}${cast}`);
  };
  const texto = (v) => (typeof v === "string" ? v.trim() || null : v);
  for (const c of campos) {
    if (c in COLUNAS_ACOLHIDO) definir(COLUNAS_ACOLHIDO[c], c === "cuidados" ? (d[c]?.trim() ?? "") : texto(d[c]));
  }
  if (d.alergias) {
    const alergias = d.alergias.map((x) => x.trim());
    definir("alergias", JSON.stringify(alergias), "::jsonb");
    definir("alergia", alergias.join(", ") || null);
  }
  if (d.medicacoes) {
    const meds = d.medicacoes.map((m) => ({ nome: m.nome.trim(), posologia: m.posologia.trim(), proximoHorario: m.proximoHorario ?? "" }));
    definir("medicacoes", JSON.stringify(meds), "::jsonb");
    // Etiqueta "Medicação" acompanha a lista de medicações.
    const outras = (atual.etiquetas ?? []).filter((e) => e.texto !== "Medicação");
    definir("etiquetas", JSON.stringify(meds.length ? [{ texto: "Medicação", tom: "coral" }, ...outras] : outras), "::jsonb");
  }
  if (d.documentos) definir("documentos", JSON.stringify(d.documentos), "::jsonb");
  if (d.nome !== undefined || d.apelido !== undefined) {
    const apelido = d.apelido !== undefined ? texto(d.apelido) : atual.apelido;
    definir("iniciais", iniciaisDe(apelido || (d.nome ?? atual.nome)));
  }
  if (d.nascimento) {
    definir("idade", idadeEmTexto(d.nascimento));
    const anos = anosCompletos(d.nascimento);
    definir("faixa", anos < 2 ? "bebe" : anos < 12 ? "crianca" : "adolescente");
  }

  valores.push(id);
  await banco.query(`UPDATE acolhidos SET ${sets.join(", ")} WHERE id = $${valores.length}`, valores);
  const { rows: [novo] } = await banco.query(`${SELECT_ACOLHIDO} WHERE id = $1`, [id]);
  await auditar(banco, {
    quem: logado, categoria: "alteracao", acao: "editou", entidade: "acolhido", entidadeId: id,
    descricao: `Editou o prontuário de ${novo.nome}: ${campos.map((c) => ROTULOS_ACOLHIDO[c]).join(", ")}`,
  });
  return responder(res, 200, acolhidoJson(novo));
}

/** POST /acolhidos/:id/desligar  { data, motivo } — sai da lista; o histórico fica guardado. */
async function desligarAcolhido({ req, res, banco, logado, id }) {
  const d = await corpoOu400(req, res);
  if (!d) return;
  if (!dataValida(d.data)) return responder(res, 400, { erro: "Data de desligamento inválida." });
  if (!motivoValido(d.motivo)) return responder(res, 400, { erro: "Informe o motivo do desligamento." });
  const { rows } = await banco.query(
    `UPDATE acolhidos SET desligado_em = $2, motivo_desligamento = $3
     WHERE id = $1 AND desligado_em IS NULL RETURNING nome`,
    [id, d.data, d.motivo.trim()],
  );
  if (rows.length === 0) return responder(res, 404, { erro: "Acolhido não encontrado." });
  await auditar(banco, {
    quem: logado, categoria: "exclusao", acao: "desligou", entidade: "acolhido", entidadeId: id,
    descricao: `Desligou ${rows[0].nome} em ${d.data.split("-").reverse().join("/")} · motivo: ${d.motivo.trim()}`,
  });
  return responder(res, 200, { ok: true });
}

/** POST /acolhidos/:id/visto — o app avisa quando alguém abre o prontuário (vai para a auditoria). */
async function viuProntuario({ res, banco, logado, id }) {
  const { rows } = await banco.query("SELECT nome FROM acolhidos WHERE id = $1", [id]);
  if (rows.length === 0) return responder(res, 404, { erro: "Acolhido não encontrado." });
  // Uma linha por pessoa e prontuário a cada 30 minutos, para a auditoria não encher de repetições.
  const { rows: recente } = await banco.query(
    `SELECT 1 FROM auditoria WHERE usuario_id = $1 AND acao = 'viu' AND entidade_id = $2
       AND quando > now() - interval '30 minutes' LIMIT 1`,
    [logado.sub, id],
  );
  if (recente.length === 0) {
    await auditar(banco, {
      quem: logado, categoria: "acesso", acao: "viu", entidade: "acolhido", entidadeId: id,
      descricao: `Abriu o prontuário de ${rows[0].nome}`,
    });
  }
  return responder(res, 200, { ok: true });
}

// ---------------- Estoque (despensa) ----------------

/** PATCH /estoque/:id  { nome?, quantidade?, unidade?, validade?, minimo?, categoria? } */
async function editarItemEstoque({ req, res, banco, logado, id }) {
  if (!podeDespensa(logado)) return semPermissao(res, "Só quem é responsável pela despensa pode alterar o estoque.");
  const { rows: [atual] } = await banco.query(`SELECT ${COLUNAS_ESTOQUE} FROM estoque WHERE id = $1`, [id]);
  if (!atual) return responder(res, 404, { erro: "Item não encontrado." });
  const d = await corpoOu400(req, res);
  if (!d) return;
  if (d.nome !== undefined && !textoValido(d.nome, 100)) return responder(res, 400, { erro: "Informe o item (até 100 caracteres)." });
  if (d.quantidade !== undefined && !inteiroValido(d.quantidade, 0, 100000)) return responder(res, 400, { erro: "Quantidade: número inteiro de 0 a 100000." });
  if (d.minimo !== undefined && !inteiroValido(d.minimo, 0, 100000)) return responder(res, 400, { erro: "Mínimo: número inteiro de 0 a 100000." });
  if (d.unidade !== undefined && !textoValido(d.unidade, 20)) return responder(res, 400, { erro: "Unidade inválida." });
  if (d.categoria !== undefined && !CATEGORIAS.includes(d.categoria)) return responder(res, 400, { erro: `Categoria deve ser ${CATEGORIAS.join(", ")}.` });
  if (d.validade !== undefined && d.validade !== null && !dataValida(d.validade)) return responder(res, 400, { erro: "Validade inválida." });

  const mudou = [];
  const sets = [];
  const valores = [];
  for (const c of ["nome", "quantidade", "unidade", "validade", "minimo", "categoria"]) {
    if (d[c] === undefined) continue;
    valores.push(typeof d[c] === "string" ? d[c].trim() : d[c]);
    sets.push(`${c} = $${valores.length}`);
    if (String(atual[c]) !== String(d[c])) mudou.push(c === "quantidade" ? `quantidade ${atual.quantidade} → ${d.quantidade}` : c);
  }
  if (sets.length === 0) return responder(res, 400, { erro: "Nada para alterar." });
  valores.push(id);
  let rows;
  try {
    ({ rows } = await banco.query(
      `UPDATE estoque SET ${sets.join(", ")} WHERE id = $${valores.length} RETURNING ${COLUNAS_ESTOQUE}`, valores,
    ));
  } catch (e) {
    if (e.code === "23505") return responder(res, 409, { erro: "Já existe um item com esse nome." });
    throw e;
  }
  await auditar(banco, {
    quem: logado, categoria: "alteracao", acao: "editou", entidade: "estoque", entidadeId: id,
    descricao: `Ajustou ${atual.nome} no estoque: ${mudou.join(", ") || "sem mudanças"}`,
  });
  return responder(res, 200, estoqueJson(rows[0]));
}

/** DELETE /estoque/:id  { motivo? } — tira o item da lista (o registro fica na auditoria). */
async function excluirItemEstoque({ req, res, banco, logado, id }) {
  if (!podeDespensa(logado)) return semPermissao(res, "Só quem é responsável pela despensa pode alterar o estoque.");
  const d = (await corpoOu400(req, res)) ?? null;
  if (d === null) return;
  const { rows } = await banco.query("DELETE FROM estoque WHERE id = $1 RETURNING nome, quantidade, unidade", [id]);
  if (rows.length === 0) return responder(res, 404, { erro: "Item não encontrado." });
  const i = rows[0];
  await auditar(banco, {
    quem: logado, categoria: "exclusao", acao: "excluiu", entidade: "estoque", entidadeId: id,
    descricao: `Removeu ${i.nome} do estoque (${i.quantidade} ${i.unidade})${motivoValido(d.motivo) ? ` · motivo: ${d.motivo.trim()}` : ""}`,
  });
  return responder(res, 200, { ok: true });
}

// ---------------- Recibos (coordenação) ----------------

/** POST /doacoes/:id/cancelar  { motivo } — o recibo continua na lista, marcado como cancelado. */
async function cancelarRecibo({ req, res, banco, logado, id }) {
  const d = await corpoOu400(req, res);
  if (!d) return;
  if (!motivoValido(d.motivo)) return responder(res, 400, { erro: "Informe o motivo do cancelamento." });
  const { rows } = await banco.query(
    `UPDATE doacoes SET cancelado_em = now(), cancelado_por = $2, motivo_cancelamento = $3
     WHERE id = $1 AND cancelado_em IS NULL RETURNING ${COLUNAS_DOACAO}`,
    [id, logado.nome, d.motivo.trim()],
  );
  if (rows.length === 0) return responder(res, 404, { erro: "Recibo não encontrado ou já cancelado." });
  await auditar(banco, {
    quem: logado, categoria: "exclusao", acao: "cancelou", entidade: "recibo", entidadeId: id,
    descricao: `Cancelou o recibo nº ${rows[0].numero} (${rows[0].doador}) · motivo: ${d.motivo.trim()}`,
  });
  return responder(res, 200, doacaoJson(rows[0]));
}

// ---------------- Mapa de rotas com :id ----------------

const UUID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";
const ID_ACOLHIDO = "([a-z0-9]{1,40})";
const soCoordenacao = (fn) => (ctx) => (eCoordenacao(ctx.logado) ? fn(ctx) : semPermissao(ctx.res, "Só a coordenação pode fazer isso."));

/** [método, padrão da rota, função]. O server.js procura aqui as rotas com identificador. */
export const rotasComId = [
  ["PATCH", new RegExp(`^/registros/${UUID}$`, "i"), editarRegistro],
  ["DELETE", new RegExp(`^/registros/${UUID}$`, "i"), excluirRegistro],
  ["PATCH", new RegExp(`^/acolhidos/${ID_ACOLHIDO}$`, "i"), soCoordenacao(editarAcolhido)],
  ["POST", new RegExp(`^/acolhidos/${ID_ACOLHIDO}/desligar$`, "i"), soCoordenacao(desligarAcolhido)],
  ["POST", new RegExp(`^/acolhidos/${ID_ACOLHIDO}/visto$`, "i"), viuProntuario],
  ["PATCH", new RegExp(`^/estoque/${UUID}$`, "i"), editarItemEstoque],
  ["DELETE", new RegExp(`^/estoque/${UUID}$`, "i"), excluirItemEstoque],
  ["POST", new RegExp(`^/doacoes/${UUID}/cancelar$`, "i"), soCoordenacao(cancelarRecibo)],
];
