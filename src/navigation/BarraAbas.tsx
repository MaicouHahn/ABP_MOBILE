import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { colors, fonts } from "../theme";
import type { IconeFeather } from "../components/ui";
import type { AbasParamList } from "./tipos";

const ABAS: Record<keyof AbasParamList, { rotulo: string; icone: IconeFeather }> = {
  Inicio: { rotulo: "Início", icone: "home" },
  Painel: { rotulo: "Painel", icone: "home" },
  Acolhidos: { rotulo: "Acolhidos", icone: "users" },
  Plantao: { rotulo: "Plantão", icone: "clipboard" },
  Estoque: { rotulo: "Estoque", icone: "package" },
  Doacoes: { rotulo: "Doações", icone: "file-text" },
  Gestao: { rotulo: "Gestão", icone: "grid" },
};

/**
 * Barra inferior igual à do protótipo: ícone com "pílula" verde na aba ativa.
 * `escondidas`: abas que existem mas não aparecem na barra (na coordenação, Estoque
 * e Doações abrem pela Gestão e deixam a aba Gestão marcada).
 */
export function BarraAbas({
  state,
  navigation,
  escondidas = {},
}: BottomTabBarProps & { escondidas?: Partial<Record<keyof AbasParamList, keyof AbasParamList>> }) {
  const insets = useSafeAreaInsets();
  const rotaAtual = state.routes[state.index].name as keyof AbasParamList;
  const marcada = escondidas[rotaAtual] ?? rotaAtual;

  return (
    <View style={[styles.barra, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {state.routes.map((rota) => {
        if (escondidas[rota.name as keyof AbasParamList]) return null;
        const ativa = rota.name === marcada;
        const aba = ABAS[rota.name as keyof AbasParamList];
        const cor = ativa ? colors.primary : colors.muted;

        const aoTocar = () => {
          const evento = navigation.emit({ type: "tabPress", target: rota.key, canPreventDefault: true });
          // Compara pela rota de verdade: dentro de Estoque (escondida), tocar em Gestão volta para Gestão.
          const jaEsta = state.routes[state.index].key === rota.key;
          if (!jaEsta && !evento.defaultPrevented) navigation.navigate(rota.name);
        };

        return (
          <Pressable
            key={rota.key}
            onPress={aoTocar}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: ativa }}
            accessibilityLabel={aba.rotulo}
          >
            <View style={[styles.pilula, ativa && styles.pilulaAtiva]}>
              <Feather name={aba.icone} size={22} color={cor} />
            </View>
            <Text style={[styles.rotulo, { color: cor, fontFamily: ativa ? fonts.bold : fonts.semibold }]}>
              {aba.rotulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barra: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    paddingHorizontal: 8,
  },
  item: { flex: 1, alignItems: "center", gap: 4 },
  pilula: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 14 },
  pilulaAtiva: { backgroundColor: colors.primarySoft },
  rotulo: { fontSize: 11 },
});
