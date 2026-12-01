import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  CONFIG_PADRAO,
  PRAZO_EDICAO_HORAS,
  type Configuracoes,
  type EdicaoAcolhido,
} from "./tipos";
import type {
  Acolhido,
  Destino,
  Doacao,
  ItemDoado,
  ItemEstoque,
  NovoAcolhido,
  PedidoSenha,
  PerfilLogado,
  Registro,
  UsuarioEquipe,
} from "./tipos";
import {
  buscarConfiguracoes,
  cadastrarAcolhido,
  cancelarRecibo as apiCancelarRecibo,
  definirToken,
  desligarAcolhido as apiDesligarAcolhido,
  editarAcolhido as apiEditarAcolhido,
  editarItemEstoque as apiEditarItemEstoque,
  editarRegistro as apiEditarRegistro,
  excluirItemEstoque as apiExcluirItemEstoque,
  excluirRegistro as apiExcluirRegistro,
  salvarConfiguracoes,
  fazerLogin,
  listarAcolhidos,
  listarDoacoes,
  listarEstoque,
  listarPedidosSenha,
  listarRegistros,
  listarUsuarios,
  quandoSessaoExpirar,
  salvarEntradaEstoque,
  salvarRecibo,
  salvarRegistro,
  trocarSenha,
} from "../services/api";

// Tudo vem da API, que guarda os dados no PostgreSQL na nuvem (Neon):
// login, acolhidos, registros do plantão, estoque e doações.

interface Dados {
  /** Quem está logado (nome, perfil, equipe, permissões). */
  usuario: PerfilLogado | null;
  /** Nome de quem está logado (atalho usado nas saudações). */
  educadora: string | null;
  /** Entrou com senha temporária: precisa passar pela tela "Crie sua senha". */
  precisaTrocarSenha: boolean;
  /** Confere usuário e senha na API. Lança erro com a mensagem se não der certo. */
  entrar: (usuario: string, senha: string) => Promise<void>;
  /** Primeiro acesso: troca a senha temporária pela senha da pessoa. */
  criarSenha: (novaSenha: string) => Promise<void>;
  sair: () => void;

  /** Só para a coordenação: equipe e pedidos de "Esqueci minha senha". */
  equipe: UsuarioEquipe[];
  pedidosSenha: PedidoSenha[];
  recarregarEquipe: () => Promise<void>;
  /** Atualiza uma pessoa na lista depois de editar na tela "Usuário". */
  atualizarNaEquipe: (u: UsuarioEquipe) => void;
  adicionarAcolhido: (a: NovoAcolhido) => Promise<Acolhido>;
  editarAcolhido: (id: string, m: EdicaoAcolhido) => Promise<Acolhido>;
  /** Tira o acolhido da lista (o histórico fica guardado). */
  desligarAcolhido: (id: string, data: Date, motivo: string) => Promise<void>;

  /** Vagas, turnos e contato da coordenação. */
  config: Configuracoes;
  atualizarConfig: (m: Partial<Configuracoes>) => Promise<void>;

  /** A autora pode mexer no registro por 12 h; a coordenação, sempre. */
  podeEditarRegistro: (r: Registro) => boolean;
  editarRegistro: (id: string, m: { observacao?: string; quantidade?: string }) => Promise<void>;
  excluirRegistro: (id: string, motivo: string) => Promise<void>;

  editarItemEstoque: (id: string, m: Parameters<typeof apiEditarItemEstoque>[1]) => Promise<void>;
  excluirItemEstoque: (id: string, motivo?: string) => Promise<void>;
  cancelarRecibo: (id: string, motivo: string) => Promise<void>;

  acolhidos: Acolhido[];
  buscarAcolhido: (id?: string) => Acolhido | undefined;

  registros: Registro[];
  adicionarRegistro: (
    r: Omit<Registro, "id" | "quando" | "autora">
  ) => Promise<void>;

  estoque: ItemEstoque[];
  /** Soma ao item de mesmo nome ou cria um novo. Lança erro se a API recusar. */
  registrarEntrada: (e: {
    nome: string;
    quantidade: number;
    validade: Date | null;
  }) => Promise<void>;

