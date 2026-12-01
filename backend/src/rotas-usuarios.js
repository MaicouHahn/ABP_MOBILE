// Equipe e acessos. Só a coordenação chega aqui (conferido no server.js).
import { randomInt, randomUUID } from "node:crypto";
import { gerarHashSenha } from "./auth.js";
import { auditar } from "./auditoria.js";
import { lerCorpo, responder, textoValido } from "./http.js";
import {
  EQUIPES, FORMATO_USUARIO, PERFIS, ROTULO_PERFIL, novaSenhaTemporaria, VALIDADE_SENHA_TEMPORARIA_MS,
} from "./perfis.js";

const COLUNAS = `id, usuario, nome, perfil, ativo, celular, equipe, despensa, senha_temporaria,
  senha_expira_em, tentativas, bloqueado_em, ultimo_acesso, criado_em`;

const iso = (d) => (d ? new Date(d).toISOString() : null);

function usuarioJson(l) {
  return {
    id: l.id,
    usuario: l.usuario,
    nome: l.nome,
    perfil: l.perfil,
    ativo: l.ativo,
    celular: l.celular,
    equipe: l.equipe,
    despensa: l.despensa,
    senhaTemporaria: l.senha_temporaria,
    senhaExpiraEm: iso(l.senha_expira_em),
    tentativas: Number(l.tentativas),
    bloqueadoEm: iso(l.bloqueado_em),
    ultimoAcesso: iso(l.ultimo_acesso),
    criadoEm: iso(l.criado_em),
  };
}

async function corpoOu400(req, res) {
  try {
    return await lerCorpo(req);
  } catch {
    responder(res, 400, { erro: "Envie um JSON válido." });
    return null;
  }
}

/** Valida os campos que podem vir no cadastro e na edição. Devolve a mensagem de erro ou null. */
function validarCampos(d, { novo }) {
  if ((novo || d.nome !== undefined) && !textoValido(d.nome, 100)) return "Informe o nome completo (até 100 caracteres).";
  if ((novo || d.perfil !== undefined) && !PERFIS.includes(d.perfil)) return "Escolha o perfil.";
  if (d.celular != null && (typeof d.celular !== "string" || d.celular.length > 30)) return "Celular inválido.";
  if (d.equipe != null && !EQUIPES.includes(d.equipe)) return `Equipe deve ser ${EQUIPES.join(", ")}.`;
  if (d.despensa !== undefined && typeof d.despensa !== "boolean") return "despensa deve ser true ou false.";
  if (d.ativo !== undefined && typeof d.ativo !== "boolean") return "ativo deve ser true ou false.";
  return null;
}

/** Gera uma senha temporária, desbloqueia a conta, atende pedidos e encerra as sessões abertas. */
async function aplicarSenhaTemporaria(banco, id) {
  const senha = novaSenhaTemporaria(randomInt);
  const expira = new Date(Date.now() + VALIDADE_SENHA_TEMPORARIA_MS);
  const { rows } = await banco.query(
    `UPDATE usuarios SET senha_hash = $2, senha_temporaria = true, senha_expira_em = $3,
       tentativas = 0, bloqueado_em = NULL, sessoes_desde = $4
     WHERE id = $1 RETURNING ${COLUNAS}`,
    // Horário da API (não do banco), o mesmo relógio usado nos tokens.
    [id, await gerarHashSenha(senha), expira.toISOString(), new Date().toISOString()],
  );
  if (rows.length === 0) return null;
  await banco.query("UPDATE pedidos_senha SET atendido_em = now() WHERE usuario_id = $1 AND atendido_em IS NULL", [id]);
  return { usuario: usuarioJson(rows[0]), senhaTemporaria: senha, expiraEm: expira.toISOString() };
}

async function listar({ res, banco }) {
  const { rows } = await banco.query(`SELECT ${COLUNAS} FROM usuarios ORDER BY ativo DESC, nome`);
  return responder(res, 200, rows.map(usuarioJson));
}

/** POST /usuarios  { nome, usuario, celular?, perfil, equipe?, despensa? } → já sai com senha temporária. */
async function criar({ req, res, banco, logado }) {
  const d = await corpoOu400(req, res);
  if (!d) return;
  const usuario = typeof d.usuario === "string" ? d.usuario.trim().toLowerCase() : "";
  if (!FORMATO_USUARIO.test(usuario)) {
    return responder(res, 400, { erro: "Usuário: 3 a 40 caracteres, só letras minúsculas, números, ponto, _ ou -." });
  }
  const erro = validarCampos(d, { novo: true });
  if (erro) return responder(res, 400, { erro });

  const id = randomUUID();
  const { rows } = await banco.query(
    `INSERT INTO usuarios (id, usuario, nome, senha_hash, perfil, celular, equipe, despensa)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (usuario) DO NOTHING RETURNING id`,
    // A senha inicial é aleatória e ninguém a conhece: logo abaixo vira uma senha temporária.
    [id, usuario, d.nome.trim(), await gerarHashSenha(randomUUID()), d.perfil,
      d.celular?.trim() || null, d.equipe ?? null, d.despensa ?? false],
  );
  if (rows.length === 0) return responder(res, 409, { erro: `O usuário "${usuario}" já existe.` });
  await auditar(banco, {
    quem: logado, categoria: "alteracao", acao: "criou", entidade: "usuario", entidadeId: id,
    descricao: `Cadastrou ${d.nome.trim()} (@${usuario}) como ${ROTULO_PERFIL[d.perfil]}${d.equipe ? ` · ${d.equipe}` : ""}`,
  });
  return responder(res, 201, await aplicarSenhaTemporaria(banco, id));
}

