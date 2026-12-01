// Login, sessão, troca de senha e "Esqueci minha senha".
import { randomUUID } from "node:crypto";
import { conferirSenha, gerarHashSenha, gerarToken, lerToken } from "./auth.js";
import { lerCorpo, responder } from "./http.js";
import { MAX_TENTATIVAS, podeDespensa, problemaNaSenha } from "./perfis.js";
import { auditar } from "./auditoria.js";

const COLUNAS_SESSAO = `id, usuario, nome, perfil, ativo, despensa, equipe, senha_temporaria, sessoes_desde`;

/** O que o app recebe sobre quem está logado. */
export function perfilJson(u) {
  return {
    id: u.id,
    usuario: u.usuario,
    nome: u.nome,
    perfil: u.perfil,
    equipe: u.equipe ?? null,
    despensa: Boolean(u.despensa),
    podeDespensa: podeDespensa(u),
  };
}

/**
 * Lê o token do cabeçalho "Authorization: Bearer <token>" e confere no banco se o
 * usuário continua ativo e se a sessão não foi encerrada. Assim, desativar alguém,
 * trocar o perfil ou "encerrar sessões" vale na hora.
 */
export async function usuarioLogado(req, segredo, banco) {
  const [tipo, token] = (req.headers.authorization || "").split(" ");
  const dados = tipo === "Bearer" ? lerToken(token, segredo) : null;
  if (!dados) return null;
  const { rows } = await banco.query(`SELECT ${COLUNAS_SESSAO} FROM usuarios WHERE id = $1`, [dados.sub]);
  const u = rows[0];
  if (!u || !u.ativo) return null;
  const emitidoEm = typeof dados.iatMs === "number" ? dados.iatMs : dados.iat * 1000;
  if (u.sessoes_desde && emitidoEm < new Date(u.sessoes_desde).getTime()) return null;
  return {
    sub: u.id,
    usuario: u.usuario,
    nome: u.nome,
    perfil: u.perfil,
    despensa: u.despensa,
    equipe: u.equipe,
    precisaTrocarSenha: u.senha_temporaria,
  };
}

