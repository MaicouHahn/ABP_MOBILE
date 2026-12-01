import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Tela } from "../../components/Tela";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { Cabecalho, Card, Rotulo } from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import { EQUIPES, ROTULO_PERFIL, type Municipio, type PerfilTipo } from "../../data/tipos";
import type { TelaRaizProps } from "../../navigation/tipos";
import { colors, fonts, radius } from "../../theme";

/** O que cada perfil pode fazer (a mesma regra que a API confere). */
const PERMISSOES: { rotulo: string; perfis: PerfilTipo[] }[] = [
  { rotulo: "Plantão e prontuários", perfis: ["educadora", "supervisora", "tecnica", "administrativo", "coordenacao"] },
  { rotulo: "Estoque e doações", perfis: ["supervisora", "administrativo", "coordenacao"] },
  { rotulo: "Equipe e acessos", perfis: ["coordenacao"] },
  { rotulo: "Cadastrar e desligar acolhidos", perfis: ["coordenacao"] },
  { rotulo: "Relatórios e auditoria", perfis: ["coordenacao"] },
];
const PERFIS = Object.keys(ROTULO_PERFIL) as PerfilTipo[];

/** Configurações: vagas, horários das equipes, contato da coordenação e o que cada perfil acessa. */
export function ConfiguracoesScreen(_: TelaRaizProps<"Configuracoes">) {
  const { config, atualizarConfig, equipe, acolhidos } = useDados();
  const [vagas, setVagas] = useState(config.vagas);
  const [dia, setDia] = useState(config.turnos.dia);
  const [noite, setNoite] = useState(config.turnos.noite);
  const [telefone, setTelefone] = useState(config.coordenacao.telefone);
  const [horario, setHorario] = useState(config.coordenacao.horario);
  const [salvando, setSalvando] = useState(false);

  const municipios = Object.keys(vagas) as Municipio[];
  const total = municipios.reduce((s, m) => s + vagas[m], 0);
  const ocupadas = (m: Municipio) => acolhidos.filter((a) => a.municipio === m).length;
  const mudou =
    JSON.stringify(vagas) !== JSON.stringify(config.vagas) ||
    dia !== config.turnos.dia || noite !== config.turnos.noite ||
    telefone !== config.coordenacao.telefone || horario !== config.coordenacao.horario;

  function mudarVagas(m: Municipio, delta: number) {
    setVagas({ ...vagas, [m]: Math.max(0, Math.min(200, vagas[m] + delta)) });
  }

  async function salvar() {
    setSalvando(true);
    try {
      await atualizarConfig({
        vagas,
        turnos: { dia: dia.trim(), noite: noite.trim() },
        coordenacao: { telefone: telefone.trim(), horario: horario.trim() },
      });
      Alert.alert("Configurações salvas", "As mudanças já valem para toda a equipe.");
    } catch (e) {
      Alert.alert("Não foi possível salvar", e instanceof Error ? e.message : "Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela>
      <Cabecalho titulo="Configurações" subtitulo="Perfis, equipes de plantão e vagas" />

      <Rotulo>Vagas por município · {total} no total</Rotulo>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {municipios.map((m, i) => (
          <View key={m} style={[styles.linha, i < municipios.length - 1 && styles.borda]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.titulo}>{m}</Text>
              <Text style={styles.sub}>{ocupadas(m)} ocupadas</Text>
            </View>
            <Pressable onPress={() => mudarVagas(m, -1)} style={styles.botao} accessibilityLabel={`Diminuir vagas em ${m}`}>
              <Feather name="minus" size={18} color={colors.primary} />
            </Pressable>
            <Text style={styles.numero}>{vagas[m]}</Text>
            <Pressable onPress={() => mudarVagas(m, 1)} style={[styles.botao, { backgroundColor: colors.primary }]} accessibilityLabel={`Aumentar vagas em ${m}`}>
              <Feather name="plus" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        ))}
      </Card>

      <Rotulo>Equipes de plantão</Rotulo>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <TextField label="Turno do dia" icon="sun" value={dia} onChangeText={setDia} placeholder="07h–19h" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Turno da noite" icon="moon" value={noite} onChangeText={setNoite} placeholder="19h–07h" />
        </View>
      </View>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {EQUIPES.map((e, i) => {
          const pessoas = equipe.filter((u) => u.ativo && u.equipe === e).length;
          return (
            <View key={e} style={[styles.linha, i < EQUIPES.length - 1 && styles.borda]}>
              <Text style={[styles.titulo, { flex: 1 }]}>{e}</Text>
              <Text style={styles.sub}>
                {e.startsWith("Dia") ? dia : noite} · {pessoas} {pessoas === 1 ? "pessoa" : "pessoas"}
              </Text>
            </View>
          );
        })}
      </Card>

      <Rotulo>Contato da coordenação</Rotulo>
      <Text style={styles.sub}>Aparece na tela “Esqueci minha senha”.</Text>
      <TextField label="Telefone" icon="phone" value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" />
      <TextField label="Horário de atendimento" icon="clock" value={horario} onChangeText={setHorario} placeholder="08h às 17h" />

      <Button title="Salvar configurações" icone="check" onPress={() => void salvar()} loading={salvando} disabled={!mudou} />

      <Rotulo>Perfis de acesso</Rotulo>
      <Text style={styles.sub}>
        Quem é “responsável pela despensa” também acessa Estoque e doações, mesmo sendo educadora ou equipe técnica.
      </Text>
      <Card style={{ gap: 12 }}>
        {PERFIS.map((p) => (
          <View key={p} style={{ gap: 6 }}>
            <Text style={styles.titulo}>{ROTULO_PERFIL[p]}</Text>
            <View style={styles.permissoes}>
              {PERMISSOES.map((perm) => {
                const pode = perm.perfis.includes(p);
                return (
                  <View key={perm.rotulo} style={[styles.permissao, pode ? styles.pode : styles.naoPode]}>
                    <Feather name={pode ? "check" : "x"} size={13} color={pode ? colors.primary : colors.muted} />
                    <Text style={[styles.permTexto, { color: pode ? colors.primary : colors.muted }]}>{perm.rotulo}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </Card>
    </Tela>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  borda: { borderBottomWidth: 1, borderBottomColor: colors.border },
  titulo: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  botao: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  numero: { width: 36, textAlign: "center", fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  permissoes: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  permissao: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  pode: { backgroundColor: colors.primarySoft },
  naoPode: { backgroundColor: "#ECE8E0" },
  permTexto: { fontFamily: fonts.medium, fontSize: 12 },
});
