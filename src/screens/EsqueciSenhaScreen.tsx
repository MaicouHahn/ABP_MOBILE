import { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../components/Tela";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { Cabecalho, Card, LinhaLista } from "../components/ui";
import { buscarConfigPublica, pedirNovaSenha } from "../services/api";
import type { TelaRaizProps } from "../navigation/tipos";
import { colors, fonts, radius, tons } from "../theme";
import { hora } from "../utils/datas";

/** Valores mostrados até a API responder (a coordenação muda em Gestão → Configurações). */
const CONTATO_PADRAO = { telefone: "(48) 3433-0000", horario: "08h às 17h" };

/** 01c · Esqueci minha senha: o pedido aparece no Painel da coordenação. */
export function EsqueciSenhaScreen({ route }: TelaRaizProps<"EsqueciSenha">) {
  const [usuario, setUsuario] = useState(route.params?.usuario ?? "");
  const [enviando, setEnviando] = useState(false);
  const [enviadoEm, setEnviadoEm] = useState<Date | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [contato, setContato] = useState(CONTATO_PADRAO);

  useEffect(() => {
    buscarConfigPublica().then((c) => setContato(c.coordenacao)).catch(() => undefined);
  }, []);

  async function pedir() {
    if (!usuario.trim()) return setErro("Informe seu usuário.");
    setErro(null);
    setEnviando(true);
    try {
      setEnviadoEm(await pedirNovaSenha(usuario.trim().toLowerCase()));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar o pedido.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela>
      <Cabecalho titulo="Esqueci minha senha" />
      <Text style={styles.texto}>
        Informe seu usuário. A coordenação recebe o pedido e libera uma senha temporária para você.
      </Text>

      <TextField
        label="Usuário"
        icon="user"
        value={usuario}
        onChangeText={(t) => {
          setUsuario(t);
          setEnviadoEm(null);
        }}
        placeholder="seu.usuario"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        onSubmitEditing={() => void pedir()}
      />
      {erro && <Text style={styles.erro}>{erro}</Text>}

      <Button title="Pedir nova senha" icone="key" onPress={() => void pedir()} loading={enviando} />

      {enviadoEm && (
        <View style={styles.enviado} accessibilityLiveRegion="polite">
          <View style={styles.check}>
            <Feather name="check" size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.enviadoTitulo}>Pedido enviado às {hora(enviadoEm)}</Text>
            <Text style={styles.enviadoTexto}>
              A coordenação ou a supervisora do plantão vai entregar sua senha temporária.
            </Text>
          </View>
        </View>
      )}

      <Card style={{ paddingVertical: 4 }}>
        <LinhaLista
          titulo="Falar com a coordenação"
          subtitulo={`${contato.telefone} · ${contato.horario}`}
          icone="smartphone"
          tom={tons.azul}
          onPress={() => void Linking.openURL(`tel:${contato.telefone.replace(/\D/g, "")}`)}
          ultimo
        />
      </Card>
    </Tela>
  );
}

const styles = StyleSheet.create({
  texto: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.muted },
  erro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
  enviado: {
    flexDirection: "row",
    gap: 14,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  check: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  enviadoTitulo: { fontFamily: fonts.semibold, fontSize: 17, color: colors.primary },
  enviadoTexto: { fontFamily: fonts.regular, fontSize: 14, color: colors.text },
});
