import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Tela } from "../../components/Tela";
import { Avatar, Busca, Cabecalho, Card, Chip, Etiqueta, LinhaRolavel, Vazio, Fab } from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import { EQUIPES, type UsuarioEquipe } from "../../data/tipos";
import type { TelaRaizProps } from "../../navigation/tipos";
import { colors, fonts } from "../../theme";
import { descricaoUsuario, iniciaisDe, situacao, tomDe } from "./comum";

const FILTROS: { rotulo: string; filtro: (u: UsuarioEquipe) => boolean }[] = [
  { rotulo: "Todos", filtro: (u) => u.ativo },
  { rotulo: "Educadoras", filtro: (u) => u.ativo && u.perfil === "educadora" },
  { rotulo: "Supervisoras", filtro: (u) => u.ativo && u.perfil === "supervisora" },
  { rotulo: "Bloqueados", filtro: (u) => u.ativo && Boolean(u.bloqueadoEm) },
  { rotulo: "Coordenação", filtro: (u) => u.ativo && u.perfil === "coordenacao" },
  { rotulo: "Desativados", filtro: (u) => !u.ativo },
];

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** 20 · Equipe e acessos. */
export function EquipeScreen({ navigation }: TelaRaizProps<"Equipe">) {
  const { equipe, recarregarEquipe } = useDados();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState(0);

  // Sempre que a tela aparece, busca a lista atualizada (bloqueios e pedidos mudam a toda hora).
  useFocusEffect(
    useCallback(() => {
      void recarregarEquipe().catch(() => undefined);
    }, [recarregarEquipe]),
  );

  const lista = useMemo(() => {
    const termo = normalizar(busca.trim());
    return equipe.filter(
      (u) => FILTROS[filtro].filtro(u) && (normalizar(u.nome).includes(termo) || u.usuario.includes(termo)),
    );
  }, [equipe, busca, filtro]);
  const ativos = equipe.filter((u) => u.ativo).length;

  return (
    <Tela flutuante={<Fab texto="Novo usuário" icone="user-plus" onPress={() => navigation.navigate("NovoUsuario")} />}>
      <Cabecalho titulo="Equipe e acessos" subtitulo={`${ativos} ${ativos === 1 ? "usuário" : "usuários"} · ${EQUIPES.length} equipes de plantão`} />
      <Busca valor={busca} onChange={setBusca} placeholder="Buscar pessoa ou usuário" />
      <LinhaRolavel>
        {FILTROS.map((f, i) => (
          <Chip key={f.rotulo} texto={f.rotulo} ativo={filtro === i} onPress={() => setFiltro(i)} />
        ))}
      </LinhaRolavel>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {lista.length === 0 && <Vazio texto="Ninguém encontrado." />}
        {lista.map((u, i) => {
          const s = situacao(u);
          return (
            <Pressable
              key={u.id}
              onPress={() => navigation.navigate("Usuario", { id: u.id })}
              style={({ pressed }) => [styles.linha, i < lista.length - 1 && styles.borda, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Avatar iniciais={iniciaisDe(u.nome)} tom={u.bloqueadoEm ? { cor: colors.danger, fundo: colors.dangerSoft } : tomDe(u.id)} tamanho={50} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.nome} numberOfLines={1}>{u.nome}</Text>
                <Text style={styles.sub} numberOfLines={1}>{descricaoUsuario(u)}</Text>
              </View>
              <Etiqueta texto={s.texto} tom={s.tom} />
            </Pressable>
          );
        })}
      </Card>
    </Tela>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
  borda: { borderBottomWidth: 1, borderBottomColor: colors.border },
  nome: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
});
