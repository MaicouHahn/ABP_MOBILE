import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Feather } from "@expo/vector-icons";
import { TextField } from "../components/TextField";
import { Button } from "../components/Button";
import { colors, fonts, radius } from "../theme";
import { useDados } from "../data/DadosContext";
import type { TelaRaizProps } from "../navigation/tipos";

/**
 * Tela de login do Acolher (01 · Login no Figma).
 * A mesma tela para todos os perfis: depois de entrar, o app abre a área certa
 * (coordenação, educadora, supervisora...) conforme o perfil cadastrado.
 */
export function LoginScreen({ navigation }: TelaRaizProps<"Login">) {
  const { entrar } = useDados();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  async function handleEntrar() {
    if (entrando) return;
    if (!usuario.trim() || !senha) {
      setErro("Preencha usuário e senha.");
      return;
    }
    setErro(null);
    setEntrando(true);
    try {
      await entrar(usuario, senha);
      // Deu certo: a navegação troca para as abas sozinha.
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível entrar.");
      setSenha("");
      setEntrando(false);
    }
  }

  function esqueciSenha() {
    navigation.navigate("EsqueciSenha", { usuario: usuario.trim().toLowerCase() || undefined });
  }

  return (
    <SafeAreaView style={styles.tela} edges={["top"]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.marca}>
            <Image
              source={require("../../assets/logo-login.png")}
              style={styles.logo}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <Text style={styles.nomeApp}>Acolher</Text>
            <Text style={styles.instituicao}>Nossa Casa · Criciúma/SC</Text>
          </View>

          <View style={styles.formulario}>
            <View style={{ gap: 4 }}>
              <Text style={styles.titulo}>Entrar</Text>
              <Text style={styles.subtitulo}>Use o acesso fornecido pela coordenação.</Text>
            </View>

            <TextField
              label="Usuário"
              icon="user"
              value={usuario}
              onChangeText={setUsuario}
              placeholder="seu.usuario"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />
            <TextField
              label="Senha"
              icon="lock"
              senha
              value={senha}
              onChangeText={setSenha}
              placeholder="••••••••"
              returnKeyType="done"
              onSubmitEditing={() => void handleEntrar()}
            />

            {erro && (
              <View style={styles.erro} accessibilityLiveRegion="polite">
                <Feather name="alert-circle" size={16} color={colors.danger} />
                <Text style={styles.erroTexto}>{erro}</Text>
              </View>
            )}

            <Pressable hitSlop={8} onPress={esqueciSenha}>
              <Text style={styles.link}>Esqueci minha senha</Text>
            </Pressable>

            <Button title="Entrar" onPress={() => void handleEntrar()} loading={entrando} />
            {entrando && (
              <Text style={styles.aguarde}>
                Conferindo seu acesso… Na primeira vez do dia pode levar até 1 minuto.
              </Text>
            )}

            <View style={styles.rodape}>
              <Feather name="lock" size={13} color={colors.muted} />
              <Text style={styles.rodapeTexto}>
                Acesso restrito à equipe · dados protegidos (LGPD/ECA)
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.primary },
  scroll: { flexGrow: 1, justifyContent: "space-between" },
  marca: { alignItems: "center", gap: 14, paddingTop: 72, paddingBottom: 64 },
  logo: { width: 116, height: 107, marginBottom: 6 },
  nomeApp: { fontFamily: fonts.bold, fontSize: 40, color: "#FFFFFF" },
  instituicao: { fontFamily: fonts.medium, fontSize: 18, color: colors.onPrimaryMuted },
  formulario: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 24,
    paddingBottom: 40,
    gap: 18,
  },
  titulo: { fontFamily: fonts.bold, fontSize: 30, color: colors.text },
  subtitulo: { fontFamily: fonts.regular, fontSize: 16, color: colors.muted },
  erro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.dangerSoft,
    padding: 10,
    borderRadius: 10,
  },
  erroTexto: { fontFamily: fonts.bold, fontSize: 13, color: colors.danger, flex: 1 },
  link: { fontFamily: fonts.semibold, fontSize: 16, color: colors.primary },
  rodape: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  rodapeTexto: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  aguarde: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, textAlign: "center" },
});
