import { Platform } from "react-native";
import { tons, type Tom } from "../theme";
import { lerDataISO, paraDataISO } from "../utils/datas";
import type {
  Acolhido, CategoriaAuditoria, Configuracoes, Destino, Doacao, EdicaoAcolhido, EventoAuditoria, ItemDoado, ItemEstoque,
  NovoAcolhido, PedidoSenha, PerfilLogado, PeriodoRelatorio, Registro, Relatorio, UsuarioEquipe,
} from "../data/tipos";

// No emulador Android, 10.0.2.2 aponta para o computador.
// No celular físico, configure EXPO_PUBLIC_API_URL com o IP do computador ou a URL do Render.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000")).replace(/\/$/, "");

type RegistroJson = Omit<Registro, "quando" | "acolhidoId" | "quantidade" | "observacao" | "editadoEm"> & {
  quando: string;
  editadoEm?: string | null;
  acolhidoId: string | null;
  quantidade: string | null;
  observacao: string | null;
};

export interface Sessao {
  token: string;
  usuario: PerfilLogado;
  /** Entrou com senha temporária: precisa criar a própria senha (tela "Crie sua senha"). */
  precisaTrocarSenha: boolean;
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
    editadoEm: r.editadoEm ? new Date(r.editadoEm) : null,
    acolhidoId: r.acolhidoId ?? undefined,
    quantidade: r.quantidade ?? undefined,
    observacao: r.observacao ?? undefined,
  };
}

// ---------- Conversões: o que a API manda → o que as telas usam ----------

type NomeTom = keyof typeof tons;
const tomPorNome = (nome: string): Tom => tons[nome as NomeTom] ?? tons.verde;

interface AcolhidoJson extends Omit<Acolhido,
  "tom" | "etiquetas" | "acolhidoEm" | "alergia" | "escola" | "nascimento" | "apelido" | "sexo" | "encaminhadoPor"
  | "processo" | "estagio" | "irmaoId" | "cartaoSus" | "ubs"> {
  tom: string;
  etiquetas: { texto: string; tom: string }[];
  acolhidoEm: string;
  alergia: string | null;
  escola: string | null;
  nascimento: string | null;
  apelido: string | null;
  sexo: "F" | "M" | null;
  encaminhadoPor: string | null;
  processo: string | null;
  estagio: Acolhido["estagio"] | null;
  irmaoId: string | null;
  cartaoSus: string | null;
  ubs: string | null;
}

function converterAcolhido(a: AcolhidoJson): Acolhido {
  return {
    ...a,
    tom: tomPorNome(a.tom),
    etiquetas: a.etiquetas.map((e) => ({ texto: e.texto, tom: tomPorNome(e.tom) })),
    acolhidoEm: lerDataISO(a.acolhidoEm),
    alergia: a.alergia ?? undefined,
    escola: a.escola ?? undefined,
    nascimento: a.nascimento ? lerDataISO(a.nascimento) : undefined,
    apelido: a.apelido ?? undefined,
    sexo: a.sexo ?? undefined,
    encaminhadoPor: a.encaminhadoPor ?? undefined,
    processo: a.processo ?? undefined,
    estagio: a.estagio ?? undefined,
    irmaoId: a.irmaoId ?? undefined,
    cartaoSus: a.cartaoSus ?? undefined,
    ubs: a.ubs ?? undefined,
  };
}

type ItemEstoqueJson = Omit<ItemEstoque, "validade"> & { validade: string | null };

function converterItemEstoque(i: ItemEstoqueJson): ItemEstoque {
  return { ...i, validade: i.validade ? lerDataISO(i.validade) : null };
}

type DoacaoJson = Omit<Doacao, "data" | "canceladoEm"> & { data: string; canceladoEm?: string | null };

function converterDoacao(d: DoacaoJson): Doacao {
  return { ...d, data: lerDataISO(d.data), canceladoEm: d.canceladoEm ? new Date(d.canceladoEm) : null };
}

