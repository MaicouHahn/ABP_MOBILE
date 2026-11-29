import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

/** Duração do login: um plantão de 12 horas. */
export const DURACAO_TOKEN_S = 12 * 60 * 60;

// ---------- Senhas ----------
// A senha nunca é salva. Guardamos "scrypt$<sal>$<hash>": mesmo quem ler o banco
// não consegue descobrir a senha a partir disso.

export async function gerarHashSenha(senha) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(senha, sal, 64);
  return `scrypt$${sal.toString("hex")}$${hash.toString("hex")}`;
}

export async function conferirSenha(senha, guardado) {
  const [algoritmo, salHex, hashHex] = String(guardado).split("$");
  if (algoritmo !== "scrypt" || !salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, "hex");
  const calculado = await scryptAsync(senha, Buffer.from(salHex, "hex"), esperado.length);
  return timingSafeEqual(calculado, esperado);
}

// ---------- Token (JWT HS256) ----------
// O token é assinado com JWT_SECRET. Sem o segredo, ninguém consegue criar ou alterar um token.

const base64url = (dados) => Buffer.from(dados).toString("base64url");

function assinar(conteudo, segredo) {
  return createHmac("sha256", segredo).update(conteudo).digest("base64url");
}

export function gerarToken(usuario, segredo, duracaoS = DURACAO_TOKEN_S) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const corpo = base64url(JSON.stringify({
    sub: usuario.id,
    usuario: usuario.usuario,
    nome: usuario.nome,
    iat: agora,
    exp: agora + duracaoS,
  }));
  return `${cabecalho}.${corpo}.${assinar(`${cabecalho}.${corpo}`, segredo)}`;
}

/** Devolve os dados do token se ele for válido e não tiver vencido; senão, null. */
export function lerToken(token, segredo) {
  if (typeof token !== "string") return null;
  const partes = token.split(".");
  if (partes.length !== 3) return null;
  const [cabecalho, corpo, assinatura] = partes;
  const esperada = Buffer.from(assinar(`${cabecalho}.${corpo}`, segredo));
  const recebida = Buffer.from(assinatura);
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null;
  try {
    const { alg } = JSON.parse(Buffer.from(cabecalho, "base64url").toString("utf8"));
    if (alg !== "HS256") return null;
    const dados = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
    if (typeof dados.exp !== "number" || dados.exp <= Math.floor(Date.now() / 1000)) return null;
    return dados;
  } catch {
    return null;
  }
}

// ---------- Limite de tentativas ----------
// Depois de 5 senhas erradas para o mesmo usuário, bloqueia por 15 minutos.

const MAX_TENTATIVAS = 5;
const JANELA_MS = 15 * 60 * 1000;

export function criarLimitador() {
  const falhas = new Map();
  return {
    bloqueado(chave) {
      const f = falhas.get(chave);
      if (!f) return false;
      if (Date.now() - f.inicio > JANELA_MS) {
        falhas.delete(chave);
        return false;
      }
      return f.vezes >= MAX_TENTATIVAS;
    },
    falhou(chave) {
      const f = falhas.get(chave);
      if (!f || Date.now() - f.inicio > JANELA_MS) falhas.set(chave, { vezes: 1, inicio: Date.now() });
      else f.vezes += 1;
    },
    acertou(chave) {
      falhas.delete(chave);
    },
  };
}
