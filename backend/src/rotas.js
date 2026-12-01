// Rotas de acolhidos, estoque e doações. Todas exigem login (conferido no server.js).
import { randomUUID } from "node:crypto";
import { dataValida, inteiroValido, lerCorpo, responder, textoValido } from "./http.js";
import { eCoordenacao, podeDespensa } from "./perfis.js";
import { auditar } from "./auditoria.js";

const DESTINOS = ["Casa", "Bazar", "Brechó"];
export const MUNICIPIOS = ["Criciúma", "Siderópolis", "Nova Veneza"];
export const ESTAGIOS = ["Em análise", "Retorno à família", "Família extensa", "Destituição · adoção"];
/** Documentos pedidos no cadastro (etapa 4). */
export const DOCUMENTOS = ["Certidão de nascimento", "Guia de acolhimento", "Cartão SUS", "Carteira de vacinação"];
const TONS = ["verde", "coral", "azul", "roxo", "amarelo"];

export const semPermissao = (res, texto) => responder(res, 403, { erro: texto });

// Datas (DATE) saem como "AAAA-MM-DD" para o app não sofrer com fuso horário.
export const SELECT_ACOLHIDO = `
  SELECT id, nome, iniciais, idade, municipio, faixa, tom, etiquetas,
         to_char(acolhido_em, 'YYYY-MM-DD') AS acolhido_em, alergia, medicacoes,
         comportamento, escola, documentos, apelido, to_char(nascimento, 'YYYY-MM-DD') AS nascimento,
         sexo, encaminhado_por, processo, estagio, irmao_id, cartao_sus, ubs, alergias,
         visivel_equipe, permite_pdf
  FROM acolhidos`;
export const COLUNAS_ESTOQUE = `id, nome, quantidade, unidade, to_char(validade, 'YYYY-MM-DD') AS validade, minimo, categoria`;
export const COLUNAS_DOACAO = `id, numero, doador, to_char(data, 'YYYY-MM-DD') AS data, destino, itens, autora,
  cancelado_em, cancelado_por, motivo_cancelamento`;

export function acolhidoJson(l) {
  return {
    id: l.id,
    nome: l.nome,
    iniciais: l.iniciais,
    idade: l.idade,
    municipio: l.municipio,
    faixa: l.faixa,
    tom: l.tom,
    etiquetas: l.etiquetas ?? [],
    acolhidoEm: l.acolhido_em,
    alergia: l.alergia,
    medicacoes: l.medicacoes ?? [],
    comportamento: l.comportamento,
    escola: l.escola,
    documentos: l.documentos ?? [],
    apelido: l.apelido ?? null,
    nascimento: l.nascimento ?? null,
    sexo: l.sexo ?? null,
    encaminhadoPor: l.encaminhado_por ?? null,
    processo: l.processo ?? null,
    estagio: l.estagio ?? null,
    irmaoId: l.irmao_id ?? null,
    cartaoSus: l.cartao_sus ?? null,
    ubs: l.ubs ?? null,
    alergias: l.alergias ?? [],
    visivelEquipe: l.visivel_equipe ?? true,
    permitePdf: l.permite_pdf ?? true,
  };
}

export const estoqueJson = (l) => ({ ...l, quantidade: Number(l.quantidade), minimo: Number(l.minimo) });
export const doacaoJson = (l) => ({
  id: l.id,
  numero: Number(l.numero),
  doador: l.doador,
  data: l.data,
  destino: l.destino,
  itens: l.itens ?? [],
  autora: l.autora,
  canceladoEm: l.cancelado_em ? new Date(l.cancelado_em).toISOString() : null,
  canceladoPor: l.cancelado_por ?? null,
  motivoCancelamento: l.motivo_cancelamento ?? null,
});

/** Confere se o acolhido existe no banco (usado também pelos registros). */
export async function acolhidoExiste(banco, id) {
  const { rows } = await banco.query("SELECT 1 FROM acolhidos WHERE id = $1 AND desligado_em IS NULL", [id]);
  return rows.length > 0;
}

export async function corpoOu400(req, res) {
  try {
    return await lerCorpo(req);
  } catch {
    responder(res, 400, { erro: "Envie um JSON válido de até 16 KB." });
    return null;
  }
}

// ---------------- Acolhidos ----------------

async function listarAcolhidos({ res, banco }) {
  // Desligados saem da lista (o histórico continua no banco e na auditoria).
  const { rows } = await banco.query(`${SELECT_ACOLHIDO} WHERE desligado_em IS NULL ORDER BY nome`);
  return responder(res, 200, rows.map(acolhidoJson));
}

