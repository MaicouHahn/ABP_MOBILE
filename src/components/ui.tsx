// Componentes visuais reutilizados pelas telas (os mesmos do protótipo no Figma).
import type { ComponentProps, ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { colors, fonts, radius, type Tom } from "../theme";

export type IconeFeather = ComponentProps<typeof Feather>["name"];
export type IconeMCI = ComponentProps<typeof MaterialCommunityIcons>["name"];

/* ---------- Textos ---------- */

export function Titulo({ children, tamanho = 26 }: { children: ReactNode; tamanho?: number }) {
  return <Text style={[s.titulo, { fontSize: tamanho }]}>{children}</Text>;
}

export function Subtitulo({ children }: { children: ReactNode }) {
  return <Text style={s.subtitulo}>{children}</Text>;
}

export function TituloSecao({ children, acao, onAcao }: { children: ReactNode; acao?: string; onAcao?: () => void }) {
  return (
    <View style={s.linhaEntre}>
      <Text style={s.tituloSecao}>{children}</Text>
      {acao && (
        <Pressable onPress={onAcao} hitSlop={8}>
          <Text style={s.link}>{acao}</Text>
        </Pressable>
      )}
    </View>
  );
}

/* ---------- Containers ---------- */

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [s.card, style, pressed && s.pressionado]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function Divisor() {
  return <View style={s.divisor} />;
}

/** Linha horizontal rolável de chips/filtros. */
export function LinhaRolavel({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}
      style={{ marginHorizontal: -20, flexGrow: 0 }}
    >
      {children}
    </ScrollView>
  );
}

/* ---------- Pequenos elementos ---------- */

export function Chip({
  texto,
  ativo,
  onPress,
  corAtiva = colors.primary,
}: {
  texto: string;
  ativo?: boolean;
  onPress?: () => void;
  corAtiva?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!ativo }}
      style={[s.chip, ativo ? { backgroundColor: corAtiva, borderColor: corAtiva } : null]}
    >
      <Text style={[s.chipTexto, ativo && s.chipTextoAtivo]}>{texto}</Text>
    </Pressable>
  );
}

export function Etiqueta({ texto, tom }: { texto: string; tom: Tom }) {
  return (
    <View style={[s.etiqueta, { backgroundColor: tom.fundo }]}>
      <Text style={[s.etiquetaTexto, { color: tom.cor }]}>{texto}</Text>
    </View>
  );
}

export function Avatar({
  iniciais,
  tom,
  tamanho = 44,
  selecionado,
  quadrado,
}: {
  iniciais: string;
  tom: Tom;
  tamanho?: number;
  selecionado?: boolean;
  /** Quadrado arredondado (lista de acolhidos no Figma). */
  quadrado?: boolean;
}) {
  return (
    <View
      style={[
        s.centro,
        {
          width: tamanho,
          height: tamanho,
          borderRadius: quadrado ? tamanho * 0.3 : tamanho / 2,
          backgroundColor: selecionado ? colors.primary : tom.fundo,
          borderWidth: selecionado ? 3 : 0,
          borderColor: colors.primarySoft,
        },
      ]}
    >
      <Text style={{ fontFamily: fonts.extrabold, fontSize: tamanho * 0.36, color: selecionado ? "#FFFFFF" : tom.cor }}>
        {iniciais}
      </Text>
    </View>
  );
}

export function CaixaIcone({
  icone,
  mci,
  tom,
  tamanho = 40,
}: {
  icone?: IconeFeather;
  mci?: IconeMCI;
  tom: Tom;
  tamanho?: number;
}) {
  const t = Math.round(tamanho * 0.55);
  return (
    <View style={[s.centro, { width: tamanho, height: tamanho, borderRadius: 12, backgroundColor: tom.fundo }]}>
      {mci ? (
        <MaterialCommunityIcons name={mci} size={t} color={tom.cor} />
      ) : (
        <Feather name={icone ?? "circle"} size={t} color={tom.cor} />
      )}
    </View>
  );
}

/* ---------- Entrada de dados ---------- */