/** Cria as funções de login com um hash falso pronto (mesmo tempo de resposta para usuário inexistente). */
export function criarAcesso(banco, segredo) {
  const hashFalso = gerarHashSenha("senha-que-nao-existe");

  /** POST /login  { usuario, senha } */
  async function login(req, res) {
    let dados;
    try {
      dados = await lerCorpo(req);
    } catch {
      return responder(res, 400, { erro: "Envie um JSON válido." });
    }
    const usuario = typeof dados.usuario === "string" ? dados.usuario.trim().toLowerCase() : "";
    const senha = typeof dados.senha === "string" ? dados.senha : "";
    if (!usuario || !senha) return responder(res, 400, { erro: "Preencha usuário e senha." });

    const { rows } = await banco.query(
      `SELECT ${COLUNAS_SESSAO}, senha_hash, senha_expira_em, tentativas, bloqueado_em FROM usuarios WHERE usuario = $1`,
      [usuario],
    );
    const u = rows[0]?.ativo ? rows[0] : undefined;
    const senhaCerta = await conferirSenha(senha, u?.senha_hash ?? await hashFalso);

    if (u?.bloqueado_em) {
      return responder(res, 423, {
        erro: "Conta bloqueada depois de 5 tentativas. Toque em “Esqueci minha senha” ou fale com a coordenação.",
      });
    }
    if (!u || !senhaCerta) {
      if (u) {
        // Conta as tentativas no banco; na 5ª a conta fica bloqueada até a coordenação gerar uma senha temporária.
        const { rows: [t] } = await banco.query(
          `UPDATE usuarios SET tentativas = tentativas + 1,
             bloqueado_em = CASE WHEN tentativas + 1 >= $2 THEN now() ELSE bloqueado_em END
           WHERE id = $1 RETURNING tentativas, bloqueado_em`,
          [u.id, MAX_TENTATIVAS],
        );
        await auditar(banco, {
          quem: u, categoria: "acesso", acao: t.bloqueado_em ? "bloqueado" : "senha_errada", entidade: "usuario", entidadeId: u.id,
          descricao: t.bloqueado_em
            ? `Conta bloqueada depois de ${t.tentativas} senhas erradas`
            : `Senha errada (${t.tentativas}ª tentativa)`,
        });
      }
      // Mesma mensagem nos dois casos: não revela se o usuário existe.
      return responder(res, 401, { erro: "Usuário ou senha incorretos." });
    }
    if (u.senha_temporaria && u.senha_expira_em && new Date(u.senha_expira_em) < new Date()) {
      return responder(res, 401, { erro: "Sua senha temporária venceu (vale 24 h). Peça outra à coordenação." });
    }

    await banco.query("UPDATE usuarios SET tentativas = 0, ultimo_acesso = now() WHERE id = $1", [u.id]);
    await auditar(banco, {
      quem: u, categoria: "acesso", acao: "entrou", entidade: "usuario", entidadeId: u.id,
      descricao: u.senha_temporaria ? "Entrou com senha temporária" : "Entrou no app",
    });
    return responder(res, 200, {
      token: gerarToken(u, segredo),
      usuario: perfilJson(u),
      precisaTrocarSenha: u.senha_temporaria,
    });
  }

  /** POST /senha/pedido  { usuario } — sempre responde igual, para não revelar quem existe. */
  async function pedirSenha(req, res) {
    let dados;
    try {
      dados = await lerCorpo(req);
    } catch {
      return responder(res, 400, { erro: "Envie um JSON válido." });
    }
    const usuario = typeof dados.usuario === "string" ? dados.usuario.trim().toLowerCase() : "";
    if (!usuario) return responder(res, 400, { erro: "Informe seu usuário." });
    const { rows } = await banco.query("SELECT id, nome FROM usuarios WHERE usuario = $1 AND ativo", [usuario]);
    if (rows[0]) {
      // Só um pedido em aberto por pessoa.
      await banco.query(
        `INSERT INTO pedidos_senha (id, usuario_id)
         SELECT $1, $2 WHERE NOT EXISTS (
           SELECT 1 FROM pedidos_senha WHERE usuario_id = $2 AND atendido_em IS NULL)`,
        [randomUUID(), rows[0].id],
      );
      await auditar(banco, {
        quem: rows[0], categoria: "acesso", acao: "pediu_senha", entidade: "usuario", entidadeId: rows[0].id,
        descricao: "Pediu nova senha (“Esqueci minha senha”)",
      });
    }
    return responder(res, 200, { enviadoEm: new Date().toISOString() });
  }

  /** POST /eu/senha  { senhaAtual, novaSenha } — usada no primeiro acesso e para trocar a senha. */
  async function trocarSenha(req, res, logado) {
    let dados;
    try {
      dados = await lerCorpo(req);
    } catch {
      return responder(res, 400, { erro: "Envie um JSON válido." });
    }
    const { rows } = await banco.query("SELECT senha_hash FROM usuarios WHERE id = $1", [logado.sub]);
    if (typeof dados.senhaAtual !== "string" || !(await conferirSenha(dados.senhaAtual, rows[0].senha_hash))) {
      return responder(res, 400, { erro: "A senha atual não confere." });
    }
    const problema = problemaNaSenha(dados.novaSenha);
    if (problema) return responder(res, 400, { erro: problema });
    if (dados.novaSenha === dados.senhaAtual) {
      return responder(res, 400, { erro: "A nova senha precisa ser diferente da atual." });
    }
    await banco.query(
      `UPDATE usuarios SET senha_hash = $2, senha_temporaria = false, senha_expira_em = NULL
       WHERE id = $1`,
      [logado.sub, await gerarHashSenha(dados.novaSenha)],
    );
    await auditar(banco, {
      quem: logado, categoria: "acesso", acao: "trocou_senha", entidade: "usuario", entidadeId: logado.sub,
      descricao: logado.precisaTrocarSenha ? "Criou a própria senha (primeiro acesso)" : "Trocou a senha",
    });
    return responder(res, 200, { ok: true });
  }

  return { login, pedirSenha, trocarSenha };
}