// ---------------- Estoque ----------------

async function listarEstoque({ res, banco }) {
  const { rows } = await banco.query(`SELECT ${COLUNAS_ESTOQUE} FROM estoque ORDER BY nome`);
  return responder(res, 200, rows.map(estoqueJson));
}

/**
 * Entrada de estoque: soma a quantidade se o item já existir (mesmo nome,
 * sem diferenciar maiúsculas) ou cria um item novo.
 * Corpo: { nome, quantidade, validade: "AAAA-MM-DD" | null }
 */
async function registrarEntrada({ req, res, banco, logado }) {
  if (!podeDespensa(logado)) return semPermissao(res, "Só quem é responsável pela despensa pode dar entrada no estoque.");
  const dados = await corpoOu400(req, res);
  if (!dados) return;
  if (!textoValido(dados.nome, 100)) return responder(res, 400, { erro: "Informe o item (até 100 caracteres)." });
  if (!inteiroValido(dados.quantidade, 1, 100000)) {
    return responder(res, 400, { erro: "Quantidade deve ser um número inteiro de 1 a 100000." });
  }
  if (dados.validade != null && !dataValida(dados.validade)) {
    return responder(res, 400, { erro: "Validade inválida (use AAAA-MM-DD) ou envie null para sem validade." });
  }
  const { rows } = await banco.query(
    `INSERT INTO estoque (id, nome, quantidade, unidade, validade, minimo, categoria)
     VALUES ($1, $2, $3, 'un', $4, 0, 'Outros')
     ON CONFLICT ((lower(nome))) DO UPDATE
       SET quantidade = estoque.quantidade + EXCLUDED.quantidade,
           validade = COALESCE(EXCLUDED.validade, estoque.validade)
     RETURNING ${COLUNAS_ESTOQUE}`,
    [randomUUID(), dados.nome.trim(), dados.quantidade, dados.validade ?? null],
  );
  return responder(res, 201, estoqueJson(rows[0]));
}

// ---------------- Doações ----------------

async function listarDoacoes({ res, banco }) {
  const { rows } = await banco.query(`SELECT ${COLUNAS_DOACAO} FROM doacoes ORDER BY numero DESC`);
  return responder(res, 200, rows.map(doacaoJson));
}

function validarDoacao(d) {
  if (!textoValido(d.doador, 120)) return "Informe quem fez a doação (até 120 caracteres).";
  if (!dataValida(d.data)) return "Data inválida (use AAAA-MM-DD).";
  if (!DESTINOS.includes(d.destino)) return `Destino deve ser ${DESTINOS.join(", ")}.`;
  if (!Array.isArray(d.itens) || d.itens.length === 0 || d.itens.length > 50) {
    return "Adicione de 1 a 50 itens doados.";
  }
  for (const i of d.itens) {
    if (!i || typeof i !== "object") return "Item inválido.";
    if (!textoValido(i.descricao, 120)) return "Cada item precisa de uma descrição (até 120 caracteres).";
    if (!inteiroValido(i.quantidade, 1, 100000)) return "Quantidade de cada item: número inteiro de 1 a 100000.";
    if (i.unidade != null && !textoValido(i.unidade, 20)) return "Unidade inválida.";
  }
  return null;
}

/**
 * Emite um recibo. O número é sequencial (último + 1) e a autora vem do login.
 * Corpo: { doador, data: "AAAA-MM-DD", destino, itens: [{ descricao, quantidade, unidade }] }
 */
async function emitirRecibo({ req, res, banco, logado }) {
  if (!podeDespensa(logado)) return semPermissao(res, "Só quem é responsável pela despensa pode emitir recibos.");
  const dados = await corpoOu400(req, res);
  if (!dados) return;
  const erro = validarDoacao(dados);
  if (erro) return responder(res, 400, { erro });
  const itens = dados.itens.map((i) => ({
    descricao: i.descricao.trim(),
    quantidade: i.quantidade,
    unidade: i.unidade?.trim() || "un",
  }));
  // Se duas pessoas emitirem ao mesmo tempo, o número pode repetir: o banco recusa
  // (UNIQUE) e tentamos de novo com o próximo número.
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const { rows } = await banco.query(
        `INSERT INTO doacoes (id, numero, doador, data, destino, itens, autora)
         SELECT $1, COALESCE(MAX(numero), 0) + 1, $2, $3, $4, $5::jsonb, $6 FROM doacoes
         RETURNING ${COLUNAS_DOACAO}`,
        [randomUUID(), dados.doador.trim(), dados.data, dados.destino, JSON.stringify(itens), logado.nome],
      );
      return responder(res, 201, doacaoJson(rows[0]));
    } catch (e) {
      if (e.code !== "23505" || tentativa === 2) throw e;
    }
  }
}