export function Busca({ valor, onChange, placeholder }: { valor: string; onChange: (t: string) => void; placeholder: string }) {
  return (
    <View style={s.busca}>
      <Feather name="search" size={20} color={colors.muted} />
      <TextInput
        value={valor}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={s.buscaInput}
        autoCorrect={false}
        returnKeyType="search"
      />
      {valor.length > 0 && (
        <Pressable onPress={() => onChange("")} hitSlop={10} accessibilityLabel="Limpar busca">
          <Feather name="x" size={18} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );
}

/* ---------- Botões ---------- */

export function BotaoVoltar({ fechar, onPress }: { fechar?: boolean; onPress?: () => void }) {
  const navigation = useNavigation();
  return (
    <Pressable
      onPress={onPress ?? (() => navigation.goBack())}
      style={s.voltar}
      accessibilityLabel={fechar ? "Fechar" : "Voltar"}
      hitSlop={8}
    >
      <Feather name={fechar ? "x" : "chevron-left"} size={22} color={colors.text} />
    </Pressable>
  );
}

export function Cabecalho({
  titulo,
  subtitulo,
  fechar,
  onVoltar,
}: {
  titulo: string;
  subtitulo?: string;
  /** Mostra "X" no lugar da seta (telas de cadastro). */
  fechar?: boolean;
  onVoltar?: () => void;
}) {
  return (
    <View style={s.cabecalho}>
      <BotaoVoltar fechar={fechar} onPress={onVoltar} />
      <View style={{ flex: 1 }}>
        <Text style={s.cabecalhoTitulo}>{titulo}</Text>
        {subtitulo && <Subtitulo>{subtitulo}</Subtitulo>}
      </View>
    </View>
  );
}

/** Botão flutuante verde ("+ Entrada", "Cadastrar", "Novo usuário"). */
export function Fab({ texto, onPress, icone = "plus" }: { texto: string; onPress: () => void; icone?: IconeFeather }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.fab, pressed && s.pressionado]} accessibilityRole="button">
      <Feather name={icone} size={20} color="#FFFFFF" />
      <Text style={s.fabTexto}>{texto}</Text>
    </Pressable>
  );
}

/** Estado vazio de listas. */
export function Vazio({ texto }: { texto: string }) {
  return (
    <View style={[s.centro, { paddingVertical: 40, gap: 8 }]}>
      <Feather name="inbox" size={28} color={colors.muted} />
      <Text style={s.subtitulo}>{texto}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  titulo: { fontFamily: fonts.extrabold, color: colors.text },
  subtitulo: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  tituloSecao: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.text },
  link: { fontFamily: fonts.bold, fontSize: 14, color: colors.primary },
  linhaEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  centro: { alignItems: "center", justifyContent: "center" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  pressionado: { opacity: 0.75 },
  divisor: { height: 1, backgroundColor: colors.border },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipTexto: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  chipTextoAtivo: { fontFamily: fonts.bold, color: "#FFFFFF" },
  etiqueta: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, alignSelf: "flex-start" },
  etiquetaTexto: { fontFamily: fonts.bold, fontSize: 12 },
  busca: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buscaInput: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  voltar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 12 },
  cabecalhoTitulo: { fontFamily: fonts.bold, fontSize: 22, color: colors.text },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 18,
    paddingRight: 20,
    height: 52,
    borderRadius: 999,
    backgroundColor: colors.primary,
    elevation: 6,
    shadowColor: "#1F4F45",
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  fabTexto: { fontFamily: fonts.extrabold, fontSize: 15, color: "#FFFFFF" },
});

/* ---------- Componentes das telas da coordenação ---------- */

