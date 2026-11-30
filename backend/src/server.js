import { createServer } from "node:http";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { abrirBanco, criarUsuario, FORMATO_USUARIO } from "./banco.js";
import { conferirSenha, criarLimitador, gerarHashSenha, gerarToken, lerToken } from "./auth.js";

const tipos = ["troca", "banho", "mamadeira", "medicacao", "ronda", "ocorrencia"];
// IDs dos acolhidos fictícios que já existem em src/data/exemplos.ts.
// O cadastro de acolhidos no banco será uma próxima etapa.
const acolhidos = ["a1", "a2", "a3", "a4", "a5", "a6", "a7"];

function responder(res, status, dados) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(dados));
}

async function lerCorpo(req) {
  const partes = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > 16_384) throw new Error("Corpo muito grande.");
    partes.push(parte);
  }
  const dados = JSON.parse(Buffer.concat(partes).toString("utf8"));
  if (!dados || Array.isArray(dados) || typeof dados !== "object") {
    throw new Error("Envie um objeto JSON.");
  }
  return dados;
}

function validar(dados) {
  if (!tipos.includes(dados.tipo)) return "Tipo de registro inválido.";
  if (dados.acolhidoId != null && !acolhidos.includes(dados.acolhidoId)) {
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
  };
}

/** Lê o token do cabeçalho "Authorization: Bearer <token>". */
function usuarioLogado(req, segredo) {
  const [tipo, token] = (req.headers.authorization || "").split(" ");
  return tipo === "Bearer" ? lerToken(token, segredo) : null;
}

/**
 * Cria o servidor HTTP da API.
 * @param {import("pg").Pool} banco conexão aberta com abrirBanco()
 * @param {{ segredo: string }} opcoes segredo usado para assinar os tokens (JWT_SECRET)
 */
export function criarApi(banco, { segredo, codigoCadastro = "" }) {
  if (!segredo || segredo.length < 32) {
    throw new Error("Defina JWT_SECRET com pelo menos 32 caracteres (rode: npm run gerar-segredo).");
  }
  const limitador = criarLimitador();
  // Hash de uma senha qualquer, usado quando o usuário não existe. Assim a resposta
  // demora o mesmo tempo e ninguém descobre quais usuários existem pelo tempo.
  const hashFalso = gerarHashSenha("senha-que-nao-existe");

  return createServer(async (req, res) => {
    // Permite a demonstração também pelo Expo Web.
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    const rota = new URL(req.url, "http://localhost").pathname;
    try {
      if (req.method === "GET" && rota === "/health") {
        await banco.query("SELECT 1");
        return responder(res, 200, { status: "ok", banco: "PostgreSQL" });
      }
      if (req.method === "POST" && rota === "/login") {
        let dados;
        try {
          dados = await lerCorpo(req);
        } catch {
          return responder(res, 400, { erro: "Envie um JSON válido." });
        }
        const usuario = typeof dados.usuario === "string" ? dados.usuario.trim().toLowerCase() : "";
        const senha = typeof dados.senha === "string" ? dados.senha : "";
        if (!usuario || !senha) return responder(res, 400, { erro: "Preencha usuário e senha." });
        if (limitador.bloqueado(usuario)) {
          return responder(res, 429, { erro: "Muitas tentativas. Aguarde 15 minutos ou fale com a coordenação." });
        }
        const { rows } = await banco.query(
          "SELECT id, usuario, nome, senha_hash FROM usuarios WHERE usuario = $1",
          [usuario],
        );
        const encontrado = rows[0];
        const senhaCerta = await conferirSenha(senha, encontrado?.senha_hash ?? await hashFalso);
        if (!encontrado || !senhaCerta) {
          limitador.falhou(usuario);
          // Mesma mensagem nos dois casos: não revela se o usuário existe.
          return responder(res, 401, { erro: "Usuário ou senha incorretos." });
        }
        limitador.acertou(usuario);
        return responder(res, 200, {
          token: gerarToken(encontrado, segredo),
          usuario: { usuario: encontrado.usuario, nome: encontrado.nome },
        });
      }

      if (req.method === "POST" && rota === "/cadastro") {
        if (!codigoCadastro) {
          return responder(res, 403, { erro: "O cadastro pelo app não está habilitado. Fale com a coordenação." });
        }
        let dados;
        try {
          dados = await lerCorpo(req);
        } catch {
          return responder(res, 400, { erro: "Envie um JSON válido." });
        }
        const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
        const chave = `cadastro:${ip}`;
        if (limitador.bloqueado(chave)) {
          return responder(res, 429, { erro: "Muitas tentativas. Aguarde 15 minutos." });
        }
        const codigo = typeof dados.codigo === "string" ? dados.codigo : "";
        const a = Buffer.from(createHash("sha256").update(codigo).digest());
        const b = Buffer.from(createHash("sha256").update(codigoCadastro).digest());
        if (!timingSafeEqual(a, b)) {
          limitador.falhou(chave);
          return responder(res, 403, { erro: "Código de cadastro incorreto." });
        }
        const usuario = typeof dados.usuario === "string" ? dados.usuario.trim().toLowerCase() : "";
        const nome = typeof dados.nome === "string" ? dados.nome.trim() : "";
        const senha = typeof dados.senha === "string" ? dados.senha : "";
        if (!FORMATO_USUARIO.test(usuario)) {
          return responder(res, 400, { erro: "Usuário: 3 a 40 caracteres, só letras minúsculas, números, ponto, _ ou -." });
        }
        if (!nome || nome.length > 100) return responder(res, 400, { erro: "Informe seu nome (até 100 caracteres)." });
        if (senha.length < 6 || senha.length > 200) {
          return responder(res, 400, { erro: "A senha precisa ter pelo menos 6 caracteres." });
        }
        const criado = await criarUsuario(banco, {
          id: randomUUID(), usuario, nome, senhaHash: await gerarHashSenha(senha),
        });
        if (!criado) return responder(res, 409, { erro: "Esse usuário já existe. Escolha outro." });
        limitador.acertou(chave);
        return responder(res, 201, { usuario: { usuario, nome } });
      }

      // Daqui para baixo, só quem fez login.
      const logado = usuarioLogado(req, segredo);
      if (!logado) {
        return responder(res, 401, { erro: "Faça login para continuar." });
      }

      if (req.method === "GET" && rota === "/registros") {
        const { rows } = await banco.query("SELECT * FROM registros ORDER BY quando DESC, id DESC");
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
        // Os valores vão separados do SQL ($1, $2...) para não virarem comandos.
        const { rows } = await banco.query(
          `INSERT INTO registros (id, tipo, acolhido_id, quantidade, observacao, quando, autora)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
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
          ],
        );
        return responder(res, 201, paraJson(rows[0]));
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
    const servidor = criarApi(banco, { segredo, codigoCadastro: process.env.CODIGO_CADASTRO || "" });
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
