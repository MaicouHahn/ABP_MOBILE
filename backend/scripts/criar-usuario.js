// Cadastra um usuário direto no banco (ou troca a senha, se ele já existir).
// Use para criar a PRIMEIRA coordenadora. Depois, ela cadastra o resto da equipe pelo app
// (Gestão → Equipe e acessos → Novo usuário).
// Uso: npm run criar-usuario
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import { abrirBanco, salvarUsuario } from "../src/banco.js";
import { gerarHashSenha } from "../src/auth.js";
import { FORMATO_USUARIO, PERFIS, ROTULO_PERFIL, problemaNaSenha } from "../src/perfis.js";

const leitor = createInterface({ input: process.stdin, terminal: false });
const linhas = leitor[Symbol.asyncIterator]();
let banco;

async function perguntar(texto) {
  process.stdout.write(texto);
  const { value, done } = await linhas.next();
  if (done) throw new Error("cadastro cancelado.");
  return value;
}

try {
  console.log("Cadastro de usuário do Acolher\n");

  const usuario = (await perguntar("Usuário (ex.: carla.souza): ")).trim().toLowerCase();
  if (!FORMATO_USUARIO.test(usuario)) {
    throw new Error("Use de 3 a 40 caracteres: letras minúsculas, números, ponto, _ ou -. Sem espaços nem acentos.");
  }

  const nome = (await perguntar("Nome que aparece no app (ex.: Carla Souza): ")).trim();
  if (!nome || nome.length > 100) throw new Error("Informe um nome de até 100 caracteres.");

  console.log("\nPerfil:");
  PERFIS.forEach((p, i) => console.log(`  ${i + 1}. ${ROTULO_PERFIL[p]}`));
  const escolha = Number((await perguntar("Número do perfil [5 = Coordenação]: ")).trim() || "5");
  const perfil = PERFIS[escolha - 1];
  if (!perfil) throw new Error("Escolha um número da lista.");

  const senha = await perguntar("Senha (mínimo 8 caracteres, com letras e números): ");
  const problema = problemaNaSenha(senha);
  if (problema) throw new Error(problema);

  banco = await abrirBanco(process.env.DATABASE_URL);
  const criado = await salvarUsuario(banco, {
    id: randomUUID(),
    usuario,
    nome,
    senhaHash: await gerarHashSenha(senha),
    perfil,
  });
  console.log(criado
    ? `\nUsuário "${usuario}" cadastrado como ${ROTULO_PERFIL[perfil]}. Já pode entrar no app.`
    : `\nO usuário "${usuario}" já existia: nome, senha e perfil (${ROTULO_PERFIL[perfil]}) foram atualizados e a conta foi desbloqueada.`);
} catch (erro) {
  console.error("\nNão foi possível cadastrar:", erro.message);
  process.exitCode = 1;
} finally {
  leitor.close();
  await banco?.end();
}