/** Cartão com título, explicação e interruptor ("Responsável pela despensa"). */
export function Interruptor({
  titulo,
  descricao,
  valor,
  onChange,
}: {
  titulo: string;
  descricao?: string;
  valor: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={[x.cartao, x.linha]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={x.titulo}>{titulo}</Text>
        {descricao && <Text style={x.descricao}>{descricao}</Text>}
      </View>
      <Switch
        value={valor}
        onValueChange={onChange}
        trackColor={{ false: "#D9DCD8", true: colors.primary }}
        thumbColor="#FFFFFF"
        accessibilityLabel={titulo}
      />
    </View>
  );
}

/** Linha de lista com ícone, título, subtítulo e seta (tela Gestão, Relatórios...). */
export function LinhaLista({
  titulo,
  subtitulo,
  icone,
  tom,
  onPress,
  direita,
  ultimo,
}: {
  titulo: string;
  subtitulo?: string;
  icone?: IconeFeather;
  tom?: Tom;
  onPress?: () => void;
  /** Substitui a seta (ex.: ícone de download, etiqueta). */
  direita?: ReactNode;
  ultimo?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [x.linhaLista, !ultimo && x.linhaListaBorda, pressed && { opacity: 0.6 }]}
      accessibilityRole={onPress ? "button" : undefined}
    >
      {icone && tom && <CaixaIcone icone={icone} tom={tom} tamanho={48} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={x.titulo}>{titulo}</Text>
        {subtitulo && <Text style={x.descricao} numberOfLines={1}>{subtitulo}</Text>}
      </View>
      {direita ?? (onPress ? <Feather name="chevron-right" size={20} color={colors.muted} /> : null)}
    </Pressable>
  );
}

/** Seletor segmentado: "Feminino | Masculino", "Mês | Trimestre | 2026". */
export function Segmentado<T extends string>({
  opcoes,
  valor,
  onChange,
  rotulos,
}: {
  opcoes: readonly T[];
  valor: T | null;
  onChange: (v: T) => void;
  rotulos?: Partial<Record<T, string>>;
}) {
  return (
    <View style={x.segmentado}>
      {opcoes.map((o) => {
        const ativo = o === valor;
        return (
          <Pressable
            key={o}
            onPress={() => onChange(o)}
            style={[x.segmento, ativo && x.segmentoAtivo]}
            accessibilityRole="button"
            accessibilityState={{ selected: ativo }}
          >
            <Text style={[x.segmentoTexto, ativo && x.segmentoTextoAtivo]}>{rotulos?.[o] ?? o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "Etapa 2 de 4 · Acolhimento e medida" com a barra de progresso em 4 partes. */
export function Etapas({ atual, total, nome }: { atual: number; total: number; nome: string }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={s.linhaEntre}>
        <Text style={x.descricao}>Etapa {atual} de {total}</Text>
        <Text style={[x.titulo, { color: colors.primary, fontSize: 14 }]}>{nome}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[x.etapa, i < atual && { backgroundColor: colors.primary }]} />
        ))}
      </View>
    </View>
  );
}

/** Rótulo de seção de formulário ("Perfil *", "Equipe de plantão"). */
export function Rotulo({ children }: { children: ReactNode }) {
  return <Text style={x.rotulo}>{children}</Text>;
}

/** Chips que quebram linha (perfis, equipes, município da vaga). */
export function GrupoChips({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}

/** Painel que sobe de baixo da tela ("Senha temporária gerada"). */
export function PainelInferior({
  visivel,
  onFechar,
  children,
}: {
  visivel: boolean;
  onFechar: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={onFechar}>
      <Pressable style={x.fundoModal} onPress={onFechar} accessibilityLabel="Fechar" />
      <View style={x.painel}>
        <View style={x.alca} />
        {children}
      </View>
    </Modal>
  );
}

/** Aviso em caixa azul-clara com ícone (ex.: "Uma senha temporária será gerada ao salvar."). */
export function Aviso({ icone = "info", children, tom }: { icone?: IconeFeather; children: ReactNode; tom: Tom }) {
  return (
    <View style={[x.aviso, { backgroundColor: tom.fundo }]}>
      <Feather name={icone} size={18} color={tom.cor} style={{ marginTop: 1 }} />
      <Text style={[x.descricao, { color: tom.cor, flex: 1, fontSize: 14 }]}>{children}</Text>
    </View>
  );
}

const x = StyleSheet.create({
  cartao: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  linha: { flexDirection: "row", alignItems: "center", gap: 12 },
  titulo: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  descricao: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  linhaLista: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  linhaListaBorda: { borderBottomWidth: 1, borderBottomColor: colors.border },
  segmentado: {
    flexDirection: "row",
    backgroundColor: "#ECE8E0",
    borderRadius: radius.md,
    padding: 4,
  },
  segmento: { flex: 1, alignItems: "center", justifyContent: "center", height: 44, borderRadius: 11 },
  segmentoAtivo: {
    backgroundColor: colors.surface,
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  segmentoTexto: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
  segmentoTextoAtivo: { fontFamily: fonts.semibold, color: colors.text },
  etapa: { flex: 1, height: 6, borderRadius: 3, backgroundColor: "#E6E1D8" },
  rotulo: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  fundoModal: { flex: 1, backgroundColor: "rgba(31, 42, 40, 0.35)" },
  painel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 16,
  },
  alca: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  aviso: { flexDirection: "row", gap: 10, padding: 14, borderRadius: radius.md },
});

