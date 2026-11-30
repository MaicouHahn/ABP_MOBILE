import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Feather } from "@expo/vector-icons";
import { TextField } from "../components/TextField";
import { Button } from "../components/Button";
import { colors, fonts, radius } from "../theme";
import { useDados } from "../data/DadosContext";
import { cadastrarUsuario } from "../services/registrosApi";
import type { TelaRaizProps } from "../navigation/tipos";

/**
 * Cadastro de educadora pelo app. Exige o código de cadastro que a coordenação
 * define no servidor (CODIGO_CADASTRO). Depois de criar a conta, já faz o login.
 */
export function CadastroScreen({ navigation }: TelaRaizProps<"Cadastro">) {
  const { entrar } = useDados();
  const [codigo, setCodigo] = useState("");
  const [nome, setNome] = useState("");
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function handleCadastrar() {
    if (enviando) return;
    if (!codigo.trim() || !nome.trim() || !usuario.trim() || !senha) {
      setErro("Preencha todos os campos.");
      return;
    }
    if (senha.length < 6) {
      setErro("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (senha !== confirmar) {
      setErro("As senhas não são iguais.");
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      await cadastrarUsuario({ codigo: codigo.trim(), nome: nome.trim(), usuario: usuario.trim(), senha });
      await entrar(usuario, senha);
      // Deu certo: a navegação troca para as abas sozinha.
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível cadastrar.");
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={styles.tela} edges={["top"]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.topo}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityLabel="Voltar">
              <Feather name="arrow-left" size={24} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.nomeApp}>Criar conta</Text>
          </View>

          <View style={styles.formulario}>
            <Text style={styles.subtitulo}>Peça à coordenação o código de cadastro da casa.</Text>

            <TextField
              label="Código de cadastro"
              icon="key"
              value={codigo}
              onChangeText={setCodigo}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TextField label="Nome" icon="user" value={nome} onChangeText={setNome} placeholder="Carla Souza" />
            <TextField
              label="Usuário"
              icon="at-sign"
              value={usuario}
              onChangeText={setUsuario}
              placeholder="carla.souza"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TextField label="Senha" icon="lock" senha value={senha} onChangeText={setSenha} placeholder="mínimo 6 caracteres" />
            <TextField
              label="Repita a senha"
              icon="lock"
              senha
              value={confirmar}
              onChangeText={setConfirmar}
              onSubmitEditing={() => void handleCadastrar()}
            />

            {erro && (
              <View style={styles.erro} accessibilityLiveRegion="polite">
                <Feather name="alert-circle" size={16} color={colors.danger} />
                <Text style={styles.erroTexto}>{erro}</Text>
              </View>
            )}

            <Button title="Cadastrar" onPress={() => void handleCadastrar()} loading={enviando} />
            {enviando && (
              <Text style={styles.aguarde}>Criando sua conta… Pode levar até 1 minuto se o servidor estiver dormindo.</Text>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.primary },
  scroll: { flexGrow: 1 },
  topo: { flexDirection: "row", alignItems: "center", gap: 14, padding: 24, paddingTop: 32 },
  nomeApp: { fontFamily: fonts.extrabold, fontSize: 26, color: "#FFFFFF" },
  formulario: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 24,
    paddingBottom: 40,
    gap: 16,
  },
  subtitulo: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  erro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.dangerSoft,
    padding: 10,
    borderRadius: 10,
  },
  erroTexto: { fontFamily: fonts.bold, fontSize: 13, color: colors.danger, flex: 1 },
  aguarde: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, textAlign: "center" },
});
