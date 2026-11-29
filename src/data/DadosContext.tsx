import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  acolhidosIniciais,
  doacoesIniciais,
  estoqueInicial,
} from "./exemplos";
import type {
  Acolhido,
  Doacao,
  ItemEstoque,
  Registro,
} from "./tipos";
import {
  definirToken,
  fazerLogin,
  listarRegistros,
  quandoSessaoExpirar,
  salvarRegistro,
} from "../services/registrosApi";

// Login e registros passam pela API, que usa PostgreSQL na nuvem (Neon).
// Acolhidos, estoque e doações ainda usam os exemplos em memória.

interface Dados {
  educadora: string | null;
  /** Confere usuário e senha na API. Lança erro com a mensagem se não der certo. */
  entrar: (usuario: string, senha: string) => Promise<void>;
  sair: () => void;

  acolhidos: Acolhido[];
  buscarAcolhido: (id?: string) => Acolhido | undefined;

  registros: Registro[];
  adicionarRegistro: (
    r: Omit<Registro, "id" | "quando" | "autora">
  ) => Promise<void>;

  estoque: ItemEstoque[];
  registrarEntrada: (e: {
    nome: string;
    quantidade: number;
    validade: Date | null;
  }) => void;

  doacoes: Doacao[];
  emitirRecibo: (d: Omit<Doacao, "id" | "numero">) => Doacao;
}

const DadosContext = createContext<Dados | undefined>(undefined);

let sequencia = 100;

const novoId = (prefixo: string) => `${prefixo}${++sequencia}`;

export function DadosProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [educadora, setEducadora] = useState<string | null>(null);
  const [acolhidos] = useState(acolhidosIniciais);
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [estoque, setEstoque] = useState(estoqueInicial);
  const [doacoes, setDoacoes] = useState(doacoesIniciais);
  const [carregando, setCarregando] = useState(false);
  const [erroCarga, setErroCarga] = useState(false);

  const carregarRegistros = useCallback(async () => {
    setCarregando(true);
    setErroCarga(false);

    try {
      const lista = await listarRegistros();
      setRegistros(lista);
    } catch (erro) {
      console.error("Erro ao carregar registros:", erro);
      setErroCarga(true);
    } finally {
      setCarregando(false);
    }
  }, []);

  const sair = useCallback(() => {
    definirToken(null);
    setEducadora(null);
    setRegistros([]);
    setErroCarga(false);
  }, []);

  // Se o token vencer (12 h) ou for recusado, volta para a tela de login.
  useEffect(() => {
    quandoSessaoExpirar(sair);
    return () => quandoSessaoExpirar(null);
  }, [sair]);

  // Os registros só são buscados depois do login.
  useEffect(() => {
    if (educadora) void carregarRegistros();
  }, [educadora, carregarRegistros]);

  const valor = useMemo<Dados>(
    () => ({
      educadora,

      entrar: async (usuario, senha) => {
        const sessao = await fazerLogin(usuario.trim(), senha);
        definirToken(sessao.token);
        setCarregando(true); // já entra mostrando "Carregando registros…"
        setEducadora(sessao.usuario.nome);
      },

      sair,

      acolhidos,

      buscarAcolhido: (id) => {
        return acolhidos.find((a) => a.id === id);
      },

      registros,

      adicionarRegistro: async (r) => {
        // A autora é definida pela API a partir do login.
        const salvo = await salvarRegistro(r);

        setRegistros((atual) => [salvo, ...atual]);
      },

      estoque,

      registrarEntrada: ({ nome, quantidade, validade }) => {
        setEstoque((atual) => {
          const existente = atual.find(
            (i) =>
              i.nome.toLowerCase() === nome.trim().toLowerCase()
          );

          if (existente) {
            return atual.map((i) =>
              i.id === existente.id
                ? {
                    ...i,
                    quantidade: i.quantidade + quantidade,
                    validade: validade ?? i.validade,
                  }
                : i
            );
          }

          return [
            ...atual,
            {
              id: novoId("e"),
              nome: nome.trim(),
              quantidade,
              unidade: "un",
              validade,
              minimo: 0,
              categoria: "Outros",
            },
          ];
        });
      },

      doacoes,

      emitirRecibo: (d) => {
        const recibo: Doacao = {
          ...d,
          id: novoId("d"),
          numero:
            doacoes.reduce(
              (max, x) => Math.max(max, x.numero),
              0
            ) + 1,
        };

        setDoacoes((atual) => [recibo, ...atual]);

        return recibo;
      },
    }),
    [educadora, sair, acolhidos, registros, estoque, doacoes]
  );

  if (educadora && (carregando || erroCarga)) {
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
            <Text>Carregando registros…</Text>
            <Text style={{ textAlign: "center", fontSize: 13, opacity: 0.7 }}>
              Na primeira abertura o servidor pode levar até 1 minuto para acordar.
            </Text>
          </>
        ) : (
          <>
            <Text style={{ textAlign: "center" }}>
              Não foi possível carregar os registros. Verifique
              a conexão e se o servidor está ligado.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => void carregarRegistros()}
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