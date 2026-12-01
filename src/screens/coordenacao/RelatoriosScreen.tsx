import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../../components/Tela";
import { Cabecalho, Card, LinhaLista, Segmentado, type IconeFeather } from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import type { PeriodoRelatorio, Relatorio } from "../../data/tipos";
import { buscarRelatorio } from "../../services/api";
import type { TelaRaizProps } from "../../navigation/tipos";
import { colors, fonts, radius, tons, type Tom } from "../../theme";
import { dataBR, diasAte } from "../../utils/datas";

const ANO = new Date().getFullYear();
const PERIODOS = ["mes", "trimestre", "ano"] as const;
const ROTULOS: Record<PeriodoRelatorio, string> = { mes: "Mês", trimestre: "Trimestre", ano: String(ANO) };
const n = (v: number) => v.toLocaleString("pt-BR");

/** 24 · Relatórios. "Baixar" abre o compartilhamento do celular com o relatório em texto. */
export function RelatoriosScreen(_: TelaRaizProps<"Relatorios">) {
  const { estoque, acolhidos } = useDados();
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("ano");
  const [dados, setDados] = useState<Relatorio | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async (p: PeriodoRelatorio) => {
    setDados(null);
    setErro(null);
    try {
      setDados(await buscarRelatorio(p));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar o relatório.");
    }
  }, []);

  useEffect(() => {
    void carregar(periodo);
  }, [periodo, carregar]);

  const titulo = periodo === "ano" ? `${ANO}` : periodo === "mes" ? "do mês" : "do trimestre";
  const desde = dados ? `desde ${dataBR(new Date(`${dados.inicio}T12:00:00`))}` : "";

  function compartilhar(nome: string, linhas: string[]) {
    void Share.share({
      title: `${nome} · Nossa Casa`,
      message: [`${nome} — Nossa Casa (Criciúma/SC)`, `Período: ${ROTULOS[periodo]} (${desde})`, "", ...linhas].join("\n"),
    });
  }

  const vencidos = estoque.filter((i) => i.validade && diasAte(i.validade) < 0);
  const vencendo = estoque.filter((i) => i.validade && diasAte(i.validade) >= 0 && diasAte(i.validade) <= 7);

  const linhas: { titulo: string; sub: string; icone: IconeFeather; tom: Tom; baixar: () => void }[] = dados
    ? [
        {
          titulo: "Medicações administradas", sub: `${n(dados.medicacoes)} doses registradas`, icone: "plus-square", tom: tons.vermelho,
          baixar: () => compartilhar("Medicações administradas", [`Doses registradas: ${dados.medicacoes}`]),
        },
        {
          titulo: "Ocorrências por acolhido",
          sub: `${n(dados.ocorrencias)} ocorrências · ${dados.acolhidos_com_ocorrencia} ${dados.acolhidos_com_ocorrencia === 1 ? "acolhido" : "acolhidos"}`,
          icone: "alert-circle", tom: tons.amarelo,
          baixar: () => compartilhar("Ocorrências por acolhido", [
            `Total: ${dados.ocorrencias}`, "", ...dados.ocorrenciasPorAcolhido.map((o) => `• ${o.nome}: ${o.total}`),
          ]),
        },
        {
          titulo: "Registros do plantão", sub: `${n(dados.registros)} registros · ${dados.autoras} ${dados.autoras === 1 ? "pessoa" : "pessoas"}`,
          icone: "clipboard", tom: tons.verde,
          baixar: () => compartilhar("Registros do plantão", [`Registros: ${dados.registros}`, `Pessoas que registraram: ${dados.autoras}`]),
        },
        {
          titulo: "Estoque e validades", sub: `${dados.vencidos} vencidos · ${dados.vencendo} vencendo`, icone: "box", tom: tons.azul,
          baixar: () => compartilhar("Estoque e validades", [
            `Vencidos: ${vencidos.map((i) => i.nome).join(", ") || "nenhum"}`,
            `Vencendo em até 7 dias: ${vencendo.map((i) => i.nome).join(", ") || "nenhum"}`,
          ]),
        },
        {
          titulo: "Acolhimentos e desligamentos", sub: `${dados.acolhimentos} ${dados.acolhimentos === 1 ? "entrada" : "entradas"} · ${acolhidos.length} acolhidos hoje`,
          icone: "users", tom: tons.roxo,
          baixar: () => compartilhar("Acolhimentos", [`Entradas no período: ${dados.acolhimentos}`, `Acolhidos hoje: ${acolhidos.length}`]),
        },
      ]
    : [];

  return (
    <Tela>
      <Cabecalho titulo="Relatórios" />
      <Segmentado opcoes={PERIODOS} valor={periodo} onChange={setPeriodo} rotulos={ROTULOS} />

      {!dados && !erro && <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />}
      {erro && <Text style={styles.erro}>{erro}</Text>}

      {dados && (
        <>
          <Pressable
            onPress={() => compartilhar(`Balanço Social ${titulo}`, [
              `Recibos de doação: ${dados.recibos}`,
              `Cestas básicas recebidas: ${dados.cestas}`,
              "",
              "Itens doados:",
              ...dados.doacoesPorItem.map((i) => `• ${i.descricao}: ${i.quantidade}`),
            ])}
            style={({ pressed }) => [styles.balanco, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={styles.balancoRotulo}>Balanço Social {titulo}</Text>
            <Text style={styles.balancoValor}>
              {n(dados.recibos)} {dados.recibos === 1 ? "recibo" : "recibos"} · {n(dados.cestas)} {dados.cestas === 1 ? "cesta básica" : "cestas básicas"}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 }}>
              <Feather name="download" size={18} color="#FFFFFF" />
              <Text style={styles.balancoLink}>Baixar para o Conselho Fiscal</Text>
            </View>
          </Pressable>

          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {linhas.map((l, i) => (
              <LinhaLista
                key={l.titulo}
                titulo={l.titulo}
                subtitulo={l.sub}
                icone={l.icone}
                tom={l.tom}
                onPress={l.baixar}
                direita={<Feather name="download" size={20} color={colors.primary} />}
                ultimo={i === linhas.length - 1}
              />
            ))}
          </Card>
          <Text style={styles.nota}>Período {desde}. “Baixar” abre o compartilhamento do celular (WhatsApp, e-mail, arquivos).</Text>
        </>
      )}
    </Tela>
  );
}

const styles = StyleSheet.create({
  erro: { fontFamily: fonts.semibold, fontSize: 14, color: colors.danger },
  balanco: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: 20, gap: 4 },
  balancoRotulo: { fontFamily: fonts.regular, fontSize: 15, color: colors.onPrimaryMuted },
  balancoValor: { fontFamily: fonts.bold, fontSize: 21, color: "#FFFFFF" },
  balancoLink: { fontFamily: fonts.semibold, fontSize: 15, color: "#FFFFFF" },
  nota: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, textAlign: "center" },
});
