import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../components/Tela";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { PainelMotivo } from "../components/PainelMotivo";
import {
  Busca, Card, Chip, Divisor, Etiqueta, Fab, GrupoChips, LinhaRolavel, PainelInferior, Rotulo, Subtitulo, Titulo, Vazio,
} from "../components/ui";
import { useDados } from "../data/DadosContext";
import type { ItemEstoque } from "../data/tipos";
import type { TelaAbaProps } from "../navigation/tipos";
import { colors, fonts, radius, tons, type Tom } from "../theme";
import { dataBR, diaMes, diasAte, lerDataBR, mascaraData, mesAno } from "../utils/datas";

const CATEGORIAS: ItemEstoque["categoria"][] = ["Alimentos", "Higiene", "Limpeza", "Outros"];

const FILTROS = ["Todos", "Vencendo", "Em falta", "Alimentos", "Higiene", "Limpeza"] as const;
type Filtro = (typeof FILTROS)[number];

const DIAS_ALERTA = 7;

const vencendo = (i: ItemEstoque) => !!i.validade && diasAte(i.validade) <= DIAS_ALERTA;
const emFalta = (i: ItemEstoque) => i.quantidade <= i.minimo;

/** Etiqueta da direita: vencido, vence em X dias, estoque baixo ou OK. */
function situacao(i: ItemEstoque): { texto: string; tom: Tom } {
  if (i.validade) {
    const d = diasAte(i.validade);
    if (d < 0) return { texto: "Vencido", tom: tons.vermelho };
    if (d <= 2) return { texto: d === 0 ? "Hoje" : `${d} ${d === 1 ? "dia" : "dias"}`, tom: tons.vermelho };
    if (d <= DIAS_ALERTA) return { texto: `${d} dias`, tom: tons.amarelo };
  }
  if (emFalta(i)) return { texto: "Baixo", tom: tons.vermelho };
  return { texto: "OK", tom: tons.verde };
}

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function EstoqueScreen({ route, navigation }: TelaAbaProps<"Estoque">) {
  const { estoque, usuario, editarItemEstoque, excluirItemEstoque } = useDados();
  const despensa = usuario?.podeDespensa ?? false;
  const [aberto, setAberto] = useState<ItemEstoque | null>(null);
  const [qtd, setQtd] = useState("0");
  const [minimo, setMinimo] = useState("0");
  const [validade, setValidade] = useState("");
  const [categoria, setCategoria] = useState<ItemEstoque["categoria"]>("Outros");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [paraRemover, setParaRemover] = useState<ItemEstoque | null>(null);

  function abrir(i: ItemEstoque) {
    setAberto(i);
    setQtd(String(i.quantidade));
    setMinimo(String(i.minimo));
    setValidade(i.validade ? dataBR(i.validade) : "");
    setCategoria(i.categoria);
    setErro(null);
  }

  async function salvar() {
    if (!aberto) return;
    const data = validade ? lerDataBR(validade) : null;
    if (validade && !data) return setErro("Validade inválida (DD/MM/AAAA) ou deixe em branco.");
    setSalvando(true);
    setErro(null);
    try {
      await editarItemEstoque(aberto.id, {
        quantidade: Number(qtd || 0),
        minimo: Number(minimo || 0),
        validade: data,
        categoria,
      });
      setAberto(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }
  const [filtro, setFiltro] = useState<Filtro>(route.params?.filtro ?? "Todos");
  const [busca, setBusca] = useState("");

  // Quando a tela é aberta pelo alerta do Início, já vem filtrada.
  useEffect(() => {
    if (route.params?.filtro) setFiltro(route.params.filtro);
  }, [route.params?.filtro]);

  const lista = useMemo(() => {
    const termo = normalizar(busca);
    return estoque
      .filter((i) => {
        if (filtro === "Vencendo") return vencendo(i);
        if (filtro === "Em falta") return emFalta(i);
        if (filtro !== "Todos") return i.categoria === filtro;
        return true;
      })
      .filter((i) => normalizar(i.nome).includes(termo))
      .sort((a, b) => {
        // Mais urgentes primeiro
        const pa = vencendo(a) ? 0 : emFalta(a) ? 1 : 2;
        const pb = vencendo(b) ? 0 : emFalta(b) ? 1 : 2;
        if (pa !== pb) return pa - pb;
        return (a.validade?.getTime() ?? Infinity) - (b.validade?.getTime() ?? Infinity);
      });
  }, [estoque, filtro, busca]);

  const resumo: { n: number; rotulo: string; tom: Tom; filtro: Filtro }[] = [
    { n: estoque.filter(vencendo).length, rotulo: "vencendo", tom: tons.amarelo, filtro: "Vencendo" },
    { n: estoque.filter(emFalta).length, rotulo: "em falta", tom: tons.vermelho, filtro: "Em falta" },
    { n: estoque.length, rotulo: "itens", tom: tons.verde, filtro: "Todos" },
  ];

  return (
    <Tela flutuante={despensa ? <Fab texto="Entrada" onPress={() => navigation.navigate("NovaEntrada")} /> : undefined}>
      <View>
        <Titulo>Estoque</Titulo>
        <Subtitulo>Despensa da casa</Subtitulo>
      </View>

      <View style={styles.resumo}>
        {resumo.map((r) => (
          <Pressable
            key={r.rotulo}
            onPress={() => setFiltro(r.filtro)}
            style={[styles.resumoItem, { backgroundColor: r.tom.fundo }]}
            accessibilityRole="button"
          >
            <Text style={[styles.resumoNumero, { color: r.tom.cor }]}>{r.n}</Text>
            <Text style={[styles.resumoRotulo, { color: r.tom.cor }]}>{r.rotulo}</Text>
          </Pressable>
        ))}
      </View>

      <Busca valor={busca} onChange={setBusca} placeholder="Buscar item…" />

      <LinhaRolavel>
        {FILTROS.map((f) => (
          <Chip
            key={f}
            texto={f}
            ativo={filtro === f}
            corAtiva={f === "Vencendo" ? colors.warn : f === "Em falta" ? colors.danger : colors.primary}
            onPress={() => setFiltro(f)}
          />
        ))}
      </LinhaRolavel>

      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {lista.length === 0 && <Vazio texto="Nenhum item neste filtro." />}
        {lista.map((i, indice) => {
          const s = situacao(i);
          const validade = i.validade
            ? `vence ${diasAte(i.validade) > 60 ? mesAno(i.validade) : diaMes(i.validade)}`
            : emFalta(i)
              ? `mínimo ${i.minimo}`
              : "sem validade";
          return (
            <View key={i.id}>
              {indice > 0 && <Divisor />}
              <Pressable
                style={({ pressed }) => [styles.item, pressed && despensa && { opacity: 0.6 }]}
                onPress={despensa ? () => abrir(i) : undefined}
                disabled={!despensa}
                accessibilityRole={despensa ? "button" : undefined}
                accessibilityHint={despensa ? "Ajustar quantidade, validade ou remover" : undefined}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.nome}>{i.nome}</Text>
                  <Text style={styles.sub}>
                    {i.quantidade} {i.unidade} · {validade}
                  </Text>
                </View>
                <Etiqueta texto={s.texto} tom={s.tom} />
              </Pressable>
            </View>
          );
        })}
      </Card>

      {/* Ajustar item */}
      <PainelInferior visivel={aberto !== null} onFechar={() => setAberto(null)}>
        {aberto && (
          <>
            <Text style={styles.sheetTitulo}>{aberto.nome}</Text>
            <Rotulo>Quantidade ({aberto.unidade})</Rotulo>
            <View style={styles.contador}>
              <Pressable
                onPress={() => setQtd(String(Math.max(0, Number(qtd || 0) - 1)))}
                style={[styles.botaoContador, { backgroundColor: colors.primarySoft }]}
                accessibilityLabel="Diminuir"
              >
                <Feather name="minus" size={22} color={colors.primary} />
              </Pressable>
              <TextInput
                value={qtd}
                onChangeText={(t) => setQtd(t.replace(/\D/g, "").slice(0, 6))}
                keyboardType="number-pad"
                style={styles.qtd}
                accessibilityLabel="Quantidade"
              />
              <Pressable
                onPress={() => setQtd(String(Number(qtd || 0) + 1))}
                style={[styles.botaoContador, { backgroundColor: colors.primary }]}
                accessibilityLabel="Aumentar"
              >
                <Feather name="plus" size={22} color="#FFFFFF" />
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <TextField label="Mínimo" value={minimo} onChangeText={(t) => setMinimo(t.replace(/\D/g, ""))} keyboardType="number-pad" />
              </View>
              <View style={{ flex: 1.4 }}>
                <TextField
                  label="Validade"
                  icon="calendar"
                  value={validade}
                  onChangeText={(t) => setValidade(mascaraData(t))}
                  placeholder="sem validade"
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <GrupoChips>
              {CATEGORIAS.map((c) => (
                <Chip key={c} texto={c} ativo={categoria === c} onPress={() => setCategoria(c)} />
              ))}
            </GrupoChips>
            {erro && <Text style={styles.erro}>{erro}</Text>}
            <Button title="Salvar ajuste" icone="check" onPress={() => void salvar()} loading={salvando} />
            <Button
              title="Remover do estoque"
              icone="trash-2"
              variante="perigo"
              onPress={() => {
                setParaRemover(aberto);
                setAberto(null);
              }}
            />
          </>
        )}
      </PainelInferior>

      <PainelMotivo
        visivel={paraRemover !== null}
        titulo={`Remover ${paraRemover?.nome ?? ""}`}
        texto="O item sai da lista do estoque. Fica registrado na auditoria quem removeu."
        rotuloBotao="Remover"
        obrigatorio={false}
        onConfirmar={(motivo) => excluirItemEstoque(paraRemover!.id, motivo || undefined)}
        onFechar={() => setParaRemover(null)}
      />
    </Tela>
  );
}

const styles = StyleSheet.create({
  resumo: { flexDirection: "row", gap: 10 },
  resumoItem: { flex: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  resumoNumero: { fontFamily: fonts.extrabold, fontSize: 24 },
  resumoRotulo: { fontFamily: fonts.bold, fontSize: 13 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  nome: { fontFamily: fonts.extrabold, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  sheetTitulo: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  contador: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 8,
  },
  botaoContador: { width: 52, height: 52, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  qtd: { flex: 1, textAlign: "center", fontFamily: fonts.bold, fontSize: 28, color: colors.text },
  erro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
});
