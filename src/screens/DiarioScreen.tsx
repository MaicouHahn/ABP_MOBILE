import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../components/Tela";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { PainelMotivo } from "../components/PainelMotivo";
import {
  Busca, CaixaIcone, Card, Chip, Fab, LinhaRolavel, PainelInferior, Subtitulo, Titulo, Vazio,
} from "../components/ui";
import { useDados } from "../data/DadosContext";
import { PRAZO_EDICAO_HORAS, type Registro, type TipoRegistro } from "../data/tipos";
import { TIPOS_REGISTRO } from "../data/tiposRegistro";
import type { TelaAbaProps } from "../navigation/tipos";
import { colors, fonts } from "../theme";
import { diaMesCurto, hora, mesmoDia, plantaoAtual, somarDias } from "../utils/datas";

const FILTROS: { rotulo: string; tipo?: TipoRegistro }[] = [
  { rotulo: "Todos" },
  { rotulo: "Rondas", tipo: "ronda" },
  { rotulo: "Mamadeira", tipo: "mamadeira" },
  { rotulo: "Troca", tipo: "troca" },
  { rotulo: "Banho", tipo: "banho" },
  { rotulo: "Medicação", tipo: "medicacao" },
  { rotulo: "Ocorrências", tipo: "ocorrencia" },
];

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function DiarioScreen({ navigation }: TelaAbaProps<"Plantao">) {
  const { registros, buscarAcolhido, podeEditarRegistro, editarRegistro, excluirRegistro, usuario } = useDados();
  const [aberto, setAberto] = useState<Registro | null>(null);
  const [observacao, setObservacao] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [paraExcluir, setParaExcluir] = useState<Registro | null>(null);

  function abrir(r: Registro) {
    setAberto(r);
    setObservacao(r.observacao ?? "");
    setQuantidade(r.quantidade ?? "");
    setErro(null);
  }

  async function salvar() {
    if (!aberto) return;
    setSalvando(true);
    setErro(null);
    try {
      await editarRegistro(aberto.id, { observacao, quantidade });
      setAberto(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }
  const [dia, setDia] = useState(new Date());
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState(0);

  const ehHoje = mesmoDia(dia, new Date());

  const lista = useMemo(() => {
    const tipo = FILTROS[filtro].tipo;
    const termo = normalizar(busca);
    return registros
      .filter((r) => mesmoDia(r.quando, dia))
      .filter((r) => !tipo || r.tipo === tipo)
      .filter((r) => {
        if (!termo) return true;
        const texto = [
          TIPOS_REGISTRO[r.tipo].rotulo,
          buscarAcolhido(r.acolhidoId)?.nome ?? "",
          r.autora,
          r.observacao ?? "",
        ].join(" ");
        return normalizar(texto).includes(termo);
      })
      .sort((a, b) => a.quando.getTime() - b.quando.getTime());
  }, [registros, dia, filtro, busca, buscarAcolhido]);

  return (
    <Tela flutuante={<Fab texto="Registrar" onPress={() => navigation.navigate("RegistroRapido")} />}>
      <View style={styles.topo}>
        <View style={{ flex: 1 }}>
          <Titulo tamanho={24}>Diário do plantão</Titulo>
          <Subtitulo>{ehHoje ? plantaoAtual() : "Registros do dia"}</Subtitulo>
        </View>
        <View style={styles.seletorDia}>
          <Pressable onPress={() => setDia(somarDias(dia, -1))} hitSlop={8} accessibilityLabel="Dia anterior">
            <Feather name="chevron-left" size={18} color={colors.primary} />
          </Pressable>
          <Text style={styles.diaTexto}>{ehHoje ? "Hoje" : diaMesCurto(dia)}</Text>
          <Pressable
            onPress={() => !ehHoje && setDia(somarDias(dia, 1))}
            hitSlop={8}
            disabled={ehHoje}
            accessibilityLabel="Próximo dia"
          >
            <Feather name="chevron-right" size={18} color={ehHoje ? colors.border : colors.primary} />
          </Pressable>
        </View>
      </View>

      <Busca valor={busca} onChange={setBusca} placeholder="Buscar acolhido, tipo ou educadora…" />

      <LinhaRolavel>
        {FILTROS.map((f, i) => (
          <Chip key={f.rotulo} texto={f.rotulo} ativo={filtro === i} onPress={() => setFiltro(i)} />
        ))}
      </LinhaRolavel>

      <View style={{ gap: 10 }}>
        {lista.length === 0 && <Vazio texto="Nenhum registro para este dia." />}
        {lista.map((r) => {
          const t = TIPOS_REGISTRO[r.tipo];
          const acolhido = buscarAcolhido(r.acolhidoId);
          const titulo = [t.rotulo + (r.quantidade ? ` ${r.quantidade}` : ""), acolhido?.nome].filter(Boolean).join(" · ");
          const editavel = podeEditarRegistro(r);
          return (
            <Card key={r.id} style={styles.item} onPress={editavel ? () => abrir(r) : undefined}>
              <CaixaIcone mci={t.icone} tom={t.tom} tamanho={36} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.linhaEntre}>
                  <Text style={styles.itemTitulo} numberOfLines={1}>
                    {titulo}
                  </Text>
                  <Text style={styles.itemHora}>{hora(r.quando)}</Text>
                </View>
                {r.observacao && <Text style={styles.itemTexto}>{r.observacao}</Text>}
                <Text style={styles.itemAutora}>
                  por {r.autora}
                  {r.editadoEm ? ` · editado${r.editadoPor && r.editadoPor !== r.autora ? ` por ${r.editadoPor}` : ""}` : ""}
                </Text>
              </View>
              {editavel && <Feather name="edit-2" size={15} color={colors.muted} style={{ marginTop: 2 }} />}
            </Card>
          );
        })}
      </View>

      {/* Editar registro */}
      <PainelInferior visivel={aberto !== null} onFechar={() => setAberto(null)}>
        {aberto && (
          <>
            <Text style={styles.sheetTitulo}>Editar registro</Text>
            <Text style={styles.itemTexto}>
              {TIPOS_REGISTRO[aberto.tipo].rotulo}
              {buscarAcolhido(aberto.acolhidoId) ? ` · ${buscarAcolhido(aberto.acolhidoId)!.nome}` : ""} · {hora(aberto.quando)} · por {aberto.autora}
            </Text>
            {(aberto.quantidade || aberto.tipo === "mamadeira" || aberto.tipo === "medicacao") && (
              <TextField label="Quantidade" value={quantidade} onChangeText={setQuantidade} placeholder="Ex.: 180 ml" />
            )}
            <TextField label="Observação" value={observacao} onChangeText={setObservacao} placeholder="O que aconteceu" multiline />
            {usuario?.perfil !== "coordenacao" && (
              <Text style={styles.itemAutora}>Você pode alterar os seus registros por até {PRAZO_EDICAO_HORAS} horas.</Text>
            )}
            {erro && <Text style={styles.erro}>{erro}</Text>}
            <Button title="Salvar alterações" icone="check" onPress={() => void salvar()} loading={salvando} />
            <Button
              title="Excluir registro"
              icone="trash-2"
              variante="perigo"
              onPress={() => {
                setParaExcluir(aberto);
                setAberto(null);
              }}
            />
          </>
        )}
      </PainelInferior>

      <PainelMotivo
        visivel={paraExcluir !== null}
        titulo="Excluir registro"
        texto="O registro sai do diário. Quem excluiu e o motivo ficam guardados na auditoria."
        rotuloBotao="Excluir"
        onConfirmar={(motivo) => excluirRegistro(paraExcluir!.id, motivo)}
        onFechar={() => setParaExcluir(null)}
      />
    </Tela>
  );
}

const styles = StyleSheet.create({
  topo: { flexDirection: "row", alignItems: "center", gap: 12 },
  seletorDia: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  diaTexto: { fontFamily: fonts.bold, fontSize: 13, color: colors.primary, minWidth: 44, textAlign: "center" },
  item: { flexDirection: "row", alignItems: "flex-start", padding: 12 },
  linhaEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  itemTitulo: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.text, flex: 1 },
  itemHora: { fontFamily: fonts.bold, fontSize: 13, color: colors.muted },
  itemTexto: { fontFamily: fonts.regular, fontSize: 13, color: colors.text },
  itemAutora: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  sheetTitulo: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  erro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
});
