import type { Tom } from "../theme";

export type Faixa = "bebe" | "crianca" | "adolescente";

export interface Medicacao {
  nome: string;
  posologia: string; // "5 ml · de 8 em 8h · até 22/10"
  proximoHorario: string; // "14:00"
}

export interface Acolhido {
  id: string;
  nome: string;
  iniciais: string;
  idade: string; // "2 anos", "8 meses"
  municipio: "Criciúma" | "Siderópolis" | "Nova Veneza";
  faixa: Faixa;
  tom: Tom;
  etiquetas: { texto: string; tom: Tom }[];
  acolhidoEm: Date;
  alergia?: string;
  medicacoes: Medicacao[];
  comportamento: string;
  escola?: string;
  documentos: string[];
  // Campos do cadastro em 4 etapas (podem faltar nos acolhidos de exemplo).
  apelido?: string;
  nascimento?: Date;
  sexo?: "F" | "M";
  encaminhadoPor?: string;
  processo?: string;
  estagio?: EstagioMedida;
  irmaoId?: string;
  cartaoSus?: string;
  ubs?: string;
  alergias?: string[];
  visivelEquipe?: boolean;
  permitePdf?: boolean;
}

export type Municipio = Acolhido["municipio"];

export type EstagioMedida = "Em análise" | "Retorno à família" | "Família extensa" | "Destituição · adoção";

/** Vagas conveniadas por município (21 no total). */
export const VAGAS: Record<Municipio, number> = { "Criciúma": 14, "Siderópolis": 4, "Nova Veneza": 3 };

/** Documentos pedidos na etapa 4 do cadastro. */
export const DOCUMENTOS_CADASTRO = ["Certidão de nascimento", "Guia de acolhimento", "Cartão SUS", "Carteira de vacinação"] as const;

/** O que a tela "Cadastrar acolhido" envia para a API. */
export interface NovoAcolhido {
  nome: string;
  apelido?: string;
  nascimento: Date;
  sexo: "F" | "M";
  cpf?: string;
  certidao?: string;
  acolhidoEm: Date;
  encaminhadoPor: string;
  municipio: Municipio;
  processo: string;
  estagio: EstagioMedida;
  irmaoId?: string;
  alergias: string[];
  medicacoes: { nome: string; posologia: string; proximoHorario?: string }[];
  cartaoSus?: string;
  ubs?: string;
  cuidados?: string;
  escola?: string;
  documentos: string[];
  visivelEquipe: boolean;
  permitePdf: boolean;
}

// ---------- Perfis e equipe ----------

export type PerfilTipo = "educadora" | "supervisora" | "tecnica" | "administrativo" | "coordenacao";

export const ROTULO_PERFIL: Record<PerfilTipo, string> = {
  educadora: "Educadora",
  supervisora: "Supervisora",
  tecnica: "Equipe técnica",
  administrativo: "Administrativo",
  coordenacao: "Coordenação",
};

export type Equipe = "Dia A" | "Dia B" | "Noite A" | "Noite B";
export const EQUIPES: Equipe[] = ["Dia A", "Dia B", "Noite A", "Noite B"];

/** Quem está logado. */
export interface PerfilLogado {
  id: string;
  usuario: string;
  nome: string;
  perfil: PerfilTipo;
  equipe: Equipe | null;
  despensa: boolean;
  /** Pode dar entrada no estoque e emitir recibos. */
  podeDespensa: boolean;
}

/** Pessoa da equipe, como a coordenação vê em "Equipe e acessos". */
export interface UsuarioEquipe {
  id: string;
  usuario: string;
  nome: string;
  perfil: PerfilTipo;
  ativo: boolean;
  celular: string | null;
  equipe: Equipe | null;
  despensa: boolean;
  senhaTemporaria: boolean;
  senhaExpiraEm: Date | null;
  tentativas: number;
  bloqueadoEm: Date | null;
  ultimoAcesso: Date | null;
  criadoEm: Date;
}

export interface PedidoSenha {
  id: string;
  criadoEm: Date;
  usuarioId: string;
  nome: string;
  usuario: string;
}

export type PeriodoRelatorio = "mes" | "trimestre" | "ano";

export interface Relatorio {
  periodo: PeriodoRelatorio;
  inicio: string;
  recibos: number;
  cestas: number;
  medicacoes: number;
  ocorrencias: number;
  acolhidos_com_ocorrencia: number;
  registros: number;
  autoras: number;
  vencidos: number;
  vencendo: number;
  acolhimentos: number;
  doacoesPorItem: { descricao: string; quantidade: number }[];
  ocorrenciasPorAcolhido: { nome: string; total: number }[];
}

export type TipoRegistro = "troca" | "banho" | "mamadeira" | "medicacao" | "ronda" | "ocorrencia";

export interface Registro {
  id: string;
  tipo: TipoRegistro;
  acolhidoId?: string; // ronda pode valer para todos
  quantidade?: string; // "180 ml"
  observacao?: string;
  quando: Date;
  autora: string;
  /** Quem fez o registro (para saber se a pessoa logada pode editar). */
  autoraId?: string | null;
  editadoEm?: Date | null;
  editadoPor?: string | null;
}

/** A autora edita o próprio registro até 12 h depois; a coordenação, a qualquer momento. */
export const PRAZO_EDICAO_HORAS = 12;

export interface ItemEstoque {
  id: string;
  nome: string;
  quantidade: number;
  unidade: string;
  validade: Date | null;
  minimo: number;
  categoria: "Alimentos" | "Higiene" | "Limpeza" | "Outros";
}

export interface ItemDoado {
  descricao: string;
  quantidade: number;
  unidade: string;
}

export type Destino = "Casa" | "Bazar" | "Brechó";

export interface Doacao {
  id: string;
  numero: number;
  doador: string;
  data: Date;
  destino: Destino;
  itens: ItemDoado[];
  /** Quem emitiu o recibo (vem do login). */
  autora?: string | null;
  canceladoEm?: Date | null;
  canceladoPor?: string | null;
  motivoCancelamento?: string | null;
}

// ---------- Auditoria e configurações ----------

export type CategoriaAuditoria = "acesso" | "alteracao" | "exclusao";

export interface EventoAuditoria {
  id: string;
  quando: Date;
  usuarioId: string | null;
  nome: string | null;
  categoria: CategoriaAuditoria;
  acao: string;
  entidade: string | null;
  entidadeId: string | null;
  descricao: string;
}

export interface Configuracoes {
  nomeCasa: string;
  vagas: Record<Municipio, number>;
  turnos: { dia: string; noite: string };
  coordenacao: { telefone: string; horario: string };
}

export const CONFIG_PADRAO: Configuracoes = {
  nomeCasa: "Nossa Casa",
  vagas: VAGAS,
  turnos: { dia: "07h–19h", noite: "19h–07h" },
  coordenacao: { telefone: "(48) 3433-0000", horario: "08h às 17h" },
};

/** Campos do acolhido que a coordenação pode editar. */
export type EdicaoAcolhido = Partial<Omit<NovoAcolhido, "irmaoId">>;

