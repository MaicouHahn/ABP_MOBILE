// Funções usadas pelas telas da coordenação.
import { ROTULO_PERFIL, type UsuarioEquipe } from "../../data/tipos";
import { tons, type Tom } from "../../theme";
import { hora, mesmoDia } from "../../utils/datas";

/** "Márcia Fontes" → "MF". */
export function iniciaisDe(nome: string) {
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

const TONS: Tom[] = [tons.verde, tons.azul, tons.roxo, tons.amarelo, tons.coral];

/** Cor fixa por pessoa (sempre a mesma para o mesmo id). */
export function tomDe(id: string): Tom {
  return TONS[[...id].reduce((soma, c) => soma + c.charCodeAt(0), 0) % TONS.length];
}

/** "Educadora · Noite B · despensa" */
export function descricaoUsuario(u: Pick<UsuarioEquipe, "perfil" | "equipe" | "despensa">) {
  return [ROTULO_PERFIL[u.perfil], u.equipe, u.despensa ? "despensa" : null].filter(Boolean).join(" · ");
}

/** Situação mostrada na lista "Equipe e acessos". */
export function situacao(u: UsuarioEquipe): { texto: string; tom: Tom } {
  if (!u.ativo) return { texto: "Desativado", tom: { cor: "#6B7672", fundo: "#ECE8E0" } };
  if (u.bloqueadoEm) return { texto: "Bloqueado", tom: tons.vermelho };
  if (u.senhaTemporaria) return { texto: "Senha temporária", tom: tons.amarelo };
  return { texto: "Ativo", tom: tons.verde };
}

/** "Hoje, 06:12", "Ontem, 22:40", "12/11, 08:00" ou "Nunca". */
export function quandoFoi(d: Date | null, agora = new Date()) {
  if (!d) return "Nunca";
  if (mesmoDia(d, agora)) return `Hoje, ${hora(d)}`;
  const ontem = new Date(agora);
  ontem.setDate(ontem.getDate() - 1);
  if (mesmoDia(d, ontem)) return `Ontem, ${hora(d)}`;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}, ${hora(d)}`;
}

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "quinta, 29/10" */
export function diaDaSemana(d = new Date()) {
  return `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Anos completos a partir da data de nascimento. */
export function anosCompletos(nascimento: Date, hoje = new Date()) {
  let anos = hoje.getFullYear() - nascimento.getFullYear();
  const antesDoAniversario =
    hoje.getMonth() < nascimento.getMonth() ||
    (hoje.getMonth() === nascimento.getMonth() && hoje.getDate() < nascimento.getDate());
  if (antesDoAniversario) anos -= 1;
  return anos;
}