// ---------------- Cadastro de acolhido (coordenação) ----------------

/** Idade em texto, como o app mostra: "8 meses", "1 ano", "5 anos". */
export function idadeEmTexto(nascimento, hoje = new Date()) {
  const [a, m, d] = nascimento.split("-").map(Number);
  let meses = (hoje.getFullYear() - a) * 12 + (hoje.getMonth() + 1 - m);
  if (hoje.getDate() < d) meses -= 1;
  if (meses < 12) return `${Math.max(meses, 0)} ${meses === 1 ? "mês" : "meses"}`;
  const anos = Math.floor(meses / 12);
  return `${anos} ${anos === 1 ? "ano" : "anos"}`;
}

export function anosCompletos(nascimento, hoje = new Date()) {
  const [a, m, d] = nascimento.split("-").map(Number);
  let anos = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) anos -= 1;
  return anos;
}

export function iniciaisDe(nome) {
  const partes = nome.trim().split(/\s+/);
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : partes[0]?.[1] ?? "";
  return (primeira + ultima).toUpperCase();
}

const textoOpcional = (v, max) => v == null || v === "" || (typeof v === "string" && v.length <= max);

/** Um validador por campo do acolhido: devolve a mensagem de erro ou null. Usado no cadastro e na edição. */
export const VALIDADORES_ACOLHIDO = {
  // Etapa 1 · Identificação
  nome: (v) => (textoValido(v, 120) ? null : "Informe o nome completo."),
  apelido: (v) => (textoOpcional(v, 60) ? null : "“Como prefere ser chamado” é muito longo."),
  nascimento: (v) => {
    if (!dataValida(v)) return "Data de nascimento inválida.";
    if (v > new Date().toISOString().slice(0, 10)) return "A data de nascimento está no futuro.";
    if (anosCompletos(v) >= 18) return "A casa acolhe só crianças e adolescentes (até 17 anos).";
    return null;
  },
  sexo: (v) => (["F", "M"].includes(v) ? null : "Informe o sexo."),
  cpf: (v) => (textoOpcional(v, 20) ? null : "CPF inválido."),
  certidao: (v) => (textoOpcional(v, 60) ? null : "Certidão inválida."),
  // Etapa 2 · Acolhimento e medida
  acolhidoEm: (v) => (dataValida(v) ? null : "Data de acolhimento inválida."),
  encaminhadoPor: (v) => (textoValido(v, 120) ? null : "Informe quem encaminhou."),
  municipio: (v) => (MUNICIPIOS.includes(v) ? null : "Escolha o município da vaga."),
  processo: (v) => (textoValido(v, 60) ? null : "Informe o nº do processo ou guia."),
  estagio: (v) => (ESTAGIOS.includes(v) ? null : "Escolha o estágio da medida."),
  irmaoId: (v) => (v == null || typeof v === "string" ? null : "Irmão inválido."),
  // Etapa 3 · Saúde
  alergias: (v) => (Array.isArray(v) && v.every((x) => textoValido(x, 60)) ? null : "Alergias inválidas."),
  medicacoes: (v) => {
    if (!Array.isArray(v)) return "Medicações inválidas.";
    for (const m of v) {
      if (!m || !textoValido(m.nome, 80) || !textoValido(m.posologia, 120)) return "Cada medicação precisa de nome e posologia.";
      if (m.proximoHorario != null && m.proximoHorario !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(m.proximoHorario)) {
        return "Horário da medicação inválido (HH:MM).";
      }
    }
    return null;
  },
  cartaoSus: (v) => (textoOpcional(v, 30) ? null : "Cartão SUS inválido."),
  ubs: (v) => (textoOpcional(v, 80) ? null : "UBS inválida."),
  cuidados: (v) => (textoOpcional(v, 2000) ? null : "Cuidados e observações: até 2000 caracteres."),
  escola: (v) => (textoOpcional(v, 120) ? null : "Escola: até 120 caracteres."),
  // Etapa 4 · Documentos e acesso
  documentos: (v) => (Array.isArray(v) && v.every((x) => DOCUMENTOS.includes(x)) ? null : "Lista de documentos inválida."),
  visivelEquipe: (v) => (typeof v === "boolean" ? null : "Permissões do prontuário inválidas."),
  permitePdf: (v) => (typeof v === "boolean" ? null : "Permissões do prontuário inválidas."),
};

