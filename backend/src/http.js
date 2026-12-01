// Funções pequenas usadas por todas as rotas.

export function responder(res, status, dados) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(dados));
}

/** Lê o corpo da requisição como objeto JSON (até 16 KB). Lança erro se for inválido. */
export async function lerCorpo(req) {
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

/** true para "2026-12-31" com dia, mês e ano que existem no calendário. */
export function dataValida(texto) {
  if (typeof texto !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const [ano, mes, dia] = texto.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/** Texto obrigatório com tamanho máximo. */
export function textoValido(valor, max) {
  return typeof valor === "string" && valor.trim().length > 0 && valor.length <= max;
}

/** Número inteiro entre min e max. */
export function inteiroValido(valor, min, max) {
  return Number.isInteger(valor) && valor >= min && valor <= max;
}
