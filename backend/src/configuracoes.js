// Configurações da casa: vagas por município, horários das equipes e contato da coordenação.
import { auditar } from "./auditoria.js";
import { lerCorpo, responder, textoValido } from "./http.js";

/** Valores usados enquanto a coordenação não mudar nada. */
export const PADRAO = {
  nomeCasa: "Nossa Casa",
  vagas: { "Criciúma": 14, "Siderópolis": 4, "Nova Veneza": 3 },
  turnos: { dia: "07h–19h", noite: "19h–07h" },
  coordenacao: { telefone: "(48) 3433-0000", horario: "08h às 17h" },
};

const ROTULOS = { nomeCasa: "nome da casa", vagas: "vagas", turnos: "horários das equipes", coordenacao: "contato da coordenação" };

/** Lê as configurações do banco por cima dos valores padrão. */
export async function lerConfiguracoes(banco) {
  const { rows } = await banco.query("SELECT chave, valor FROM configuracoes");
  const config = structuredClone(PADRAO);
  for (const { chave, valor } of rows) if (chave in config) config[chave] = valor;
  return config;
}

function validar(chave, valor) {
  if (chave === "nomeCasa") return textoValido(valor, 60) ? null : "Nome da casa: até 60 caracteres.";
  if (chave === "vagas") {
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return "Vagas inválidas.";
    for (const [m, n] of Object.entries(valor)) {
      if (!(m in PADRAO.vagas)) return `Município desconhecido: ${m}.`;
      if (!Number.isInteger(n) || n < 0 || n > 200) return `Vagas em ${m}: número de 0 a 200.`;
    }
    return null;
  }
  if (chave === "turnos") {
    if (!valor || !textoValido(valor.dia, 20) || !textoValido(valor.noite, 20)) return "Informe os horários do dia e da noite.";
    return null;
  }
  if (chave === "coordenacao") {
    if (!valor || !textoValido(valor.telefone, 30) || !textoValido(valor.horario, 40)) return "Informe telefone e horário da coordenação.";
    return null;
  }
  return `Configuração desconhecida: ${chave}.`;
}

/** GET /configuracoes (qualquer pessoa logada). */
export async function verConfiguracoes({ res, banco }) {
  return responder(res, 200, await lerConfiguracoes(banco));
}

/** GET /config/publica (sem login): só o que a tela "Esqueci minha senha" precisa. */
export async function configuracaoPublica(res, banco) {
  const c = await lerConfiguracoes(banco);
  return responder(res, 200, { nomeCasa: c.nomeCasa, coordenacao: c.coordenacao });
}

/** PATCH /configuracoes (coordenação): { vagas?, turnos?, coordenacao?, nomeCasa? } */
export async function alterarConfiguracoes({ req, res, banco, logado }) {
  let d;
  try {
    d = await lerCorpo(req);
  } catch {
    return responder(res, 400, { erro: "Envie um JSON válido." });
  }
  const chaves = Object.keys(d);
  if (chaves.length === 0) return responder(res, 400, { erro: "Nada para alterar." });
  for (const chave of chaves) {
    const erro = validar(chave, d[chave]);
    if (erro) return responder(res, 400, { erro });
  }
  for (const chave of chaves) {
    const valor = chave === "vagas" ? { ...PADRAO.vagas, ...(await lerConfiguracoes(banco)).vagas, ...d.vagas } : d[chave];
    await banco.query(
      `INSERT INTO configuracoes (chave, valor, atualizado_por) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now(), atualizado_por = EXCLUDED.atualizado_por`,
      [chave, JSON.stringify(valor), logado.nome],
    );
  }
  await auditar(banco, {
    quem: logado, categoria: "alteracao", acao: "configuracoes", entidade: "configuracoes",
    descricao: `Alterou ${chaves.map((c) => ROTULOS[c]).join(", ")}`,
  });
  return responder(res, 200, await lerConfiguracoes(banco));
}
