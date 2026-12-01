import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { abrirBanco } from "./banco.js";
import { criarAcesso, perfilJson, usuarioLogado } from "./acesso.js";
import { lerCorpo, responder } from "./http.js";
import { eCoordenacao } from "./perfis.js";
import { acolhidoExiste, rotas } from "./rotas.js";
import { rotasUsuarios } from "./rotas-usuarios.js";
import { rotasComId } from "./rotas-edicao.js";
import { listarAuditoria } from "./auditoria.js";
import { alterarConfiguracoes, configuracaoPublica, verConfiguracoes } from "./configuracoes.js";

const tipos = ["troca", "banho", "mamadeira", "medicacao", "ronda", "ocorrencia"];

function validar(dados) {
  if (!tipos.includes(dados.tipo)) return "Tipo de registro inválido.";
  if (dados.acolhidoId != null && (typeof dados.acolhidoId !== "string" || dados.acolhidoId.length > 40)) {
    return "Acolhido inválido.";
  }
  if (!["ronda", "ocorrencia"].includes(dados.tipo) && !dados.acolhidoId) {
    return "Escolha para quem é o registro.";
  }
  for (const campo of ["observacao", "quantidade"]) {
    if (dados[campo] != null && (typeof dados[campo] !== "string" || dados[campo].length > 2000)) {
      return `${campo}: informe um texto de até 2000 caracteres.`;
    }
  }
  if (!dados.acolhidoId && !dados.observacao?.trim()) return "Descreva a ronda ou ocorrência.";
  return null;
}

/** Converte uma linha do banco (snake_case) para o formato que o app espera. */
function paraJson(linha) {
  return {
    id: linha.id,
    tipo: linha.tipo,
    acolhidoId: linha.acolhido_id,
    quantidade: linha.quantidade,
    observacao: linha.observacao,
    quando: new Date(linha.quando).toISOString(),
    autora: linha.autora,
    autoraId: linha.autora_id ?? null,
    editadoEm: linha.editado_em ? new Date(linha.editado_em).toISOString() : null,
    editadoPor: linha.editado_por ?? null,
  };
}

/**
 * Cria o servidor HTTP da API.
 * @param {import("pg").Pool} banco conexão aberta com abrirBanco()
 * @param {{ segredo: string }} opcoes segredo usado para assinar os tokens (JWT_SECRET)
 */