  doacoes: Doacao[];
  /** Emite o recibo na API (número sequencial). Lança erro se a API recusar. */
  emitirRecibo: (d: {
    doador: string;
    data: Date;
    destino: Destino;
    itens: ItemDoado[];
  }) => Promise<Doacao>;
}

const DadosContext = createContext<Dados | undefined>(undefined);

export function DadosProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [usuario, setUsuario] = useState<PerfilLogado | null>(null);
  const [precisaTrocarSenha, setPrecisaTrocarSenha] = useState(false);
  // Senha usada no login, guardada só na memória até a troca da senha temporária.
  const senhaTemporaria = useRef<string | null>(null);
  const [equipe, setEquipe] = useState<UsuarioEquipe[]>([]);
  const [pedidosSenha, setPedidosSenha] = useState<PedidoSenha[]>([]);
  const [config, setConfig] = useState<Configuracoes>(CONFIG_PADRAO);
  const educadora = usuario?.nome ?? null;
  const coordenacao = usuario?.perfil === "coordenacao";
  const [acolhidos, setAcolhidos] = useState<Acolhido[]>([]);
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [estoque, setEstoque] = useState<ItemEstoque[]>([]);
  const [doacoes, setDoacoes] = useState<Doacao[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erroCarga, setErroCarga] = useState(false);

  const recarregarEquipe = useCallback(async () => {
    const [u, p] = await Promise.all([listarUsuarios(), listarPedidosSenha()]);
    setEquipe(u);
    setPedidosSenha(p);
  }, []);

  /** Busca tudo de uma vez depois do login. */
  const carregarTudo = useCallback(async () => {
    setCarregando(true);
    setErroCarga(false);

    try {
      const [a, r, e, d, c] = await Promise.all([
        listarAcolhidos(),
        listarRegistros(),
        listarEstoque(),
        listarDoacoes(),
        buscarConfiguracoes(),
        coordenacao ? recarregarEquipe() : Promise.resolve(),
      ]);
      setConfig(c);
      setAcolhidos(a);
      setRegistros(r);
      setEstoque(e);
      setDoacoes(d);
    } catch (erro) {
      console.error("Erro ao carregar os dados:", erro);
      setErroCarga(true);
    } finally {
      setCarregando(false);
    }
  }, [coordenacao, recarregarEquipe]);

  const sair = useCallback(() => {
    definirToken(null);
    setUsuario(null);
    setPrecisaTrocarSenha(false);
    senhaTemporaria.current = null;
    setEquipe([]);
    setPedidosSenha([]);
    // Ao sair, nada fica na memória do aparelho.
    setAcolhidos([]);
    setRegistros([]);
    setEstoque([]);
    setDoacoes([]);
    setErroCarga(false);
  }, []);

  // Se o token vencer (12 h) ou for recusado, volta para a tela de login.
  useEffect(() => {
    quandoSessaoExpirar(sair);
    return () => quandoSessaoExpirar(null);
  }, [sair]);

  // Os dados só são buscados depois do login (e depois de criar a senha, no primeiro acesso).
  useEffect(() => {
    if (usuario && !precisaTrocarSenha) void carregarTudo();
  }, [usuario, precisaTrocarSenha, carregarTudo]);

  const valor = useMemo<Dados>(
    () => ({
      usuario,
      educadora,
      precisaTrocarSenha,

      entrar: async (login, senha) => {
        const sessao = await fazerLogin(login.trim(), senha);
        definirToken(sessao.token);
        if (sessao.precisaTrocarSenha) {
          senhaTemporaria.current = senha;
          setPrecisaTrocarSenha(true);
        } else {
          setCarregando(true); // já entra mostrando "Carregando…"
        }
        setUsuario(sessao.usuario);
      },

      criarSenha: async (novaSenha) => {
        await trocarSenha(senhaTemporaria.current ?? "", novaSenha);
        senhaTemporaria.current = null;
        setCarregando(true);
        setPrecisaTrocarSenha(false);
      },

      sair,

      equipe,
      pedidosSenha,
      recarregarEquipe,
      atualizarNaEquipe: (u) => setEquipe((atual) => atual.map((x) => (x.id === u.id ? u : x))),

      editarAcolhido: async (id, m) => {
        const novo = await apiEditarAcolhido(id, m);
        setAcolhidos((atual) => atual.map((x) => (x.id === id ? novo : x)));
        return novo;
      },

      desligarAcolhido: async (id, data, motivo) => {
        await apiDesligarAcolhido(id, data, motivo);
        setAcolhidos((atual) => atual.filter((x) => x.id !== id));
      },

      config,
      atualizarConfig: async (m) => setConfig(await salvarConfiguracoes(m)),

      podeEditarRegistro: (r) => {
        if (!usuario) return false;
        if (usuario.perfil === "coordenacao") return true;
        const minha = r.autoraId ? r.autoraId === usuario.id : r.autora === usuario.nome;
        return minha && Date.now() - r.quando.getTime() <= PRAZO_EDICAO_HORAS * 60 * 60 * 1000;
      },

      editarRegistro: async (id, m) => {
        const novo = await apiEditarRegistro(id, m);
        setRegistros((atual) => atual.map((x) => (x.id === id ? novo : x)));
      },

      excluirRegistro: async (id, motivo) => {
        await apiExcluirRegistro(id, motivo);
        setRegistros((atual) => atual.filter((x) => x.id !== id));
      },

      editarItemEstoque: async (id, m) => {
        const item = await apiEditarItemEstoque(id, m);
        setEstoque((atual) =>
          atual.map((x) => (x.id === id ? item : x)).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR")));
      },

      excluirItemEstoque: async (id, motivo) => {
        await apiExcluirItemEstoque(id, motivo);
        setEstoque((atual) => atual.filter((x) => x.id !== id));
      },

      cancelarRecibo: async (id, motivo) => {
        const recibo = await apiCancelarRecibo(id, motivo);
        setDoacoes((atual) => atual.map((x) => (x.id === id ? recibo : x)));
      },

      adicionarAcolhido: async (a) => {
        const novo = await cadastrarAcolhido(a);
        // O irmão também ganhou o vínculo: recarrega a lista para mostrar a etiqueta.
        setAcolhidos(a.irmaoId ? await listarAcolhidos() : (atual) => [...atual, novo]);
        return novo;
      },

      acolhidos,

      buscarAcolhido: (id) => acolhidos.find((a) => a.id === id),

      registros,

      adicionarRegistro: async (r) => {
        // A autora é definida pela API a partir do login.
        const salvo = await salvarRegistro(r);
        setRegistros((atual) => [salvo, ...atual]);
      },

      estoque,

      registrarEntrada: async (e) => {
        const item = await salvarEntradaEstoque({ ...e, nome: e.nome.trim() });
        setEstoque((atual) => {
          const semEle = atual.filter((i) => i.id !== item.id);
          return [...semEle, item].sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
        });
      },

      doacoes,

      emitirRecibo: async (d) => {
        const recibo = await salvarRecibo(d);
        setDoacoes((atual) => [recibo, ...atual]);
        return recibo;
      },
    }),
    [usuario, educadora, precisaTrocarSenha, sair, equipe, pedidosSenha, recarregarEquipe,
      acolhidos, registros, estoque, doacoes, config]
  );

  if (usuario && !precisaTrocarSenha && (carregando || erroCarga)) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          padding: 24,
          gap: 16,
        }}
      >
        {carregando ? (
          <>
            <ActivityIndicator size="large" />
            <Text>Carregando dados do plantão…</Text>
            <Text style={{ textAlign: "center", fontSize: 13, opacity: 0.7 }}>
              Na primeira abertura o servidor pode levar até 1 minuto para acordar.
            </Text>
          </>
        ) : (
          <>
            <Text style={{ textAlign: "center" }}>
              Não foi possível carregar os dados. Verifique
              a conexão e se o servidor está ligado.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => void carregarTudo()}
              style={{ padding: 16 }}
            >
              <Text>Tentar novamente</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={sair}
              style={{ padding: 8 }}
            >
              <Text>Sair</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  return (
    <DadosContext.Provider value={valor}>
      {children}
    </DadosContext.Provider>
  );
}

export function useDados() {
  const ctx = useContext(DadosContext);

  if (!ctx) {
    throw new Error(
      "useDados deve ser usado dentro de <DadosProvider>"
    );
  }

  return ctx;
}
