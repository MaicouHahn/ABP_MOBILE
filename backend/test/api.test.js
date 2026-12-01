import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { abrirBanco, salvarUsuario } from "../src/banco.js";
import { criarApi } from "../src/server.js";
import { gerarHashSenha, gerarToken } from "../src/auth.js";

const url = process.env.TEST_DATABASE_URL;
const segredo = "segredo-de-teste-com-mais-de-32-caracteres";

async function iniciar(schema) {
  // search_path faz as tabelas serem criadas dentro do schema de teste.
  const banco = await abrirBanco(url, { options: `-c search_path=${schema}` });
  const api = criarApi(banco, { segredo });
  await new Promise((ok) => api.listen(0, "127.0.0.1", ok));
  return { api, banco, url: `http://127.0.0.1:${api.address().port}` };
}

async function parar({ api, banco }) {
  await new Promise((ok, falhou) => api.close((erro) => erro ? falhou(erro) : ok()));
  await banco.end();
}

test("API valida registros, salva no PostgreSQL e recupera após reiniciar", {
  skip: !url && "defina TEST_DATABASE_URL para rodar este teste",
}, async () => {
  const schema = `teste_${Date.now()}`;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`CREATE SCHEMA ${schema}`);
  let atual = await iniciar(schema);
  let token = "";
  const json = { "Content-Type": "application/json" };
  const login = (body) => fetch(atual.url + "/login", { method: "POST", headers: json, body: JSON.stringify(body) });
  const enviar = (body, t = token) => fetch(atual.url + "/registros", {
    method: "POST", headers: { ...json, Authorization: `Bearer ${t}` }, body: JSON.stringify(body),
  });
  const listar = (t = token) => fetch(atual.url + "/registros", { headers: { Authorization: `Bearer ${t}` } });
  try {
    const saude = await fetch(atual.url + "/health");
    assert.equal(saude.status, 200);
    assert.equal((await saude.json()).banco, "PostgreSQL");

    // ---- Login ----
    await salvarUsuario(atual.banco, {
      id: randomUUID(), usuario: "educadora", nome: "Educadora Teste", senhaHash: await gerarHashSenha("senha123"),
    });
    // A senha não fica salva como texto.
    const { rows: [u] } = await atual.banco.query("SELECT senha_hash FROM usuarios WHERE usuario = 'educadora'");
    assert.ok(u.senha_hash.startsWith("scrypt$") && !u.senha_hash.includes("senha123"));

    // Sem login, os registros ficam bloqueados.
    assert.equal((await fetch(atual.url + "/registros")).status, 401);
    assert.equal((await listar("token-falso")).status, 401);
    assert.equal((await enviar({ tipo: "ronda", observacao: "x" }, "a.b.c")).status, 401);
    // Token assinado com outro segredo ou vencido também é recusado.
    const usuarioFake = { id: randomUUID(), usuario: "educadora", nome: "Educadora Teste" };
    assert.equal((await listar(gerarToken(usuarioFake, "outro-segredo-qualquer-com-32-caracteres!"))).status, 401);
    assert.equal((await listar(gerarToken(usuarioFake, segredo, -10))).status, 401);

    // Usuário não cadastrado e senha errada: mesma mensagem.
    const naoCadastrado = await login({ usuario: "carine", senha: "123" });
    assert.equal(naoCadastrado.status, 401);
    const senhaErrada = await login({ usuario: "educadora", senha: "errada" });
    assert.equal(senhaErrada.status, 401);
    assert.deepEqual(await naoCadastrado.json(), await senhaErrada.json());
    assert.equal((await login({ usuario: "", senha: "" })).status, 400);

    const certo = await login({ usuario: " Educadora ", senha: "senha123" });
    assert.equal(certo.status, 200);
    const sessao = await certo.json();
    const { id: _id, ...semId } = sessao.usuario;
    assert.match(_id, /^[0-9a-f-]{36}$/);
    assert.deepEqual(semId, {
      usuario: "educadora", nome: "Educadora Teste", perfil: "educadora", equipe: null, despensa: false, podeDespensa: false,
    });
    assert.equal(sessao.precisaTrocarSenha, false);
    token = sessao.token;

    assert.deepEqual(await (await listar()).json(), []);

    for (const body of [
      { tipo: "invalido" },
      { tipo: "troca" },
      { tipo: "banho", acolhidoId: "inexistente" },
      { tipo: "ronda" },
      { tipo: "ronda", observacao: 42 },
      null, [],
    ]) assert.equal((await enviar(body)).status, 400);

    const malformado = await fetch(atual.url + "/registros", {
      method: "POST", headers: { Authorization: `Bearer ${token}` }, body: "{",
    });
    assert.equal(malformado.status, 400);
    const grande = await enviar({ tipo: "ronda", observacao: "x".repeat(17000) });
    assert.equal(grande.status, 400);

    // Apóstrofo e SQL como texto devem ser guardados, sem executar o conteúdo.
    // A autora enviada pelo app é ignorada: vale a do token.
    const observacao = "Teste de registro: d'água; DROP TABLE registros;";
    const resposta = await enviar({ tipo: "banho", acolhidoId: "a1", autora: "Outra Pessoa", observacao, quando: "data injetada" });
    assert.equal(resposta.status, 201);
    const salvo = await resposta.json();
    assert.equal(salvo.autora, "Educadora Teste");
    assert.equal(salvo.observacao, observacao);
    assert.equal(salvo.acolhidoId, "a1");
    assert.ok(!Number.isNaN(new Date(salvo.quando).getTime()));
    const ronda = await enviar({ tipo: "ronda", observacao: "Todos dormindo." });
    assert.equal(ronda.status, 201);
    assert.equal((await ronda.json()).acolhidoId, null);
    const mamadeira = await enviar({ tipo: "mamadeira", acolhidoId: "a2", quantidade: "180 ml" });
    assert.equal(mamadeira.status, 201);

    await parar(atual);
    atual = await iniciar(schema);
    // O token continua valendo depois de reiniciar a API (mesmo segredo).
    const lista = await (await listar()).json();
    assert.equal(lista.length, 3);
    assert.deepEqual(lista.find((r) => r.id === salvo.id), salvo);
    assert.ok(lista.every((r, i) => i === 0 || lista[i - 1].quando >= r.quando));
    assert.equal((await fetch(atual.url + "/nao-existe", { headers: { Authorization: `Bearer ${token}` } })).status, 404);

    // Depois de 5 senhas erradas, a conta fica bloqueada (gravado no banco) até a coordenação liberar.
    for (let i = 0; i < 5; i++) assert.equal((await login({ usuario: "educadora", senha: "x" })).status, 401);
    assert.equal((await login({ usuario: "educadora", senha: "senha123" })).status, 423);
    assert.equal((await fetch(atual.url + "/registros", { method: "OPTIONS" })).status, 204);
  } finally {
    await parar(atual).catch(() => {});
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});