export function criarApi(banco, { segredo }) {
  if (!segredo || segredo.length < 32) {
    throw new Error("Defina JWT_SECRET com pelo menos 32 caracteres (rode: npm run gerar-segredo).");
  }
  const acesso = criarAcesso(banco, segredo);

  return createServer(async (req, res) => {
    // Permite a demonstração também pelo Expo Web.
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    const rota = new URL(req.url, "http://localhost").pathname;
    try {
      // ---- Rotas abertas ----
      if (req.method === "GET" && rota === "/health") {
        await banco.query("SELECT 1");
        return responder(res, 200, { status: "ok", banco: "PostgreSQL" });
      }
      if (req.method === "POST" && rota === "/login") return await acesso.login(req, res);
      if (req.method === "POST" && rota === "/senha/pedido") return await acesso.pedirSenha(req, res);
      if (req.method === "GET" && rota === "/config/publica") return await configuracaoPublica(res, banco);

      // ---- Daqui para baixo, só quem fez login ----
      const logado = await usuarioLogado(req, segredo, banco);
      if (!logado) {
        return responder(res, 401, { erro: "Faça login para continuar." });
      }
      if (req.method === "GET" && rota === "/eu") {
        const { rows } = await banco.query("SELECT * FROM usuarios WHERE id = $1", [logado.sub]);
        return responder(res, 200, { usuario: perfilJson(rows[0]), precisaTrocarSenha: logado.precisaTrocarSenha });
      }
      if (req.method === "POST" && rota === "/eu/senha") return await acesso.trocarSenha(req, res, logado);
      // Com senha temporária, só dá para trocar a senha (tela "Crie sua senha").
      if (logado.precisaTrocarSenha) {
        return responder(res, 403, { erro: "Crie sua senha antes de continuar.", codigo: "TROCAR_SENHA" });
      }

      if (req.method === "GET" && rota === "/registros") {
        const { rows } = await banco.query(
          "SELECT * FROM registros WHERE excluido_em IS NULL ORDER BY quando DESC, id DESC",
        );
        return responder(res, 200, rows.map(paraJson));
      }
      if (req.method === "POST" && rota === "/registros") {
        let dados;
        try {
          dados = await lerCorpo(req);
        } catch {
          return responder(res, 400, { erro: "Envie um JSON válido de até 16 KB." });
        }
        const erro = validar(dados);
        if (erro) return responder(res, 400, { erro });
        if (dados.acolhidoId && !(await acolhidoExiste(banco, dados.acolhidoId))) {
          return responder(res, 400, { erro: "Acolhido inválido." });
        }
        // Os valores vão separados do SQL ($1, $2...) para não virarem comandos.
        const { rows } = await banco.query(
          `INSERT INTO registros (id, tipo, acolhido_id, quantidade, observacao, quando, autora, autora_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [
            randomUUID(),
            dados.tipo,
            dados.acolhidoId ?? null,
            dados.quantidade?.trim() || null,
            dados.observacao?.trim() || null,
            new Date().toISOString(),
            // A autora vem do token, não do app: ninguém registra em nome de outra pessoa.
            logado.nome,
            logado.sub,
          ],
        );
        return responder(res, 201, paraJson(rows[0]));
      }

      const tratar = rotas[`${req.method} ${rota}`];
      if (tratar) return await tratar({ req, res, banco, logado });

      // Rotas com identificador: /registros/:id, /acolhidos/:id/desligar, /estoque/:id...
      for (const [metodo, padrao, funcao] of rotasComId) {
        const m = req.method === metodo && padrao.exec(rota);
        if (m) return await funcao({ req, res, banco, logado, id: m[1].toLowerCase(), paraJson });
      }

      if (req.method === "GET" && rota === "/configuracoes") return await verConfiguracoes({ res, banco });
      if (rota === "/auditoria" || rota === "/configuracoes") {
        if (!eCoordenacao(logado)) return responder(res, 403, { erro: "Só a coordenação pode ver a auditoria e mudar as configurações." });
        if (req.method === "GET" && rota === "/auditoria") return await listarAuditoria({ req, res, banco });
        if (req.method === "PATCH" && rota === "/configuracoes") return await alterarConfiguracoes({ req, res, banco, logado });
      }

      if (rota === "/usuarios" || rota.startsWith("/usuarios/") || rota === "/pedidos-senha") {
        if (!eCoordenacao(logado)) {
          return responder(res, 403, { erro: "Só a coordenação pode gerenciar a equipe e os acessos." });
        }
        const resposta = await rotasUsuarios({ req, res, banco, logado, rota });
        if (resposta !== false) return;
      }
      return responder(res, 404, { erro: "Rota não encontrada." });
    } catch (erro) {
      console.error(erro);
      return responder(res, 500, { erro: "Não foi possível acessar o banco de dados." });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const porta = Number(process.env.PORT || 3000);
  try {
    const segredo = process.env.JWT_SECRET;
    if (!segredo || segredo.length < 32) {
      throw new Error("falta o JWT_SECRET no .env. Rode: npm run gerar-segredo");
    }
    const banco = await abrirBanco(process.env.DATABASE_URL);
    const servidor = criarApi(banco, { segredo });
    servidor.listen(porta, "0.0.0.0", () => console.log(`API Acolher na porta ${porta} (PostgreSQL conectado)`));
    servidor.on("error", (erro) => {
      console.error("Não foi possível iniciar a API:", erro.message);
      process.exitCode = 1;
      void banco.end();
    });
    for (const sinal of ["SIGINT", "SIGTERM"]) {
      process.on(sinal, () => servidor.close(() => void banco.end()));
    }
  } catch (erro) {
    console.error("Não foi possível iniciar a API:", erro.message);
    process.exitCode = 1;
  }
}
