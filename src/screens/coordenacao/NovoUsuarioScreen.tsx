import { useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../../components/Tela";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { Aviso, Cabecalho, Chip, GrupoChips, Interruptor, PainelInferior, Rotulo } from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import { EQUIPES, ROTULO_PERFIL, type Equipe, type PerfilTipo } from "../../data/tipos";
import { criarUsuario, type SenhaGerada } from "../../services/api";
import type { TelaRaizProps } from "../../navigation/tipos";
import { colors, fonts, radius, tons } from "../../theme";

const PERFIS = Object.keys(ROTULO_PERFIL) as PerfilTipo[];

/** "Tainá Pereira" → "taina.pereira" */
function sugerirUsuario(nome: string) {
  const partes = nome
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z\s]/g, "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "";
  return partes.length === 1 ? partes[0] : `${partes[0]}.${partes[partes.length - 1]}`;
}

/** Máscara: "48998761234" → "(48) 9 9876-1234" */
function mascararCelular(texto: string) {
  const d = texto.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 3) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
}

/** 23 · Novo usuário: já sai com senha temporária (troca obrigatória no primeiro acesso). */
export function NovoUsuarioScreen({ navigation }: TelaRaizProps<"NovoUsuario">) {
  const { recarregarEquipe } = useDados();
  const [nome, setNome] = useState("");
  const [usuario, setUsuario] = useState("");
  const [usuarioEditado, setUsuarioEditado] = useState(false);
  const [celular, setCelular] = useState("");
  const [perfil, setPerfil] = useState<PerfilTipo>("educadora");
  const [equipe, setEquipe] = useState<Equipe | null>(null);
  const [despensa, setDespensa] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [gerada, setGerada] = useState<SenhaGerada | null>(null);

  async function criar() {
    if (!nome.trim()) return setErro("Informe o nome completo.");
    if (!usuario.trim()) return setErro("Informe o usuário.");
    setErro(null);
    setSalvando(true);
    try {
      const r = await criarUsuario({
        nome: nome.trim(),
        usuario: usuario.trim(),
        celular: celular.trim() || undefined,
        perfil,
        equipe,
        despensa,
      });
      await recarregarEquipe().catch(() => undefined);
      setGerada(r);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível criar o usuário.");
    } finally {
      setSalvando(false);
    }
  }

  function concluir() {
    setGerada(null);
    navigation.goBack();
  }

  return (
    <Tela>
      <Cabecalho titulo="Novo usuário" fechar />

      <TextField
        label="Nome completo *"
        value={nome}
        onChangeText={(t) => {
          setNome(t);
          if (!usuarioEditado) setUsuario(sugerirUsuario(t));
        }}
        placeholder="Ex.: Tainá Pereira"
        autoCapitalize="words"
      />
      <TextField
        label="Usuário"
        icon="user"
        value={usuario}
        onChangeText={(t) => {
          setUsuario(t.toLowerCase().replace(/\s/g, ""));
          setUsuarioEditado(true);
        }}
        placeholder="nome.sobrenome"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextField
        label="Celular"
        icon="smartphone"
        value={celular}
        onChangeText={(t) => setCelular(mascararCelular(t))}
        placeholder="(48) 9 0000-0000"
        keyboardType="phone-pad"
      />

      <Rotulo>Perfil *</Rotulo>
      <GrupoChips>
        {PERFIS.map((p) => (
          <Chip key={p} texto={ROTULO_PERFIL[p]} ativo={perfil === p} onPress={() => setPerfil(p)} />
        ))}
      </GrupoChips>

      <Rotulo>Equipe de plantão</Rotulo>
      <GrupoChips>
        {EQUIPES.map((e) => (
          <Chip key={e} texto={e} ativo={equipe === e} onPress={() => setEquipe(equipe === e ? null : e)} />
        ))}
      </GrupoChips>

      <Interruptor
        titulo="Responsável pela despensa"
        descricao="Libera estoque e doações no app"
        valor={despensa}
        onChange={setDespensa}
      />

      <Aviso icone="key" tom={tons.azul}>
        Uma senha temporária será gerada ao salvar. A troca é obrigatória no primeiro acesso.
      </Aviso>

      {erro && <Text style={styles.erro}>{erro}</Text>}
      <Button title="Criar usuário" icone="check" onPress={() => void criar()} loading={salvando} />

      <PainelInferior visivel={gerada !== null} onFechar={concluir}>
        <View style={styles.okIcone}>
          <Feather name="check" size={28} color={colors.primary} />
        </View>
        <Text style={styles.sheetTitulo}>Usuário criado</Text>
        <Text style={styles.texto}>
          Entregue a senha temporária para {gerada?.usuario.nome.split(" ")[0]}. No primeiro acesso, ela cria uma senha própria.
        </Text>
        <View style={styles.linhaInfo}>
          <Text style={styles.rotuloInfo}>Usuário</Text>
          <Text style={styles.valorInfo}>{gerada?.usuario.usuario}</Text>
        </View>
        <View style={styles.caixaSenha}>
          <Text style={styles.senha} selectable>{gerada?.senhaTemporaria}</Text>
          <Pressable
            onPress={() => void Share.share({ message: `Usuário: ${gerada?.usuario.usuario}\nSenha temporária: ${gerada?.senhaTemporaria}` })}
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            accessibilityLabel="Copiar ou compartilhar a senha"
          >
            <Feather name="copy" size={18} color={colors.primary} />
            <Text style={styles.copiar}>Copiar</Text>
          </Pressable>
        </View>
        <Text style={[styles.texto, { fontSize: 13 }]}>✓ Vale por 24 h</Text>
        <Button title="Concluir" onPress={concluir} />
      </PainelInferior>
    </Tela>
  );
}

const styles = StyleSheet.create({
  erro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
  okIcone: {
    alignSelf: "center",
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  sheetTitulo: { fontFamily: fonts.bold, fontSize: 22, color: colors.text, textAlign: "center" },
  texto: { fontFamily: fonts.regular, fontSize: 15, color: colors.muted, textAlign: "center" },
  linhaInfo: { flexDirection: "row", justifyContent: "space-between" },
  rotuloInfo: { fontFamily: fonts.regular, fontSize: 15, color: colors.muted },
  valorInfo: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  caixaSenha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  senha: { fontFamily: fonts.bold, fontSize: 26, color: colors.text },
  copiar: { fontFamily: fonts.semibold, fontSize: 16, color: colors.primary },
});
