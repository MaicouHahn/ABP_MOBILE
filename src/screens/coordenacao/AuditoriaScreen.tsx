import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Tela } from "../../components/Tela";
import { Busca, Cabecalho, CaixaIcone, Card, Chip, LinhaRolavel, Vazio, type IconeFeather } from "../../components/ui";
import type { CategoriaAuditoria, EventoAuditoria } from "../../data/tipos";
import { listarAuditoria } from "../../services/api";
import type { TelaRaizProps } from "../../navigation/tipos";
import { colors, fonts, tons, type Tom } from "../../theme";
import { hora, mesmoDia } from "../../utils/datas";

const FILTROS: { rotulo: string; categoria?: CategoriaAuditoria }[] = [
  { rotulo: "Todos" },
  { rotulo: "Acessos", categoria: "acesso" },
  { rotulo: "Alterações", categoria: "alteracao" },
  { rotulo: "Exclusões", categoria: "exclusao" },
];

const ICONES: Record<string, IconeFeather> = {
  entrou: "log-in",
  senha_errada: "x-circle",
  bloqueado: "lock",
  pediu_senha: "help-circle",
  trocou_senha: "key",
  senha_temporaria: "key",
  encerrou_sessoes: "log-out",
  viu: "eye",
  criou: "plus-circle",
  editou: "edit-2",
  excluiu: "trash-2",
  desligou: "user-x",
  cancelou: "x-square",
  configuracoes: "sliders",
};

const TOM: Record<CategoriaAuditoria, Tom> = { acesso: tons.azul, alteracao: tons.verde, exclusao: tons.vermelho };

/** "Hoje", "Ontem" ou "29/11/2026". */
function rotuloDia(d: Date) {
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  if (mesmoDia(d, hoje)) return "Hoje";
  if (mesmoDia(d, ontem)) return "Ontem";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** Auditoria de acessos: quem entrou, quem viu cada prontuário e quem alterou ou excluiu cada dado. */
export function AuditoriaScreen({ route }: TelaRaizProps<"Auditoria">) {
  const entidade = route.params?.entidade;
  const entidadeId = route.params?.entidadeId;
  const [filtro, setFiltro] = useState(0);
  const [busca, setBusca] = useState("");
  const [buscaAtiva, setBuscaAtiva] = useState("");
  const [eventos, setEventos] = useState<EventoAuditoria[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [temMais, setTemMais] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Espera a pessoa parar de digitar antes de buscar.
  useEffect(() => {
    const t = setTimeout(() => setBuscaAtiva(busca), 400);
    return () => clearTimeout(t);
  }, [busca]);

  const carregar = useCallback(
    async (antes?: Date) => {
      setCarregando(true);
      setErro(null);
      try {
        const lista = await listarAuditoria({
          categoria: FILTROS[filtro].categoria, busca: buscaAtiva, antes, entidade, entidadeId,
        });
        setEventos((atual) => (antes ? [...atual, ...lista] : lista));
        setTemMais(lista.length === 50);
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não foi possível carregar a auditoria.");
      } finally {
        setCarregando(false);
      }
    },
    [filtro, buscaAtiva, entidade, entidadeId],
  );

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // Agrupa por dia, do mais recente para o mais antigo.
  const grupos: { dia: string; itens: EventoAuditoria[] }[] = [];
  for (const e of eventos) {
    const dia = rotuloDia(e.quando);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.dia === dia) ultimo.itens.push(e);
    else grupos.push({ dia, itens: [e] });
  }

  return (
    <Tela>
      <Cabecalho
        titulo={entidadeId ? "Histórico" : "Auditoria de acessos"}
        subtitulo={route.params?.titulo ?? "Quem entrou, viu e alterou cada dado"}
      />
      <Busca valor={busca} onChange={setBusca} placeholder="Buscar pessoa ou ação…" />
      <LinhaRolavel>
        {FILTROS.map((f, i) => (
          <Chip key={f.rotulo} texto={f.rotulo} ativo={filtro === i} onPress={() => setFiltro(i)} />
        ))}
      </LinhaRolavel>

      {erro && <Text style={styles.erro}>{erro}</Text>}
      {!carregando && eventos.length === 0 && !erro && <Vazio texto="Nenhum evento encontrado." />}

      {grupos.map((g) => (
        <View key={g.dia} style={{ gap: 8 }}>
          <Text style={styles.dia}>{g.dia}</Text>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {g.itens.map((e, i) => (
              <View key={e.id} style={[styles.linha, i < g.itens.length - 1 && styles.borda]}>
                <CaixaIcone icone={ICONES[e.acao] ?? "activity"} tom={TOM[e.categoria]} tamanho={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.linhaEntre}>
                    <Text style={styles.nome} numberOfLines={1}>{e.nome ?? "Sistema"}</Text>
                    <Text style={styles.hora}>{hora(e.quando)}</Text>
                  </View>
                  <Text style={styles.descricao}>{e.descricao}</Text>
                </View>
              </View>
            ))}
          </Card>
        </View>
      ))}

      {carregando && <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />}
      {!carregando && temMais && (
        <Pressable
          onPress={() => void carregar(eventos[eventos.length - 1]?.quando)}
          style={styles.mais}
          accessibilityRole="button"
        >
          <Text style={styles.maisTexto}>Carregar mais</Text>
        </Pressable>
      )}
      <Text style={styles.nota}>
        A auditoria guarda entradas no app, prontuários abertos e toda alteração ou exclusão, com nome e horário. Não dá para apagar.
      </Text>
    </Tela>
  );
}

const styles = StyleSheet.create({
  erro: { fontFamily: fonts.semibold, fontSize: 14, color: colors.danger },
  dia: { fontFamily: fonts.semibold, fontSize: 14, color: colors.muted, marginTop: 4 },
  linha: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 12 },
  borda: { borderBottomWidth: 1, borderBottomColor: colors.border },
  linhaEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nome: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  hora: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  descricao: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  mais: { alignSelf: "center", paddingVertical: 10, paddingHorizontal: 20 },
  maisTexto: { fontFamily: fonts.semibold, fontSize: 15, color: colors.primary },
  nota: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, textAlign: "center" },
});
