import type { NavigatorScreenParams } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { TipoRegistro } from "../data/tipos";

export type AbasParamList = {
  /** Educadora/supervisora: Início. Coordenação: Painel. */
  Inicio: undefined;
  Painel: undefined;
  Gestao: undefined;
  Acolhidos: undefined;
  Plantao: undefined;
  Estoque: { filtro?: "Vencendo" | "Em falta" } | undefined;
  Doacoes: undefined;
};

export type RaizParamList = {
  Login: undefined;
  EsqueciSenha: { usuario?: string } | undefined;
  PrimeiroAcesso: undefined;
  Equipe: undefined;
  Usuario: { id: string };
  NovoUsuario: undefined;
  /** Sem parâmetro: cadastro novo. Com acolhidoId: edição pela coordenação. */
  CadastrarAcolhido: { acolhidoId?: string } | undefined;
  Relatorios: undefined;
  /** Sem parâmetros: tudo. Com entidade/entidadeId: histórico de um acolhido. */
  Auditoria: { entidade?: string; entidadeId?: string; titulo?: string } | undefined;
  Configuracoes: undefined;
  Abas: NavigatorScreenParams<AbasParamList>;
  Prontuario: { acolhidoId: string };
  RegistroRapido: { acolhidoId?: string; tipo?: TipoRegistro } | undefined;
  NovaEntrada: undefined;
};

export type TelaRaizProps<T extends keyof RaizParamList> = NativeStackScreenProps<RaizParamList, T>;

export type TelaAbaProps<T extends keyof AbasParamList> = CompositeScreenProps<
  BottomTabScreenProps<AbasParamList, T>,
  NativeStackScreenProps<RaizParamList>
>;
