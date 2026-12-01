import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { Tela } from "../../components/Tela";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import {
  Avatar, Cabecalho, Card, CaixaIcone, Chip, Etapas, Etiqueta, GrupoChips, Interruptor, PainelInferior, Rotulo, Segmentado,
} from "../../components/ui";
import { useDados } from "../../data/DadosContext";
import {
  DOCUMENTOS_CADASTRO, VAGAS, type EdicaoAcolhido, type EstagioMedida, type Municipio, type NovoAcolhido,
} from "../../data/tipos";
import type { TelaRaizProps } from "../../navigation/tipos";
import { colors, fonts, radius, tons } from "../../theme";
import { dataBR, lerDataBR, mascaraData } from "../../utils/datas";
import { anosCompletos } from "./comum";

const NOMES_ETAPAS = ["Identificação", "Acolhimento e medida", "Saúde", "Documentos e acesso"];
const MUNICIPIOS = Object.keys(VAGAS) as Municipio[];
const ESTAGIOS: EstagioMedida[] = ["Em análise", "Retorno à família", "Família extensa", "Destituição · adoção"];
const ENCAMINHAMENTOS = [
  "Conselho Tutelar · Criciúma",
  "Conselho Tutelar · Siderópolis",
  "Conselho Tutelar · Nova Veneza",
  "Vara da Infância e Juventude · Criciúma",
  "Ministério Público",
];
const UBS = ["UBS Centro · Criciúma", "UBS Próspera · Criciúma", "UBS Centro · Siderópolis", "UBS Centro · Nova Veneza"];

type Medicacao = NovoAcolhido["medicacoes"][number];

const emBreve = (titulo: string) =>
  Alert.alert(titulo, "Fotos e arquivos ainda não são guardados pelo app. Por enquanto, marque o documento como anexado quando ele estiver na pasta física.");

/** Campo que abre uma lista de opções (Encaminhado por, UBS de referência). */
function CampoLista({ label, valor, placeholder, onPress }: { label: string; valor: string; placeholder: string; onPress: () => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={onPress} style={styles.caixa} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[styles.valorCampo, !valor && { color: colors.muted }]} numberOfLines={1}>{valor || placeholder}</Text>
        <Feather name="chevron-down" size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
}

/**
 * 16–19 · Cadastrar acolhido em 4 etapas. Os dados só vão para o banco no "Concluir cadastro".
 * Com `acolhidoId`, a mesma tela edita o prontuário (coordenação).
 */
