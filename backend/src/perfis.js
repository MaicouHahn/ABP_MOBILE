// Perfis de acesso (iguais ao protótipo do Figma) e o que cada um pode fazer.

export const PERFIS = ["educadora", "supervisora", "tecnica", "administrativo", "coordenacao"];

export const ROTULO_PERFIL = {
  educadora: "Educadora",
  supervisora: "Supervisora",
  tecnica: "Equipe técnica",
  administrativo: "Administrativo",
  coordenacao: "Coordenação",
};

export const EQUIPES = ["Dia A", "Dia B", "Noite A", "Noite B"];

/** Estoque e doações: quem é "responsável pela despensa" ou tem um perfil que cuida disso. */
export function podeDespensa(u) {
  return Boolean(u.despensa) || ["supervisora", "administrativo", "coordenacao"].includes(u.perfil);
}

/** Equipe e acessos, cadastro de acolhidos e relatórios. */
export function eCoordenacao(u) {
  return u.perfil === "coordenacao";
}

/** Formato aceito para o nome de usuário: "carla.souza", "joao_2", etc. */
export const FORMATO_USUARIO = /^[a-z0-9._-]{3,40}$/;

/**
 * Regras da senha criada pela própria pessoa (tela "Crie sua senha"):
 * pelo menos 8 caracteres, com letras e números.
 */
export function problemaNaSenha(senha) {
  if (typeof senha !== "string" || senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (senha.length > 200) return "Senha muito longa.";
  if (!/[A-Za-zÀ-ÿ]/.test(senha) || !/\d/.test(senha)) return "Use letras e números na senha.";
  return null;
}

/** Senha temporária no formato do protótipo: "Plantao-7428". Vale 24 h e precisa ser trocada. */
export function novaSenhaTemporaria(aleatorio) {
  return `Plantao-${String(aleatorio(0, 10000)).padStart(4, "0")}`;
}

export const VALIDADE_SENHA_TEMPORARIA_MS = 24 * 60 * 60 * 1000;
export const MAX_TENTATIVAS = 5;