/** PATCH /usuarios/:id  { nome?, celular?, perfil?, equipe?, despensa?, ativo? } */
async function alterar({ req, res, banco, logado, id }) {
  const d = await corpoOu400(req, res);
  if (!d) return;
  const erro = validarCampos(d, { novo: false });
  if (erro) return responder(res, 400, { erro });
  // A coordenadora não pode tirar o próprio acesso (evita ficar sem ninguém na coordenação).
  if (id === logado.sub && d.perfil !== undefined && d.perfil !== "coordenacao") {
    return responder(res, 400, { erro: "Você não pode tirar o seu próprio acesso à coordenação." });
  }
  if (id === logado.sub && d.ativo === false) {
    return responder(res, 400, { erro: "Você não pode desativar o seu próprio usuário." });
  }

  const mudancas = [];
  const valores = [];
  const definir = (coluna, valor) => {
    valores.push(valor);
    mudancas.push(`${coluna} = $${valores.length}`);
  };
  if (d.nome !== undefined) definir("nome", d.nome.trim());
  if (d.celular !== undefined) definir("celular", d.celular?.trim() || null);
  if (d.perfil !== undefined) definir("perfil", d.perfil);
  if (d.equipe !== undefined) definir("equipe", d.equipe);
  if (d.despensa !== undefined) definir("despensa", d.despensa);
  if (d.ativo !== undefined) definir("ativo", d.ativo);
  if (mudancas.length === 0) return responder(res, 400, { erro: "Nada para alterar." });

  valores.push(id);
  const { rows } = await banco.query(
    `UPDATE usuarios SET ${mudancas.join(", ")} WHERE id = $${valores.length} RETURNING ${COLUNAS}`,
    valores,
  );
  if (rows.length === 0) return responder(res, 404, { erro: "Usuário não encontrado." });
  const partes = [];
  if (d.nome !== undefined) partes.push("nome");
  if (d.celular !== undefined) partes.push("celular");
  if (d.perfil !== undefined) partes.push(`perfil → ${ROTULO_PERFIL[d.perfil]}`);
  if (d.equipe !== undefined) partes.push(`equipe → ${d.equipe ?? "sem equipe"}`);
  if (d.despensa !== undefined) partes.push(d.despensa ? "liberou a despensa" : "tirou a despensa");
  if (d.ativo !== undefined) partes.push(d.ativo ? "reativou" : "desativou");
  await auditar(banco, {
    quem: logado, categoria: d.ativo === false ? "exclusao" : "alteracao", acao: "editou", entidade: "usuario", entidadeId: id,
    descricao: `Alterou ${rows[0].nome}: ${partes.join(", ")}`,
  });
  return responder(res, 200, usuarioJson(rows[0]));
}

/** POST /usuarios/:id/senha-temporaria */
async function senhaTemporaria({ res, banco, logado, id }) {
  const r = await aplicarSenhaTemporaria(banco, id);
  if (!r) return responder(res, 404, { erro: "Usuário não encontrado." });
  await auditar(banco, {
    quem: logado, categoria: "acesso", acao: "senha_temporaria", entidade: "usuario", entidadeId: id,
    descricao: `Gerou senha temporária para ${r.usuario.nome} (conta desbloqueada)`,
  });
  return responder(res, 200, r);
}

/** POST /usuarios/:id/encerrar-sessoes — desconecta todos os celulares da pessoa. */
async function encerrarSessoes({ res, banco, logado, id }) {
  const { rows } = await banco.query(
    `UPDATE usuarios SET sessoes_desde = $2 WHERE id = $1 RETURNING ${COLUNAS}`,
    [id, new Date().toISOString()],
  );
  if (rows.length === 0) return responder(res, 404, { erro: "Usuário não encontrado." });
  await auditar(banco, {
    quem: logado, categoria: "acesso", acao: "encerrou_sessoes", entidade: "usuario", entidadeId: id,
    descricao: `Encerrou as sessões de ${rows[0].nome}`,
  });
  return responder(res, 200, usuarioJson(rows[0]));
}

/** GET /pedidos-senha — pedidos em aberto da tela "Esqueci minha senha". */
async function listarPedidos({ res, banco }) {
  const { rows } = await banco.query(
    `SELECT p.id, p.criado_em, u.id AS usuario_id, u.nome, u.usuario
     FROM pedidos_senha p JOIN usuarios u ON u.id = p.usuario_id
     WHERE p.atendido_em IS NULL AND u.ativo ORDER BY p.criado_em`,
  );
  return responder(res, 200, rows.map((l) => ({
    id: l.id, criadoEm: iso(l.criado_em), usuarioId: l.usuario_id, nome: l.nome, usuario: l.usuario,
  })));
}

const ROTA_ID = /^\/usuarios\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\/[a-z-]+)?$/i;

/** Devolve false se a rota não for desta parte (o server.js responde 404). */
export async function rotasUsuarios({ req, res, banco, logado, rota }) {
  const m = req.method;
  if (rota === "/usuarios" && m === "GET") return listar({ res, banco });
  if (rota === "/usuarios" && m === "POST") return criar({ req, res, banco, logado });
  if (rota === "/pedidos-senha" && m === "GET") return listarPedidos({ res, banco });
  const r = ROTA_ID.exec(rota);
  if (!r) return false;
  const id = r[1].toLowerCase();
  const acao = r[2] ?? "";
  if (acao === "" && m === "PATCH") return alterar({ req, res, banco, logado, id });
  if (acao === "/senha-temporaria" && m === "POST") return senhaTemporaria({ res, banco, logado, id });
  if (acao === "/encerrar-sessoes" && m === "POST") return encerrarSessoes({ res, banco, logado, id });
  return false;
}