async function requisitar(caminho: string, body?: unknown, metodo?: "GET" | "POST" | "PATCH" | "DELETE") {
  const controle = new AbortController();
  // 60 s: o plano gratuito do Render "dorme" e pode levar ~50 s para acordar.
  const tempo = setTimeout(() => controle.abort(), 60000);
  try {
    const cabecalhos: Record<string, string> = { "Content-Type": "application/json" };
    if (tokenAtual) cabecalhos.Authorization = `Bearer ${tokenAtual}`;
    let resposta: Response;
    try {
      resposta = await fetch(API_URL + caminho, {
        method: metodo ?? (body === undefined ? "GET" : "POST"),
        headers: cabecalhos,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controle.signal,
      });
    } catch {
      throw new ErroApi("Não foi possível falar com o servidor. Verifique a internet e tente de novo.", 0);
    }
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      if (resposta.status === 401 && caminho !== "/login" && caminho !== "/eu/senha") aoPerderSessao?.();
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

export async function listarRegistros(): Promise<Registro[]> {
  const lista: RegistroJson[] = await requisitar("/registros");
  return lista.map(converterRegistro);
}

export async function salvarRegistro(dados: Omit<Registro, "id" | "quando" | "autora">): Promise<Registro> {
  return converterRegistro(await requisitar("/registros", dados));
}

export async function listarAcolhidos(): Promise<Acolhido[]> {
  const lista: AcolhidoJson[] = await requisitar("/acolhidos");
  return lista.map(converterAcolhido);
}

export async function listarEstoque(): Promise<ItemEstoque[]> {
  const lista: ItemEstoqueJson[] = await requisitar("/estoque");
  return lista.map(converterItemEstoque);
}

/** Soma ao item com o mesmo nome ou cria um novo. Devolve o item como ficou no banco. */
export async function salvarEntradaEstoque(e: { nome: string; quantidade: number; validade: Date | null }): Promise<ItemEstoque> {
  return converterItemEstoque(await requisitar("/estoque/entradas", {
    nome: e.nome,
    quantidade: e.quantidade,
    validade: e.validade ? paraDataISO(e.validade) : null,
  }));
}

export async function listarDoacoes(): Promise<Doacao[]> {
  const lista: DoacaoJson[] = await requisitar("/doacoes");
  return lista.map(converterDoacao);
}

/** Emite o recibo. O número e a autora são definidos pela API. */
export async function salvarRecibo(d: { doador: string; data: Date; destino: Destino; itens: ItemDoado[] }): Promise<Doacao> {
  return converterDoacao(await requisitar("/doacoes", { ...d, data: paraDataISO(d.data) }));
}

// ---------- Acesso ----------

/** Tela "Crie sua senha" (primeiro acesso) e troca de senha. */
export async function trocarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
  await requisitar("/eu/senha", { senhaAtual, novaSenha });
}

/** Tela "Esqueci minha senha": avisa a coordenação. Devolve o horário do pedido. */
export async function pedirNovaSenha(usuario: string): Promise<Date> {
  const r: { enviadoEm: string } = await requisitar("/senha/pedido", { usuario });
  return new Date(r.enviadoEm);
}

// ---------- Equipe e acessos (coordenação) ----------

type UsuarioJson = Omit<UsuarioEquipe, "senhaExpiraEm" | "bloqueadoEm" | "ultimoAcesso" | "criadoEm"> & {
  senhaExpiraEm: string | null;
  bloqueadoEm: string | null;
  ultimoAcesso: string | null;
  criadoEm: string;
};

const dataOuNull = (t: string | null) => (t ? new Date(t) : null);

function converterUsuario(u: UsuarioJson): UsuarioEquipe {
  return {
    ...u,
    senhaExpiraEm: dataOuNull(u.senhaExpiraEm),
    bloqueadoEm: dataOuNull(u.bloqueadoEm),
    ultimoAcesso: dataOuNull(u.ultimoAcesso),
    criadoEm: new Date(u.criadoEm),
  };
}

export async function listarUsuarios(): Promise<UsuarioEquipe[]> {
  const lista: UsuarioJson[] = await requisitar("/usuarios");
  return lista.map(converterUsuario);
}

export interface SenhaGerada {
  usuario: UsuarioEquipe;
  senhaTemporaria: string;
  expiraEm: Date;
}

function converterSenhaGerada(r: { usuario: UsuarioJson; senhaTemporaria: string; expiraEm: string }): SenhaGerada {
  return { usuario: converterUsuario(r.usuario), senhaTemporaria: r.senhaTemporaria, expiraEm: new Date(r.expiraEm) };
}

/** Cria o usuário já com uma senha temporária (mostrada uma única vez). */
export async function criarUsuario(dados: Pick<UsuarioEquipe, "nome" | "usuario" | "perfil" | "equipe" | "despensa"> & { celular?: string }): Promise<SenhaGerada> {
  return converterSenhaGerada(await requisitar("/usuarios", dados));
}

export async function alterarUsuario(
  id: string,
  mudancas: Partial<Pick<UsuarioEquipe, "nome" | "celular" | "perfil" | "equipe" | "despensa" | "ativo">>,
): Promise<UsuarioEquipe> {
  return converterUsuario(await requisitar(`/usuarios/${id}`, mudancas, "PATCH"));
}

/** Gera senha temporária, desbloqueia a conta e desconecta os celulares da pessoa. */
export async function gerarSenhaTemporaria(id: string): Promise<SenhaGerada> {
  return converterSenhaGerada(await requisitar(`/usuarios/${id}/senha-temporaria`, {}));
}

export async function encerrarSessoes(id: string): Promise<UsuarioEquipe> {
  return converterUsuario(await requisitar(`/usuarios/${id}/encerrar-sessoes`, {}));
}

export async function listarPedidosSenha(): Promise<PedidoSenha[]> {
  const lista: (Omit<PedidoSenha, "criadoEm"> & { criadoEm: string })[] = await requisitar("/pedidos-senha");
  return lista.map((p) => ({ ...p, criadoEm: new Date(p.criadoEm) }));
}

// ---------- Acolhidos e relatórios (coordenação) ----------

export async function cadastrarAcolhido(a: NovoAcolhido): Promise<Acolhido> {
  return converterAcolhido(await requisitar("/acolhidos", {
    ...a,
    nascimento: paraDataISO(a.nascimento),
    acolhidoEm: paraDataISO(a.acolhidoEm),
  }));
}

export async function buscarRelatorio(periodo: PeriodoRelatorio): Promise<Relatorio> {
  return requisitar(`/relatorios?periodo=${periodo}`);
}

// ---------- Editar e excluir ----------

export async function editarRegistro(id: string, mudancas: { observacao?: string; quantidade?: string }): Promise<Registro> {
  return converterRegistro(await requisitar(`/registros/${id}`, mudancas, "PATCH"));
}

/** Não apaga do banco: marca como excluído, com motivo (fica na auditoria). */
export async function excluirRegistro(id: string, motivo: string): Promise<void> {
  await requisitar(`/registros/${id}`, { motivo }, "DELETE");
}

export async function editarAcolhido(id: string, mudancas: EdicaoAcolhido): Promise<Acolhido> {
  const corpo: Record<string, unknown> = { ...mudancas };
  if (mudancas.nascimento) corpo.nascimento = paraDataISO(mudancas.nascimento);
  if (mudancas.acolhidoEm) corpo.acolhidoEm = paraDataISO(mudancas.acolhidoEm);
  return converterAcolhido(await requisitar(`/acolhidos/${id}`, corpo, "PATCH"));
}

export async function desligarAcolhido(id: string, data: Date, motivo: string): Promise<void> {
  await requisitar(`/acolhidos/${id}/desligar`, { data: paraDataISO(data), motivo });
}

/** Avisa a API que o prontuário foi aberto (vai para a auditoria). Falhas são ignoradas. */
export async function marcarProntuarioVisto(id: string): Promise<void> {
  await requisitar(`/acolhidos/${id}/visto`, {}).catch(() => undefined);
}

export async function editarItemEstoque(
  id: string,
  mudancas: Partial<Pick<ItemEstoque, "nome" | "quantidade" | "unidade" | "minimo" | "categoria">> & { validade?: Date | null },
): Promise<ItemEstoque> {
  const corpo: Record<string, unknown> = { ...mudancas };
  if (mudancas.validade !== undefined) corpo.validade = mudancas.validade ? paraDataISO(mudancas.validade) : null;
  return converterItemEstoque(await requisitar(`/estoque/${id}`, corpo, "PATCH"));
}

export async function excluirItemEstoque(id: string, motivo?: string): Promise<void> {
  await requisitar(`/estoque/${id}`, { motivo }, "DELETE");
}

export async function cancelarRecibo(id: string, motivo: string): Promise<Doacao> {
  return converterDoacao(await requisitar(`/doacoes/${id}/cancelar`, { motivo }));
}

// ---------- Auditoria e configurações ----------

export async function listarAuditoria(filtros: {
  categoria?: CategoriaAuditoria;
  busca?: string;
  antes?: Date;
  entidade?: string;
  entidadeId?: string;
}): Promise<EventoAuditoria[]> {
  const q = new URLSearchParams();
  if (filtros.categoria) q.set("categoria", filtros.categoria);
  if (filtros.busca?.trim()) q.set("busca", filtros.busca.trim());
  if (filtros.antes) q.set("antes", filtros.antes.toISOString());
  if (filtros.entidade) q.set("entidade", filtros.entidade);
  if (filtros.entidadeId) q.set("entidadeId", filtros.entidadeId);
  const lista: (Omit<EventoAuditoria, "quando"> & { quando: string })[] = await requisitar(`/auditoria?${q.toString()}`);
  return lista.map((e) => ({ ...e, quando: new Date(e.quando) }));
}

export async function buscarConfiguracoes(): Promise<Configuracoes> {
  return requisitar("/configuracoes");
}

export async function salvarConfiguracoes(mudancas: Partial<Configuracoes>): Promise<Configuracoes> {
  return requisitar("/configuracoes", mudancas, "PATCH");
}

/** Sem login: telefone e horário da coordenação (tela "Esqueci minha senha"). */
export async function buscarConfigPublica(): Promise<Pick<Configuracoes, "nomeCasa" | "coordenacao">> {
  return requisitar("/config/publica");
}

