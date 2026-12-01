import { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Feather } from "@expo/vector-icons";
import { Avatar, Card, Etiqueta } from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import { DOCUMENTOS_CADASTRO } from "../../data/tipos";
import type { TelaAbaProps } from "../../navigation/tipos";
import { colors, fonts, radius, tons, type Tom } from "../../theme";
import { diasAte, hora, mesmoDia } from "../../utils/datas";
import { anosCompletos, diaDaSemana, iniciaisDe, quandoFoi, tomDe } from "./comum";


interface Pendencia {
  chave: string;
  iniciais: string;
  tom: Tom;
  titulo: string;
  texto: string;
  ir: () => void;
}

/** 14 · Painel da coordenação. */
export function PainelScreen({ navigation }: TelaAbaProps<"Painel">) {
  const { usuario, acolhidos, registros, estoque, equipe, pedidosSenha, recarregarEquipe, config } = useDados();
  const TOTAL_VAGAS = Object.values(config.vagas).reduce((a, b) => a + b, 0);
  const [atualizando, setAtualizando] = useState(false);
  const hoje = new Date();
  const primeiroNome = usuario?.nome.split(" ")[0] ?? "";

  const doDia = registros.filter((r) => mesmoDia(r.quando, hoje));
  const medicacoesPrevistas = acolhidos.reduce((soma, a) => soma + a.medicacoes.length, 0);
  const medicacoesDadas = doDia.filter((r) => r.tipo === "medicacao").length;
  const ocorrencias = doDia.filter((r) => r.tipo === "ocorrencia");
  const primeiraOcorrencia = ocorrencias[ocorrencias.length - 1];
  const nomeDe = (id?: string) => acolhidos.find((a) => a.id === id)?.nome;
  const vencendo = estoque.filter((i) => i.validade && diasAte(i.validade) >= 0 && diasAte(i.validade) <= 7);

  const pendencias = useMemo<Pendencia[]>(() => {
    const lista: Pendencia[] = [];
    // Pedidos de "Esqueci minha senha" e contas bloqueadas.
    for (const p of pedidosSenha) {
      lista.push({
        chave: `p${p.id}`, iniciais: iniciaisDe(p.nome), tom: tomDe(p.usuarioId),
        titulo: `${p.nome} · pediu senha`, texto: `Pedido às ${hora(p.criadoEm)} · gerar senha temporária`,
        ir: () => navigation.navigate("Usuario", { id: p.usuarioId }),
      });
    }
    for (const u of equipe.filter((x) => x.bloqueadoEm && x.ativo && !pedidosSenha.some((p) => p.usuarioId === x.id))) {
      lista.push({
        chave: `b${u.id}`, iniciais: iniciaisDe(u.nome), tom: tons.vermelho,
        titulo: `${u.nome.split(" ")[0]} ${u.nome.split(" ").slice(-1)[0][0]}. · ${u.perfil === "educadora" ? "educadora" : "equipe"}`,
        texto: `Conta bloqueada ${quandoFoi(u.bloqueadoEm).toLowerCase().replace("hoje, ", "às ")}`,
        ir: () => navigation.navigate("Usuario", { id: u.id }),
      });
    }
    // Acolhidos cadastrados pelo app com documento faltando, e quem faz 18 anos em até 6 meses.
    for (const a of acolhidos) {
      const idade = a.idade;
      if (a.processo) {
        const falta = DOCUMENTOS_CADASTRO.find((d) => !a.documentos.includes(d));
        if (falta) {
          lista.push({
            chave: `d${a.id}`, iniciais: a.iniciais, tom: a.tom, titulo: `${a.nome} · ${idade}`,
            texto: `Falta anexar ${falta === "Cartão SUS" ? "o" : "a"} ${falta}`,
            ir: () => navigation.navigate("Prontuario", { acolhidoId: a.id }),
          });
        }
      }
      if (a.nascimento && anosCompletos(a.nascimento) === 17) {
        const aniversario = new Date(a.nascimento);
        aniversario.setFullYear(a.nascimento.getFullYear() + 18);
        if (diasAte(aniversario) <= 183) {
          lista.push({
            chave: `m${a.id}`, iniciais: a.iniciais, tom: a.tom, titulo: `${a.nome} · ${idade}`,
            texto: `Faz 18 anos em ${String(aniversario.getMonth() + 1).padStart(2, "0")}/${aniversario.getFullYear()}`,
            ir: () => navigation.navigate("Prontuario", { acolhidoId: a.id }),
          });
        }
      }
    }
    return lista;
  }, [acolhidos, equipe, pedidosSenha, navigation]);

  // Quem entrou no app nas últimas 12 h (educadoras e supervisoras).
  const noPlantao = equipe.filter(
    (u) => u.ativo && ["educadora", "supervisora"].includes(u.perfil) && u.ultimoAcesso &&
      hoje.getTime() - u.ultimoAcesso.getTime() < 12 * 60 * 60 * 1000,
  );
  const educadorasAgora = noPlantao.filter((u) => u.perfil === "educadora").length;
  const supervisora = noPlantao.find((u) => u.perfil === "supervisora");
  const dia = hoje.getHours() >= 7 && hoje.getHours() < 19;
  const letra = noPlantao.map((u) => u.equipe).find((e) => e?.startsWith(dia ? "Dia" : "Noite"))?.slice(-1);
  const turno = `${dia ? "Dia" : "Noite"}${letra ? ` ${letra}` : ""} · ${dia ? config.turnos.dia : config.turnos.noite}`;

  const atualizar = useCallback(async () => {
    setAtualizando(true);
    try {
      await recarregarEquipe();
    } finally {
      setAtualizando(false);
    }
  }, [recarregarEquipe]);

  function notificacoes() {
    if (pedidosSenha.length > 0) return navigation.navigate("Equipe");
    Alert.alert("Notificações", "Nenhum pedido novo da equipe.");
  }

  const cartoes: { valor: string; titulo: string; sub: string; fundo?: Tom; ir: () => void }[] = [
    {
      valor: `${acolhidos.length}/${TOTAL_VAGAS}`, titulo: "Acolhidos",
      sub: acolhidos.length >= TOTAL_VAGAS ? "Lotação máxima" : `${TOTAL_VAGAS - acolhidos.length} vagas livres`,
      ir: () => navigation.navigate("Acolhidos"),
    },
    {
      valor: `${medicacoesDadas}/${medicacoesPrevistas}`, titulo: "Medicações",
      sub: `${Math.max(medicacoesPrevistas - medicacoesDadas, 0)} pendentes hoje`,
      ir: () => navigation.navigate("Plantao"),
    },
    {
      valor: String(ocorrencias.length), titulo: "Ocorrências", fundo: tons.amarelo,
      sub: primeiraOcorrencia
        ? `${nomeDe(primeiraOcorrencia.acolhidoId)?.split(" ")[0] ?? "Casa"} · ${(primeiraOcorrencia.observacao ?? "").split(/[.,]/)[0].toLowerCase()}`
        : "nenhuma hoje",
      ir: () => navigation.navigate("Plantao"),
    },
    {
      valor: `${vencendo.length} ${vencendo.length === 1 ? "item" : "itens"}`, titulo: "Vencendo", fundo: tons.vermelho,
      sub: "em até 7 dias",
      ir: () => navigation.navigate("Estoque", { filtro: "Vencendo" }),
    },
  ];

  return (
    <SafeAreaView style={styles.tela} edges={["top"]}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.conteudo}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={() => void atualizar()} />}
      >
        <View style={styles.topo}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.ola}>Olá, {primeiroNome}</Text>
            <Text style={styles.sub}>Coordenação · {diaDaSemana(hoje)}</Text>
          </View>
          <Pressable onPress={notificacoes} style={styles.sino} accessibilityLabel="Notificações">
            <Feather name="bell" size={22} color={colors.text} />
            {pedidosSenha.length > 0 && <View style={styles.ponto} />}
          </Pressable>
        </View>

        <View style={styles.grade}>
          {cartoes.map((c) => (
            <Pressable
              key={c.titulo}
              onPress={c.ir}
              style={({ pressed }) => [
                styles.cartao,
                c.fundo ? { backgroundColor: c.fundo.fundo, borderColor: c.fundo.fundo } : null,
                pressed && { opacity: 0.8 },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.valor, c.fundo && { color: c.fundo.cor }]}>{c.valor}</Text>
              <Text style={[styles.cartaoTitulo, c.fundo && { color: c.fundo.cor }]}>{c.titulo}</Text>
              <Text style={[styles.cartaoSub, c.fundo === tons.amarelo && { color: colors.warnText }]} numberOfLines={1}>
                {c.sub}
              </Text>
            </Pressable>
          ))}
        </View>

        <Card style={{ gap: 0, paddingVertical: 8 }}>
          <View style={styles.cabecalhoCartao}>
            <Text style={styles.secao}>Pendências</Text>
            {pendencias.length > 0 && <Etiqueta texto={String(pendencias.length)} tom={tons.amarelo} />}
          </View>
          {pendencias.length === 0 && <Text style={[styles.cartaoSub, { paddingBottom: 10 }]}>Nada pendente. 🎉</Text>}
          {pendencias.slice(0, 6).map((p, i, arr) => (
            <Pressable
              key={p.chave}
              onPress={p.ir}
              style={({ pressed }) => [styles.pendencia, i < arr.length - 1 && styles.borda, pressed && { opacity: 0.6 }]}
            >
              <Avatar iniciais={p.iniciais} tom={p.tom} tamanho={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.pendTitulo} numberOfLines={1}>{p.titulo}</Text>
                <Text style={styles.cartaoSub} numberOfLines={1}>{p.texto}</Text>
              </View>
              <Feather name="chevron-right" size={20} color={colors.muted} />
            </Pressable>
          ))}
        </Card>

        <Card style={{ gap: 12 }}>
          <View style={styles.cabecalhoCartao}>
            <Text style={styles.secao}>Plantão agora</Text>
            <Text style={styles.cartaoSub}>{turno}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flexDirection: "row" }}>
              {noPlantao.slice(0, 4).map((u, i) => (
                <View key={u.id} style={{ marginLeft: i === 0 ? 0 : -10, borderRadius: 24, borderWidth: 2, borderColor: colors.surface }}>
                  <Avatar iniciais={iniciaisDe(u.nome)} tom={tomDe(u.id)} tamanho={42} />
                </View>
              ))}
            </View>
            <Text style={[styles.cartaoSub, { flex: 1, fontSize: 15 }]}>
              {noPlantao.length === 0
                ? "Ninguém entrou no app nas últimas 12 h."
                : `${educadorasAgora} ${educadorasAgora === 1 ? "educadora" : "educadoras"}${supervisora ? ` · supervisora ${supervisora.nome.split(" ")[0]} ${supervisora.nome.split(" ").slice(-1)[0][0]}.` : ""}`}
            </Text>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32, gap: 16 },
  topo: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  ola: { fontFamily: fonts.bold, fontSize: 30, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 16, color: colors.muted },
  sino: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  ponto: { position: "absolute", top: 12, right: 13, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.danger },
  grade: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cartao: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 2,
  },
  valor: { fontFamily: fonts.bold, fontSize: 30, color: colors.text },
  cartaoTitulo: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  cartaoSub: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  cabecalhoCartao: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 },
  secao: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text },
  pendencia: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
  borda: { borderBottomWidth: 1, borderBottomColor: colors.border },
  pendTitulo: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
});
