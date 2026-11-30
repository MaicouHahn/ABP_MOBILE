import { Platform } from "react-native";
import type { Registro } from "../data/tipos";

// No emulador Android, 10.0.2.2 aponta para o computador.
// No celular físico, configure EXPO_PUBLIC_API_URL com o IP do computador ou a URL do Render.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000")).replace(/\/$/, "");

type RegistroJson = Omit<Registro, "quando" | "acolhidoId" | "quantidade" | "observacao"> & {
  quando: string;
  acolhidoId: string | null;
  quantidade: string | null;
  observacao: string | null;
};

export interface Sessao {
  token: string;
  usuario: { usuario: string; nome: string };
}

/** Erro com o status HTTP, para a tela saber se foi senha errada, sessão vencida etc. */
export class ErroApi extends Error {
  status: number;
  constructor(mensagem: string, status: number) {
    super(mensagem);
    this.status = status;
  }
}

// Token do login atual. Fica só na memória: fechar o app encerra a sessão.
let tokenAtual: string | null = null;
let aoPerderSessao: (() => void) | null = null;

export function definirToken(token: string | null) {
  tokenAtual = token;
}

/** Chamado quando a API recusa o token (vencido ou inválido). */
export function quandoSessaoExpirar(callback: (() => void) | null) {
  aoPerderSessao = callback;
}

export function converterRegistro(r: RegistroJson): Registro {
  return {
    ...r,
    quando: new Date(r.quando),
    acolhidoId: r.acolhidoId ?? undefined,
    quantidade: r.quantidade ?? undefined,
    observacao: r.observacao ?? undefined,
  };
}

async function requisitar(caminho: string, body?: unknown) {
  const controle = new AbortController();
  // 60 s: o plano gratuito do Render "dorme" e pode levar ~50 s para acordar.
  const tempo = setTimeout(() => controle.abort(), 60000);
  try {
    const cabecalhos: Record<string, string> = { "Content-Type": "application/json" };
    if (tokenAtual) cabecalhos.Authorization = `Bearer ${tokenAtual}`;
    let resposta: Response;
    try {
      resposta = await fetch(API_URL + caminho, {
        method: body === undefined ? "GET" : "POST",
        headers: cabecalhos,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controle.signal,
      });
    } catch {
      throw new ErroApi("Não foi possível falar com o servidor. Verifique a internet e tente de novo.", 0);
    }
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      if (resposta.status === 401 && caminho !== "/login") aoPerderSessao?.();
      throw new ErroApi(dados.erro || "Erro ao acessar o servidor.", resposta.status);
    }
    return dados;
  } finally {
    clearTimeout(tempo);
  }
}

export async function fazerLogin(usuario: string, senha: string): Promise<Sessao> {
  return requisitar("/login", { usuario, senha });
}

export async function cadastrarUsuario(dados: {
  codigo: string;
  usuario: string;
  nome: string;
  senha: string;
}): Promise<void> {
  await requisitar("/cadastro", dados);
}

export async function listarRegistros(): Promise<Registro[]> {
  const lista: RegistroJson[] = await requisitar("/registros");
  return lista.map(converterRegistro);
}

export async function salvarRegistro(dados: Omit<Registro, "id" | "quando" | "autora">): Promise<Registro> {
  return converterRegistro(await requisitar("/registros", dados));
}