const OBRIGATORIOS = ["nome", "nascimento", "sexo", "acolhidoEm", "encaminhadoPor", "municipio", "processo", "estagio"];

function validarAcolhido(d) {
  for (const campo of OBRIGATORIOS) {
    const erro = VALIDADORES_ACOLHIDO[campo](d[campo]);
    if (erro) return erro;
  }
  for (const [campo, validar] of Object.entries(VALIDADORES_ACOLHIDO)) {
    if (OBRIGATORIOS.includes(campo) || d[campo] === undefined) continue;
    const erro = validar(d[campo]);
    if (erro) return erro;
  }
  return null;
}

/** POST /acolhidos — cadastro em 4 etapas, enviado de uma vez no “Concluir cadastro”. */
async function cadastrarAcolhido({ req, res, banco, logado }) {
  const d = await corpoOu400(req, res);
  if (!d) return;
  const erro = validarAcolhido(d);
  if (erro) return responder(res, 400, { erro });
  if (d.irmaoId && !(await acolhidoExiste(banco, d.irmaoId))) return responder(res, 400, { erro: "Irmão não encontrado." });

  const anos = anosCompletos(d.nascimento);
  const faixa = anos < 2 ? "bebe" : anos < 12 ? "crianca" : "adolescente";
  const id = `a${randomUUID().replace(/-/g, "").slice(0, 10)}`;
  const tom = TONS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % TONS.length];
  const medicacoes = (d.medicacoes ?? []).map((m) => ({
    nome: m.nome.trim(), posologia: m.posologia.trim(), proximoHorario: m.proximoHorario ?? "",
  }));
  const alergias = (d.alergias ?? []).map((x) => x.trim());
  const etiquetas = [];
  if (medicacoes.length) etiquetas.push({ texto: "Medicação", tom: "coral" });
  if (faixa === "bebe") etiquetas.push({ texto: "Bebê", tom: "azul" });
  if (d.irmaoId) etiquetas.push({ texto: "Irmãos", tom: "verde" });

  const { rows } = await banco.query(
    `INSERT INTO acolhidos (id, nome, apelido, iniciais, idade, nascimento, sexo, cpf, certidao, municipio, faixa, tom,
       etiquetas, acolhido_em, encaminhado_por, processo, estagio, irmao_id, alergia, alergias, medicacoes,
       cartao_sus, ubs, comportamento, documentos, visivel_equipe, permite_pdf, escola)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15, $16, $17, $18, $19,
       $20::jsonb, $21::jsonb, $22, $23, $24, $25::jsonb, $26, $27, $28)
     RETURNING id`,
    [id, d.nome.trim(), d.apelido?.trim() || null, iniciaisDe(d.apelido?.trim() || d.nome), idadeEmTexto(d.nascimento),
      d.nascimento, d.sexo, d.cpf?.trim() || null, d.certidao?.trim() || null, d.municipio, faixa, tom,
      JSON.stringify(etiquetas), d.acolhidoEm, d.encaminhadoPor.trim(), d.processo.trim(), d.estagio, d.irmaoId ?? null,
      alergias.join(", ") || null, JSON.stringify(alergias), JSON.stringify(medicacoes),
      d.cartaoSus?.trim() || null, d.ubs?.trim() || null, d.cuidados?.trim() || "",
      JSON.stringify(d.documentos ?? []), d.visivelEquipe ?? true, d.permitePdf ?? true, d.escola?.trim() || null],
  );
  // Grupo de irmãos: o outro acolhido também ganha o vínculo e a etiqueta.
  if (d.irmaoId) {
    await banco.query(
      `UPDATE acolhidos SET irmao_id = COALESCE(irmao_id, $2),
         etiquetas = CASE WHEN etiquetas @> '[{"texto":"Irmãos"}]'::jsonb THEN etiquetas
                          ELSE etiquetas || '[{"texto":"Irmãos","tom":"verde"}]'::jsonb END
       WHERE id = $1`,
      [d.irmaoId, rows[0].id],
    );
  }
  const { rows: [novo] } = await banco.query(`${SELECT_ACOLHIDO} WHERE id = $1`, [rows[0].id]);
  await auditar(banco, {
    quem: logado, categoria: "alteracao", acao: "criou", entidade: "acolhido", entidadeId: novo.id,
    descricao: `Cadastrou o acolhido ${novo.nome} (${novo.municipio})`,
  });
  return responder(res, 201, acolhidoJson(novo));
}

