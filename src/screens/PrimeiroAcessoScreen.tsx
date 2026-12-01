import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../components/Tela";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { Card } from "../components/ui";
import { useDados } from "../data/DadosContext";
import { colors, fonts, radius } from "../theme";

/** As mesmas regras que a API confere. */
function regras(nova: string, confirmacao: string) {
  return [
    { texto: "Pelo menos 8 caracteres", ok: nova.length >= 8 },
    { texto: "Letras e números", ok: /[A-Za-zÀ-ÿ]/.test(nova) && /\d/.test(nova) },
    { texto: "Diferente da senha temporária", ok: nova.length > 0 && !/^Plantao-\d{4}$/.test(nova) },
    { texto: "As duas senhas são iguais", ok: nova.length > 0 && nova === confirmacao },
  ];
}

/** 01b · Primeiro acesso: quem entrou com senha temporária cria a própria senha. */
export function PrimeiroAcessoScreen() {
  const { usuario, criarSenha, sair } = useDados();
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const lista = regras(nova, confirmacao);
  const tudoCerto = lista.every((r) => r.ok);
  const primeiroNome = usuario?.nome.split(" ")[0] ?? "";

  async function salvar() {
    if (!tudoCerto || salvando) return;
    setErro(null);
    setSalvando(true);
    try {
      await criarSenha(nova);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar a senha.");
      setSalvando(false);
    }
  }

  return (
    <Tela>
      <View style={styles.marca}>
        <Image source={require("../../assets/logo-login.png")} style={styles.logo} resizeMode="contain" />
      </View>
      <View style={{ gap: 8 }}>
        <Text style={styles.titulo}>Crie sua senha</Text>
        <Text style={styles.texto}>
          Olá, {primeiroNome}. Você entrou com uma senha temporária. Crie uma senha só sua para continuar.
        </Text>
      </View>

      <TextField label="Nova senha" icon="lock" senha value={nova} onChangeText={setNova} autoCapitalize="none" />
      <TextField
        label="Confirmar nova senha"
        icon="lock"
        senha
        value={confirmacao}
        onChangeText={setConfirmacao}
        autoCapitalize="none"
        returnKeyType="done"
        onSubmitEditing={() => void salvar()}
      />

      <Card style={{ gap: 14 }}>
        {lista.map((r) => (
          <View key={r.texto} style={styles.regra}>
            <View style={[styles.icone, r.ok ? styles.iconeOk : styles.iconeNao]}>
              <Feather name={r.ok ? "check" : "x"} size={16} color={r.ok ? colors.primary : colors.muted} />
            </View>
            <Text style={[styles.regraTexto, !r.ok && { color: colors.muted }]}>{r.texto}</Text>
          </View>
        ))}
      </Card>

      {erro && <Text style={styles.erro}>{erro}</Text>}

      <Button title="Salvar e entrar" icone="check" onPress={() => void salvar()} loading={salvando} disabled={!tudoCerto} />
      <Pressable onPress={sair} hitSlop={8} style={{ alignSelf: "center" }}>
        <Text style={styles.sair}>Voltar para o login</Text>
      </Pressable>
    </Tela>
  );
}

const styles = StyleSheet.create({
  marca: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 32,
  },
  logo: { width: 40, height: 37 },
  titulo: { fontFamily: fonts.bold, fontSize: 30, color: colors.text },
  texto: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.muted },
  regra: { flexDirection: "row", alignItems: "center", gap: 12 },
  icone: { width: 28, height: 28, borderRadius: radius.sm / 1.5, alignItems: "center", justifyContent: "center" },
  iconeOk: { backgroundColor: colors.primarySoft },
  iconeNao: { backgroundColor: "#ECE8E0" },
  regraTexto: { fontFamily: fonts.regular, fontSize: 16, color: colors.text },
  erro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
  sair: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
});
