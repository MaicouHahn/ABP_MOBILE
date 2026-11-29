// Cadastra uma educadora no banco (ou troca a senha, se o usuário já existir).
// Uso: npm run criar-usuario
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import { abrirBanco, FORMATO_USUARIO, salvarUsuario } from "../src/banco.js";
import { gerarHashSenha } from "../src/auth.js";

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

  const senha = await perguntar("Senha (mínimo 6 caracteres): ");
  if (senha.length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");

  banco = await abrirBanco(process.env.DATABASE_URL);
  const criado = await salvarUsuario(banco, {
    id: randomUUID(),
    usuario,
    nome,
    senhaHash: await gerarHashSenha(senha),
  });
  console.log(criado
    ? `\nUsuário "${usuario}" cadastrado. Já pode entrar no app.`
    : `\nO usuário "${usuario}" já existia: nome e senha foram atualizados.`);
} catch (erro) {
  console.error("\nNão foi possível cadastrar:", erro.message);
  process.exitCode = 1;
} finally {
  leitor.close();
  await banco?.end();
}