// ---------------- Relatórios (coordenação) ----------------

/** GET /relatorios?periodo=mes|trimestre|ano */
async function relatorios({ req, res, banco }) {
  const periodo = new URL(req.url, "http://x").searchParams.get("periodo") ?? "ano";
  const hoje = new Date();
  const inicio = periodo === "mes" ? new Date(hoje.getFullYear(), hoje.getMonth(), 1)
    : periodo === "trimestre" ? new Date(hoje.getFullYear(), hoje.getMonth() - 2, 1)
    : periodo === "ano" ? new Date(hoje.getFullYear(), 0, 1) : null;
  if (!inicio) return responder(res, 400, { erro: "Período deve ser mes, trimestre ou ano." });
  const dia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const ini = dia(inicio);

  const { rows: [n] } = await banco.query(
    `SELECT
       (SELECT count(*) FROM doacoes WHERE data >= $1 AND cancelado_em IS NULL)::int AS recibos,
       (SELECT COALESCE(sum((i->>'quantidade')::int), 0) FROM doacoes, jsonb_array_elements(itens) i
          WHERE data >= $1 AND cancelado_em IS NULL AND i->>'descricao' ILIKE '%cesta%')::int AS cestas,
       (SELECT count(*) FROM registros WHERE tipo = 'medicacao' AND quando >= $1::date AND excluido_em IS NULL)::int AS medicacoes,
       (SELECT count(*) FROM registros WHERE tipo = 'ocorrencia' AND quando >= $1::date AND excluido_em IS NULL)::int AS ocorrencias,
       (SELECT count(DISTINCT acolhido_id) FROM registros WHERE tipo = 'ocorrencia' AND quando >= $1::date AND excluido_em IS NULL)::int AS acolhidos_com_ocorrencia,
       (SELECT count(*) FROM registros WHERE quando >= $1::date AND excluido_em IS NULL)::int AS registros,
       (SELECT count(DISTINCT autora) FROM registros WHERE quando >= $1::date AND excluido_em IS NULL)::int AS autoras,
       (SELECT count(*) FROM estoque WHERE validade < CURRENT_DATE)::int AS vencidos,
       (SELECT count(*) FROM estoque WHERE validade BETWEEN CURRENT_DATE AND CURRENT_DATE + 7)::int AS vencendo,
       (SELECT count(*) FROM acolhidos WHERE acolhido_em >= $1)::int AS acolhimentos,
       (SELECT count(*) FROM acolhidos WHERE desligado_em >= $1)::int AS desligamentos`,
    [ini],
  );
  const { rows: porItem } = await banco.query(
    `SELECT i->>'descricao' AS descricao, sum((i->>'quantidade')::int)::int AS quantidade
     FROM doacoes, jsonb_array_elements(itens) i WHERE data >= $1 AND cancelado_em IS NULL
     GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 50`,
    [ini],
  );
  const { rows: porAcolhido } = await banco.query(
    `SELECT COALESCE(a.nome, 'Casa toda') AS nome, count(*)::int AS total
     FROM registros r LEFT JOIN acolhidos a ON a.id = r.acolhido_id
     WHERE r.tipo = 'ocorrencia' AND r.quando >= $1::date AND r.excluido_em IS NULL
     GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 50`,
    [ini],
  );
  return responder(res, 200, {
    periodo, inicio: ini, ...n,
    doacoesPorItem: porItem,
    ocorrenciasPorAcolhido: porAcolhido,
  });
}

/** Rotas que só a coordenação usa. */
const soCoordenacao = (fn) => (ctx) => (eCoordenacao(ctx.logado)
  ? fn(ctx)
  : semPermissao(ctx.res, "Só a coordenação pode fazer isso."));

/** "MÉTODO /rota" → função que trata a requisição. */
export const rotas = {
  "GET /acolhidos": listarAcolhidos,
  "POST /acolhidos": soCoordenacao(cadastrarAcolhido),
  "GET /relatorios": soCoordenacao(relatorios),
  "GET /estoque": listarEstoque,
  "POST /estoque/entradas": registrarEntrada,
  "GET /doacoes": listarDoacoes,
  "POST /doacoes": emitirRecibo,
};
