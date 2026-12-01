import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "./Button";
import { TextField } from "./TextField";
import { PainelInferior } from "./ui";
import { colors, fonts } from "../theme";

/**
 * Painel que pede o motivo antes de uma exclusão (registro, acolhido, recibo...).
 * O motivo vai para a auditoria.
 */
export function PainelMotivo({
  visivel,
  titulo,
  texto,
  rotuloBotao,
  obrigatorio = true,
  onConfirmar,
  onFechar,
}: {
  visivel: boolean;
  titulo: string;
  texto: string;
  rotuloBotao: string;
  /** Se false, o motivo pode ficar vazio. */
  obrigatorio?: boolean;
  onConfirmar: (motivo: string) => Promise<void>;
  onFechar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (visivel) {
      setMotivo("");
      setErro(null);
    }
  }, [visivel]);

  async function confirmar() {
    if (obrigatorio && motivo.trim().length < 3) return setErro("Escreva o motivo (fica registrado na auditoria).");
    setEnviando(true);
    setErro(null);
    try {
      await onConfirmar(motivo.trim());
      onFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <PainelInferior visivel={visivel} onFechar={onFechar}>
      <Text style={styles.titulo}>{titulo}</Text>
      <Text style={styles.texto}>{texto}</Text>
      <TextField
        label={obrigatorio ? "Motivo *" : "Motivo (opcional)"}
        value={motivo}
        onChangeText={setMotivo}
        placeholder="Ex.: registrei no acolhido errado"
        multiline
      />
      {erro && <Text style={styles.erro}>{erro}</Text>}
      <Button title={rotuloBotao} icone="trash-2" variante="perigo" onPress={() => void confirmar()} loading={enviando} />
    </PainelInferior>
  );
}

const styles = StyleSheet.create({
  titulo: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  texto: { fontFamily: fonts.regular, fontSize: 15, color: colors.muted },
  erro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
});
