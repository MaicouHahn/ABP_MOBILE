import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../../components/Tela";
import { Card, LinhaLista, Subtitulo, Titulo, type IconeFeather } from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import type { TelaAbaProps } from "../../navigation/tipos";
import { colors, fonts, tons, type Tom } from "../../theme";
import { diasAte } from "../../utils/datas";

/** 15 · Gestão: atalhos da coordenação. */
export function GestaoScreen({ navigation }: TelaAbaProps<"Gestao">) {
  const { equipe, estoque, doacoes, sair, config } = useDados();
  const totalVagas = Object.values(config.vagas).reduce((a, b) => a + b, 0);
  const ano = new Date().getFullYear();
  const ativos = equipe.filter((u) => u.ativo);
  const bloqueados = ativos.filter((u) => u.bloqueadoEm).length;
  const vencendo = estoque.filter((i) => i.validade && diasAte(i.validade) >= 0 && diasAte(i.validade) <= 7).length;
  const recibosAno = doacoes.filter((d) => d.data.getFullYear() === ano && !d.canceladoEm).length;

  const itens: { titulo: string; sub: string; icone: IconeFeather; tom: Tom; ir: () => void }[] = [
    { titulo: "Cadastrar acolhido", sub: "Pré-cadastro em 4 etapas", icone: "user-plus", tom: tons.verde, ir: () => navigation.navigate("CadastrarAcolhido") },
    {
      titulo: "Equipe e acessos",
      sub: `${ativos.length} ${ativos.length === 1 ? "usuário" : "usuários"}${bloqueados ? ` · ${bloqueados} ${bloqueados === 1 ? "bloqueado" : "bloqueados"}` : ""}`,
      icone: "users", tom: tons.azul, ir: () => navigation.navigate("Equipe"),
    },
    { titulo: "Estoque", sub: `${estoque.length} itens · ${vencendo} vencendo`, icone: "box", tom: tons.amarelo, ir: () => navigation.navigate("Estoque") },
    { titulo: "Doações e recibos", sub: `${recibosAno} ${recibosAno === 1 ? "recibo" : "recibos"} em ${ano}`, icone: "file-text", tom: tons.roxo, ir: () => navigation.navigate("Doacoes") },
    { titulo: "Relatórios", sub: "Balanço Social, medicações, ocorrências", icone: "bar-chart-2", tom: tons.verde, ir: () => navigation.navigate("Relatorios") },
    { titulo: "Auditoria de acessos", sub: "Quem viu e alterou cada dado", icone: "clock", tom: { cor: "#8A6A3A", fundo: "#F1E9DD" }, ir: () => navigation.navigate("Auditoria") },
    { titulo: "Configurações", sub: `Perfis, equipes de plantão e ${totalVagas} vagas`, icone: "sliders", tom: { cor: "#4F5654", fundo: "#ECE8E0" }, ir: () => navigation.navigate("Configuracoes") },
  ];

  function confirmarSaida() {
    Alert.alert("Sair da conta", "Deseja encerrar a sessão neste aparelho?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: sair },
    ]);
  }

  return (
    <Tela>
      <View style={{ gap: 2, marginTop: 8 }}>
        <Titulo tamanho={30}>Gestão</Titulo>
        <Subtitulo>Nossa Casa · coordenação</Subtitulo>
      </View>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {itens.map((item, i) => (
          <LinhaLista
            key={item.titulo}
            titulo={item.titulo}
            subtitulo={item.sub}
            icone={item.icone}
            tom={item.tom}
            onPress={item.ir}
            ultimo={i === itens.length - 1}
          />
        ))}
      </Card>

      <Pressable onPress={confirmarSaida} style={styles.sair} accessibilityRole="button">
        <Feather name="log-out" size={20} color={colors.danger} />
        <Text style={styles.sairTexto}>Sair da conta</Text>
      </Pressable>
    </Tela>
  );
}

const styles = StyleSheet.create({
  sair: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  sairTexto: { fontFamily: fonts.semibold, fontSize: 17, color: colors.danger },
});