export function CadastrarAcolhidoScreen({ navigation, route }: TelaRaizProps<"CadastrarAcolhido">) {
  const { acolhidos, adicionarAcolhido, editarAcolhido, buscarAcolhido, config } = useDados();
  const existente = route.params?.acolhidoId ? buscarAcolhido(route.params.acolhidoId) : undefined;
  const editando = Boolean(existente);
  const vagas = config.vagas ?? VAGAS;
  const [etapa, setEtapa] = useState(1);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [lista, setLista] = useState<{ titulo: string; opcoes: string[]; escolher: (v: string) => void } | null>(null);

  // Etapa 1 (na edição, tudo começa com os dados atuais)
  const [nome, setNome] = useState(existente?.nome ?? "");
  const [apelido, setApelido] = useState(existente?.apelido ?? "");
  const [nascimento, setNascimento] = useState(existente?.nascimento ? dataBR(existente.nascimento) : "");
  const [sexo, setSexo] = useState<"Feminino" | "Masculino" | null>(
    existente?.sexo === "F" ? "Feminino" : existente?.sexo === "M" ? "Masculino" : null,
  );
  const [cpf, setCpf] = useState("");
  const [certidao, setCertidao] = useState("");
  // Etapa 2
  const [acolhidoEm, setAcolhidoEm] = useState(dataBR(existente?.acolhidoEm ?? new Date()));
  const [encaminhadoPor, setEncaminhadoPor] = useState(existente?.encaminhadoPor ?? "");
  const [municipio, setMunicipio] = useState<Municipio | null>(existente?.municipio ?? null);
  const [processo, setProcesso] = useState(existente?.processo ?? "");
  const [estagio, setEstagio] = useState<EstagioMedida>(existente?.estagio ?? "Em análise");
  const [temIrmao, setTemIrmao] = useState(false);
  const [irmaoId, setIrmaoId] = useState<string | null>(null);
  // Etapa 3
  const [alergias, setAlergias] = useState<string[]>(
    existente?.alergias?.length ? existente.alergias : existente?.alergia ? existente.alergia.split(/,\s*/) : [],
  );
  const [novaAlergia, setNovaAlergia] = useState<string | null>(null);
  const [medicacoes, setMedicacoes] = useState<Medicacao[]>(existente?.medicacoes ?? []);
  const [medicacaoAberta, setMedicacaoAberta] = useState<{ indice: number | null; m: Medicacao } | null>(null);
  const [cartaoSus, setCartaoSus] = useState(existente?.cartaoSus ?? "");
  const [ubs, setUbs] = useState(existente?.ubs ?? "");
  const [cuidados, setCuidados] = useState(existente?.comportamento ?? "");
  const [escola, setEscola] = useState(existente?.escola ?? "");
  // Etapa 4
  const [documentos, setDocumentos] = useState<string[]>(
    (existente?.documentos ?? []).filter((d) => (DOCUMENTOS_CADASTRO as readonly string[]).includes(d)),
  );
  const [visivelEquipe, setVisivelEquipe] = useState(existente?.visivelEquipe ?? true);
  const [permitePdf, setPermitePdf] = useState(existente?.permitePdf ?? true);

  const dataNascimento = lerDataBR(nascimento);
  const idade = dataNascimento ? anosCompletos(dataNascimento) : null;
  const ocupadas = useMemo(() => {
    const contagem: Record<string, number> = {};
    for (const a of acolhidos) contagem[a.municipio] = (contagem[a.municipio] ?? 0) + 1;
    return contagem;
  }, [acolhidos]);

  /** Confere a etapa atual. Devolve a mensagem de erro ou null. */
  function conferir(): string | null {
    if (editando) {
      // Na edição, os acolhidos antigos podem não ter todos os campos: só confere o que foi preenchido.
      if (etapa === 1 && !nome.trim()) return "Informe o nome completo.";
      if (etapa === 1 && nascimento && !dataNascimento) return "Data de nascimento inválida (DD/MM/AAAA).";
      if (etapa === 1 && idade !== null && idade >= 18) return "A casa acolhe só crianças e adolescentes (até 17 anos).";
      if (etapa === 2 && !lerDataBR(acolhidoEm)) return "Informe a data de acolhimento (DD/MM/AAAA).";
      return null;
    }
    if (etapa === 1) {
      if (!nome.trim()) return "Informe o nome completo.";
      if (!dataNascimento) return "Informe a data de nascimento (DD/MM/AAAA).";
      if (dataNascimento > new Date()) return "A data de nascimento está no futuro.";
      if (idade !== null && idade >= 18) return "A casa acolhe só crianças e adolescentes (até 17 anos).";
      if (!sexo) return "Informe o sexo.";
    }
    if (etapa === 2) {
      if (!lerDataBR(acolhidoEm)) return "Informe a data de acolhimento (DD/MM/AAAA).";
      if (!encaminhadoPor) return "Informe quem encaminhou.";
      if (!municipio) return "Escolha o município da vaga.";
      if (!processo.trim()) return "Informe o nº do processo ou guia.";
      if (temIrmao && !irmaoId) return "Escolha o irmão ou desligue “Grupo de irmãos”.";
    }
    return null;
  }

  function avancar() {
    const problema = conferir();
    if (problema) return setErro(problema);
    setErro(null);
    if (etapa < 4) setEtapa(etapa + 1);
    else void concluir();
  }

  function voltar() {
    setErro(null);
    if (etapa > 1) return setEtapa(etapa - 1);
    navigation.goBack();
  }

  async function salvarEdicao() {
    if (!existente) return;
    setSalvando(true);
    try {
      const m: EdicaoAcolhido = {
        nome: nome.trim(),
        apelido: apelido.trim(),
        acolhidoEm: lerDataBR(acolhidoEm)!,
        alergias,
        medicacoes,
        cartaoSus: cartaoSus.trim(),
        ubs,
        cuidados: cuidados.trim(),
        escola: escola.trim(),
        documentos,
        visivelEquipe,
        permitePdf,
      };
      if (dataNascimento) m.nascimento = dataNascimento;
      // Acolhidos antigos não têm estágio: só grava se já tinha ou se alguém escolheu outro.
      if (existente.estagio || estagio !== "Em análise") m.estagio = estagio;
      if (sexo) m.sexo = sexo === "Feminino" ? "F" : "M";
      if (municipio) m.municipio = municipio;
      if (encaminhadoPor) m.encaminhadoPor = encaminhadoPor;
      if (processo.trim()) m.processo = processo.trim();
      if (cpf.trim()) m.cpf = cpf.trim();
      if (certidao.trim()) m.certidao = certidao.trim();
      await editarAcolhido(existente.id, m);
      Alert.alert("Dados salvos", `O prontuário de ${nome.trim()} foi atualizado.`);
      navigation.goBack();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  async function concluir() {
    if (editando) return salvarEdicao();
    setSalvando(true);
    try {
      const novo = await adicionarAcolhido({
        nome: nome.trim(),
        apelido: apelido.trim() || undefined,
        nascimento: dataNascimento!,
        sexo: sexo === "Feminino" ? "F" : "M",
        cpf: cpf.trim() || undefined,
        certidao: certidao.trim() || undefined,
        acolhidoEm: lerDataBR(acolhidoEm)!,
        encaminhadoPor,
        municipio: municipio!,
        processo: processo.trim(),
        estagio,
        irmaoId: temIrmao && irmaoId ? irmaoId : undefined,
        alergias,
        medicacoes,
        cartaoSus: cartaoSus.trim() || undefined,
        ubs: ubs || undefined,
        cuidados: cuidados.trim() || undefined,
        escola: escola.trim() || undefined,
        documentos,
        visivelEquipe,
        permitePdf,
      });
      Alert.alert("Cadastro concluído", `${novo.nome} foi cadastrado(a) e já aparece em Acolhidos.`);
      navigation.replace("Prontuario", { acolhidoId: novo.id });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível concluir o cadastro.");
      setSalvando(false);
    }
  }

  function salvarMedicacao() {
    if (!medicacaoAberta) return;
    const { indice, m } = medicacaoAberta;
    if (!m.nome.trim() || !m.posologia.trim()) return Alert.alert("Medicação", "Informe o nome e a posologia.");
    if (m.proximoHorario && !/^([01]\d|2[0-3]):[0-5]\d$/.test(m.proximoHorario)) {
      return Alert.alert("Medicação", "Horário no formato HH:MM, por exemplo 08:00.");
    }
    const limpa = { nome: m.nome.trim(), posologia: m.posologia.trim(), proximoHorario: m.proximoHorario || undefined };
    setMedicacoes((atual) => (indice === null ? [...atual, limpa] : atual.map((x, i) => (i === indice ? limpa : x))));
    setMedicacaoAberta(null);
  }

  return (
    <Tela>
      <Cabecalho titulo={editando ? "Editar acolhido" : "Cadastrar acolhido"} fechar={etapa === 1} onVoltar={voltar} />
      <Etapas atual={etapa} total={4} nome={NOMES_ETAPAS[etapa - 1]} />

      {etapa === 1 && (
        <>
          <Pressable onPress={() => emBreve("Adicionar foto")} style={styles.foto} accessibilityRole="button">
            <View style={styles.fotoCirculo}>
              <Feather name="camera" size={24} color={colors.muted} />
            </View>
            <View style={{ gap: 2 }}>
              <Text style={styles.fotoTitulo}>Adicionar foto</Text>
              <Text style={styles.sub}>Tirar foto ou escolher da galeria</Text>
            </View>
          </Pressable>
          <TextField label="Nome completo *" value={nome} onChangeText={setNome} placeholder="Nome e sobrenome" autoCapitalize="words" />
          <TextField label="Como prefere ser chamado" value={apelido} onChangeText={setApelido} placeholder="Apelido ou nome social" />
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Data de nascimento *</Text>
            <View style={styles.caixa}>
              <Feather name="calendar" size={20} color={colors.muted} />
              <TextInput
                style={styles.input}
                value={nascimento}
                onChangeText={(t) => setNascimento(mascaraData(t))}
                placeholder="DD/MM/AAAA"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                accessibilityLabel="Data de nascimento"
              />
              {idade !== null && idade >= 0 && (
                <Etiqueta texto={idade === 0 ? "bebê" : `${idade} ${idade === 1 ? "ano" : "anos"}`} tom={tons.verde} />
              )}
            </View>
          </View>
          <Rotulo>Sexo *</Rotulo>
          <Segmentado opcoes={["Feminino", "Masculino"] as const} valor={sexo} onChange={setSexo} />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <TextField label="CPF" value={cpf} onChangeText={setCpf} placeholder="000.000.000-00" keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Certidão" value={certidao} onChangeText={setCertidao} placeholder="Matrícula" />
            </View>
          </View>
        </>
      )}

      {etapa === 2 && (
        <>
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Data de acolhimento *</Text>
            <View style={styles.caixa}>
              <Feather name="calendar" size={20} color={colors.muted} />
              <TextInput
                style={styles.input}
                value={acolhidoEm}
                onChangeText={(t) => setAcolhidoEm(mascaraData(t))}
                placeholder="DD/MM/AAAA"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                accessibilityLabel="Data de acolhimento"
              />
            </View>
          </View>
          <CampoLista
            label="Encaminhado por *"
            valor={encaminhadoPor}
            placeholder="Escolha quem encaminhou"
            onPress={() => setLista({ titulo: "Encaminhado por", opcoes: ENCAMINHAMENTOS, escolher: setEncaminhadoPor })}
          />
          <Rotulo>Município da vaga *</Rotulo>
          <GrupoChips>
            {MUNICIPIOS.map((m) => (
              <Chip
                key={m}
                texto={`${m} · ${ocupadas[m] ?? 0}/${vagas[m]}`}
                ativo={municipio === m}
                onPress={() => setMunicipio(m)}
              />
            ))}
          </GrupoChips>
          <TextField label="Nº do processo / guia *" value={processo} onChangeText={setProcesso} placeholder="0000000-00.0000.8.24.0020" />
          <Rotulo>Estágio da medida *</Rotulo>
          <GrupoChips>
            {ESTAGIOS.map((e) => (
              <Chip key={e} texto={e} ativo={estagio === e} onPress={() => setEstagio(e)} />
            ))}
          </GrupoChips>
          {!editando && (
            <Interruptor titulo="Grupo de irmãos" descricao="Vincular a outro acolhido" valor={temIrmao} onChange={setTemIrmao} />
          )}
          {!editando && temIrmao && (
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              {acolhidos.map((a, i) => (
                <Pressable
                  key={a.id}
                  onPress={() => setIrmaoId(a.id)}
                  style={[styles.irmao, i < acolhidos.length - 1 && styles.borda]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: irmaoId === a.id }}
                >
                  <Avatar iniciais={a.iniciais} tom={a.tom} tamanho={36} quadrado />
                  <Text style={[styles.valorCampo, { flex: 1 }]}>{a.nome} · {a.idade}</Text>
                  <Feather name={irmaoId === a.id ? "check-circle" : "circle"} size={20} color={irmaoId === a.id ? colors.primary : colors.border} />
                </Pressable>
              ))}
            </Card>
          )}
        </>
      )}

      {etapa === 3 && (
        <>
          <Rotulo>Alergias e restrições</Rotulo>
          <GrupoChips>
            {alergias.map((a) => (
              <Pressable key={a} onPress={() => setAlergias(alergias.filter((x) => x !== a))} accessibilityLabel={`Remover ${a}`}>
                <View style={styles.alergia}>
                  <Text style={styles.alergiaTexto}>{a}</Text>
                  <Feather name="x" size={14} color={colors.danger} />
                </View>
              </Pressable>
            ))}
            {novaAlergia === null ? (
              <Chip texto="+ Adicionar" onPress={() => setNovaAlergia("")} />
            ) : (
              <TextInput
                autoFocus
                value={novaAlergia}
                onChangeText={setNovaAlergia}
                placeholder="Ex.: Dipirona"
                placeholderTextColor={colors.muted}
                style={styles.alergiaInput}
                returnKeyType="done"
                onSubmitEditing={() => {
                  const v = novaAlergia.trim();
                  if (v && !alergias.includes(v)) setAlergias([...alergias, v]);
                  setNovaAlergia(null);
                }}
                onBlur={() => setNovaAlergia(null)}
              />
            )}
          </GrupoChips>

          <Rotulo>Medicações de uso contínuo</Rotulo>
          {medicacoes.map((m, i) => (
            <Card key={`${m.nome}${i}`} style={styles.medicacao} onPress={() => setMedicacaoAberta({ indice: i, m: { ...m } })}>
              <CaixaIcone mci="pill" tom={tons.verde} tamanho={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.valorCampo}>{m.nome}</Text>
                <Text style={styles.sub}>{m.posologia}{m.proximoHorario ? ` · ${m.proximoHorario}` : ""}</Text>
              </View>
              <Feather name="chevron-right" size={20} color={colors.muted} />
            </Card>
          ))}
          <Pressable
            onPress={() => setMedicacaoAberta({ indice: null, m: { nome: "", posologia: "", proximoHorario: "" } })}
            style={styles.tracejado}
            accessibilityRole="button"
          >
            <Feather name="plus" size={20} color={colors.primary} />
            <Text style={styles.tracejadoTexto}>Adicionar medicação</Text>
          </Pressable>

          <TextField label="Cartão SUS" value={cartaoSus} onChangeText={setCartaoSus} placeholder="000 0000 0000 0000" keyboardType="number-pad" />
          <CampoLista
            label="UBS de referência"
            valor={ubs}
            placeholder="Escolha a UBS"
            onPress={() => setLista({ titulo: "UBS de referência", opcoes: UBS, escolher: setUbs })}
          />
          <TextField label="Cuidados e observações" value={cuidados} onChangeText={setCuidados} placeholder="Rotina, sono, alimentação, como acalmar…" multiline />
          <TextField label="Escola (série e turno)" value={escola} onChangeText={setEscola} placeholder="Ex.: 4º ano · E.E.B. · matutino" />
        </>
      )}

      {etapa === 4 && (
        <>
          <Pressable onPress={() => emBreve("Fotografar documento")} style={styles.documentoFoto} accessibilityRole="button">
            <CaixaIcone icone="camera" tom={tons.verde} tamanho={56} />
            <Text style={styles.fotoTitulo2}>Fotografar documento</Text>
            <Text style={styles.sub}>ou escolher arquivo · PDF, JPG</Text>
          </Pressable>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {DOCUMENTOS_CADASTRO.map((d, i) => {
              const anexado = documentos.includes(d);
              return (
                <Pressable
                  key={d}
                  onPress={() => setDocumentos(anexado ? documentos.filter((x) => x !== d) : [...documentos, d])}
                  style={[styles.documento, i < DOCUMENTOS_CADASTRO.length - 1 && styles.borda]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: anexado }}
                >
                  <View style={[styles.docIcone, anexado ? { backgroundColor: colors.primarySoft } : { backgroundColor: "#ECE8E0" }]}>
                    <Feather name={anexado ? "check" : "file"} size={20} color={anexado ? colors.primary : colors.muted} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.valorCampo}>{d}</Text>
                    <Text style={styles.sub}>{anexado ? "Anexado" : "Pendente"}</Text>
                  </View>
                  {!anexado && <Etiqueta texto="falta" tom={tons.amarelo} />}
                </Pressable>
              );
            })}
          </Card>
          <Rotulo>Quem pode ver o prontuário</Rotulo>
          <Interruptor titulo="Educadoras e supervisoras" descricao="Rotina, saúde, alergias e medicações" valor={visivelEquipe} onChange={setVisivelEquipe} />
          <Interruptor titulo="Permitir download do PDF" descricao="Com marca d’água e registro na auditoria" valor={permitePdf} onChange={setPermitePdf} />
        </>
      )}

      {erro && <Text style={styles.erro}>{erro}</Text>}
      <Button
        title={etapa < 4 ? "Continuar" : editando ? "Salvar alterações" : "Concluir cadastro"}
        icone={etapa < 4 ? undefined : "check"}
        onPress={avancar}
        loading={salvando}
      />

      {/* Lista de opções (Encaminhado por, UBS) */}
      <PainelInferior visivel={lista !== null} onFechar={() => setLista(null)}>
        <Rotulo>{lista?.titulo}</Rotulo>
        {lista?.opcoes.map((o) => (
          <Pressable
            key={o}
            onPress={() => {
              lista.escolher(o);
              setLista(null);
            }}
            style={styles.opcao}
          >
            <Text style={styles.valorCampo}>{o}</Text>
          </Pressable>
        ))}
      </PainelInferior>

      {/* Adicionar / editar medicação */}
      <PainelInferior visivel={medicacaoAberta !== null} onFechar={() => setMedicacaoAberta(null)}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <MaterialCommunityIcons name="pill" size={22} color={colors.primary} />
          <Rotulo>{medicacaoAberta?.indice === null ? "Nova medicação" : "Editar medicação"}</Rotulo>
        </View>
        {medicacaoAberta && (
          <>
            <TextField
              label="Medicamento *"
              value={medicacaoAberta.m.nome}
              onChangeText={(t) => setMedicacaoAberta({ ...medicacaoAberta, m: { ...medicacaoAberta.m, nome: t } })}
              placeholder="Ex.: Sulfato ferroso 25 mg/ml"
            />
            <TextField
              label="Posologia *"
              value={medicacaoAberta.m.posologia}
              onChangeText={(t) => setMedicacaoAberta({ ...medicacaoAberta, m: { ...medicacaoAberta.m, posologia: t } })}
              placeholder="Ex.: 10 gotas · 1x ao dia · até 27/01/2027"
            />
            <TextField
              label="Horário (HH:MM)"
              value={medicacaoAberta.m.proximoHorario ?? ""}
              onChangeText={(t) => {
                const d = t.replace(/\D/g, "").slice(0, 4);
                const h = d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
                setMedicacaoAberta({ ...medicacaoAberta, m: { ...medicacaoAberta.m, proximoHorario: h } });
              }}
              placeholder="08:00"
              keyboardType="number-pad"
            />
            <Button title="Salvar medicação" icone="check" onPress={salvarMedicacao} />
            {medicacaoAberta.indice !== null && (
              <Pressable
                onPress={() => {
                  setMedicacoes(medicacoes.filter((_, i) => i !== medicacaoAberta.indice));
                  setMedicacaoAberta(null);
                }}
                style={{ alignSelf: "center" }}
              >
                <Text style={[styles.tracejadoTexto, { color: colors.danger }]}>Remover medicação</Text>
              </Pressable>
            )}
          </>
        )}
      </PainelInferior>
    </Tela>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.bold, fontSize: 13, color: colors.muted },
  sub: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  caixa: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    height: 54,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  valorCampo: { flex: 1, fontFamily: fonts.medium, fontSize: 16, color: colors.text },
  foto: { flexDirection: "row", alignItems: "center", gap: 16 },
  fotoCirculo: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  fotoTitulo: { fontFamily: fonts.semibold, fontSize: 17, color: colors.primary },
  fotoTitulo2: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text },
  irmao: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  borda: { borderBottomWidth: 1, borderBottomColor: colors.border },
  alergia: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.dangerSoft,
  },
  alergiaTexto: { fontFamily: fonts.medium, fontSize: 14, color: colors.danger },
  alergiaInput: {
    minWidth: 140,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.text,
  },
  medicacao: { flexDirection: "row", alignItems: "center", gap: 14 },
  tracejado: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  tracejadoTexto: { fontFamily: fonts.semibold, fontSize: 16, color: colors.primary },
  documentoFoto: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 24,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  documento: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
  docIcone: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  erro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
  opcao: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
});
