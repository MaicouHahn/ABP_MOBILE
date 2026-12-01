import { useState } from "react";
import { Alert, Linking, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../../components/Tela";
import { Button } from "../../components/Button";
import {
  Avatar, Cabecalho, Card, Chip, Etiqueta, GrupoChips, Interruptor, PainelInferior, Rotulo,
} from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import { EQUIPES, ROTULO_PERFIL, type Equipe, type PerfilTipo, type UsuarioEquipe } from "../../data/tipos";
import {
  alterarUsuario, encerrarSessoes, gerarSenhaTemporaria, type SenhaGerada,
} from "../../services/api";
import type { TelaRaizProps } from "../../navigation/tipos";
import { colors, fonts, radius, tons } from "../../theme";
import { hora } from "../../utils/datas";
import { iniciaisDe, quandoFoi, situacao, tomDe } from "./comum";

const PERFIS = Object.keys(ROTULO_PERFIL) as PerfilTipo[];

/** "(48) 9 9876-4421" → "(48) 9 ••••-4421" */
const mascararCelular = (c: string) => c.replace(/\d{4}(?=-?\d{4}\D*$)/, "••••");

/** 21 · Usuário  +  22 · Senha temporária gerada. */
export function UsuarioScreen({ route }: TelaRaizProps<"Usuario">) {
  const { equipe } = useDados();
  const u = equipe.find((x) => x.id === route.params.id);
  if (!u) {
    return (
      <Tela>
        <Cabecalho titulo="Usuário" />
        <Text style={styles.sub}>Usuário não encontrado.</Text>
      </Tela>
    );
  }
  return <DetalheUsuario u={u} />;
}

function DetalheUsuario({ u }: { u: UsuarioEquipe }) {
  const { usuario: eu, atualizarNaEquipe, recarregarEquipe, config } = useDados();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [senha, setSenha] = useState<SenhaGerada | null>(null);
  const [editando, setEditando] = useState<"perfil" | "equipe" | null>(null);
  const sou = u.usuario === eu?.usuario;
  const s = situacao(u);
  const textoSituacao = u.bloqueadoEm
    ? `Bloqueado · ${u.tentativas} tentativas às ${hora(u.bloqueadoEm)}`
    : u.senhaTemporaria && u.senhaExpiraEm
      ? `Senha temporária · vale até ${quandoFoi(u.senhaExpiraEm).toLowerCase()}`
      : s.texto;

  /** Executa uma ação na API mostrando o carregamento e o erro, se houver. */
  async function executar(nome: string, acao: () => Promise<UsuarioEquipe | void>) {
    setOcupado(nome);
    try {
      const atualizado = await acao();
      if (atualizado) atualizarNaEquipe(atualizado);
    } catch (e) {
      Alert.alert("Não foi possível concluir", e instanceof Error ? e.message : "Tente de novo.");
    } finally {
      setOcupado(null);
    }
  }

  const alterar = (mudancas: Parameters<typeof alterarUsuario>[1]) =>
    executar("alterar", () => alterarUsuario(u.id, mudancas));

  function gerarSenha() {
    void executar("senha", async () => {
      const r = await gerarSenhaTemporaria(u.id);
      setSenha(r);
      void recarregarEquipe(); // o pedido de "Esqueci minha senha" sai da lista do Painel
      return r.usuario;
    });
  }

  function enviarSms() {
    if (!u.celular) return Alert.alert("Sem celular", "Cadastre o celular desta pessoa para enviar por SMS.");
    Alert.alert(
      "Enviar por SMS",
      `Gerar uma senha temporária nova e abrir o app de mensagens para ${u.nome.split(" ")[0]}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Gerar e enviar",
          onPress: () =>
            void executar("sms", async () => {
              const r = await gerarSenhaTemporaria(u.id);
              const texto = `Acolher: sua senha temporária é ${r.senhaTemporaria}. Vale por 24 h. Crie sua senha no primeiro acesso.`;
              await Linking.openURL(`sms:${u.celular!.replace(/\D/g, "")}?body=${encodeURIComponent(texto)}`);
              return r.usuario;
            }),
        },
      ],
    );
  }

  function confirmarEncerrar() {
    Alert.alert("Encerrar sessões", `${u.nome.split(" ")[0]} vai precisar entrar de novo em todos os celulares.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Encerrar", style: "destructive", onPress: () => void executar("sessoes", () => encerrarSessoes(u.id)) },
    ]);
  }

  function confirmarAtivo() {
    const desativar = u.ativo;
    Alert.alert(
      desativar ? "Desativar usuário" : "Reativar usuário",
      desativar
        ? `${u.nome} não vai mais conseguir entrar no app. Os registros que fez continuam guardados.`
        : `${u.nome} volta a poder entrar no app.`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: desativar ? "Desativar" : "Reativar", style: desativar ? "destructive" : "default", onPress: () => void alterar({ ativo: !desativar }) },
      ],
    );
  }

  const linhas: { rotulo: string; valor: string; editar?: "perfil" | "equipe" }[] = [
    { rotulo: "Perfil", valor: ROTULO_PERFIL[u.perfil], editar: sou ? undefined : "perfil" },
    { rotulo: "Equipe", valor: u.equipe ? `${u.equipe} · ${u.equipe.startsWith("Dia") ? config.turnos.dia : config.turnos.noite}` : "Sem equipe", editar: "equipe" },
    { rotulo: "Último acesso", valor: quandoFoi(u.ultimoAcesso) },
    { rotulo: "Celular", valor: u.celular ?? "Não informado" },
  ];

  return (
    <Tela>
      <Cabecalho titulo="Usuário" />

      <Card style={styles.perfil}>
        <Avatar iniciais={iniciaisDe(u.nome)} tom={u.bloqueadoEm ? tons.vermelho : tomDe(u.id)} tamanho={68} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.nome}>{u.nome}</Text>
          <Text style={styles.sub} numberOfLines={1}>
            @{u.usuario}{u.celular ? ` · ${mascararCelular(u.celular)}` : ""}
          </Text>
          <Etiqueta texto={textoSituacao} tom={s.tom} />
        </View>
      </Card>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {linhas.map((l, i) => (
          <Pressable
            key={l.rotulo}
            disabled={!l.editar}
            onPress={() => setEditando(l.editar ?? null)}
            style={[styles.info, i < linhas.length - 1 && styles.borda]}
            accessibilityRole={l.editar ? "button" : undefined}
            accessibilityHint={l.editar ? `Alterar ${l.rotulo.toLowerCase()}` : undefined}
          >
            <Text style={styles.infoRotulo}>{l.rotulo}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={styles.infoValor}>{l.valor}</Text>
              {l.editar && <Feather name="edit-2" size={14} color={colors.muted} />}
            </View>
          </Pressable>
        ))}
      </Card>

      <Interruptor
        titulo="Responsável pela despensa"
        descricao="Libera estoque e doações no app"
        valor={u.despensa}
        onChange={(v) => void alterar({ despensa: v })}
      />

      {u.ativo && (
        <>
          <Button title="Gerar senha temporária" icone="key" onPress={gerarSenha} loading={ocupado === "senha"} />
          <Button title="Enviar link por SMS" icone="smartphone" variante="secundario" onPress={enviarSms} loading={ocupado === "sms"} />
        </>
      )}

      <View style={{ flexDirection: "row", gap: 12 }}>
        <Pressable onPress={confirmarEncerrar} style={[styles.acao, styles.acaoNeutra]} accessibilityRole="button">
          <Feather name="log-out" size={18} color={colors.primary} />
          <Text style={[styles.acaoTexto, { color: colors.primary }]}>Encerrar sessões</Text>
        </Pressable>
        {!sou && (
          <Pressable onPress={confirmarAtivo} style={[styles.acao, u.ativo ? styles.acaoPerigo : styles.acaoNeutra]} accessibilityRole="button">
            <Feather name={u.ativo ? "slash" : "rotate-ccw"} size={18} color={u.ativo ? colors.danger : colors.primary} />
            <Text style={[styles.acaoTexto, { color: u.ativo ? colors.danger : colors.primary }]}>{u.ativo ? "Desativar" : "Reativar"}</Text>
          </Pressable>
        )}
      </View>

      {/* 22 · Senha temporária gerada */}
      <PainelInferior visivel={senha !== null} onFechar={() => setSenha(null)}>
        <View style={styles.okIcone}>
          <Feather name="check" size={28} color={colors.primary} />
        </View>
        <Text style={styles.sheetTitulo}>Senha temporária gerada</Text>
        <Text style={[styles.sub, { textAlign: "center", fontSize: 15 }]}>
          Entregue para {u.nome.split(" ")[0]} na troca de plantão. {u.perfil === "educadora" ? "Ela" : "A pessoa"} vai criar uma nova senha no primeiro acesso.
        </Text>
        <View style={styles.caixaSenha}>
          <Text style={styles.senha} selectable>{senha?.senhaTemporaria}</Text>
          <Pressable
            onPress={() => void Share.share({ message: senha?.senhaTemporaria ?? "" })}
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            accessibilityLabel="Copiar ou compartilhar a senha"
          >
            <Feather name="copy" size={18} color={colors.primary} />
            <Text style={[styles.acaoTexto, { color: colors.primary }]}>Copiar</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 20 }}>
          <Text style={styles.check}>✓ Vale por 24 h</Text>
          <Text style={styles.check}>✓ Conta desbloqueada</Text>
        </View>
        <Button title="Concluir" onPress={() => setSenha(null)} />
      </PainelInferior>

      {/* Alterar perfil ou equipe */}
      <PainelInferior visivel={editando !== null} onFechar={() => setEditando(null)}>
        <Rotulo>{editando === "perfil" ? "Perfil" : "Equipe de plantão"}</Rotulo>
        <GrupoChips>
          {editando === "perfil" &&
            PERFIS.map((p) => (
              <Chip key={p} texto={ROTULO_PERFIL[p]} ativo={u.perfil === p} onPress={() => { setEditando(null); void alterar({ perfil: p }); }} />
            ))}
          {editando === "equipe" && (
            <>
              {EQUIPES.map((e: Equipe) => (
                <Chip key={e} texto={e} ativo={u.equipe === e} onPress={() => { setEditando(null); void alterar({ equipe: e }); }} />
              ))}
              <Chip texto="Sem equipe" ativo={u.equipe === null} onPress={() => { setEditando(null); void alterar({ equipe: null }); }} />
            </>
          )}
        </GrupoChips>
      </PainelInferior>
    </Tela>
  );
}

const styles = StyleSheet.create({
  perfil: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20 },
  nome: { fontFamily: fonts.bold, fontSize: 22, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  info: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 15 },
  borda: { borderBottomWidth: 1, borderBottomColor: colors.border },
  infoRotulo: { fontFamily: fonts.regular, fontSize: 16, color: colors.muted },
  infoValor: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  acao: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: radius.md,
  },
  acaoNeutra: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  acaoPerigo: { backgroundColor: colors.dangerSoft },
  acaoTexto: { fontFamily: fonts.semibold, fontSize: 16 },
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
  senha: { fontFamily: fonts.bold, fontSize: 26, color: colors.text, letterSpacing: 0.5 },
  check: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
});
