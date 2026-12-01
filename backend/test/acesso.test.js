import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { abrirBanco, salvarUsuario } from "../src/banco.js";
import { criarApi } from "../src/server.js";
import { gerarHashSenha } from "../src/auth.js";

const url = process.env.TEST_DATABASE_URL;
const segredo = "segredo-de-teste-com-mais-de-32-caracteres";

test("perfis, senha temporária, bloqueio, equipe, cadastro de acolhido e relatórios", {
  skip: !url && "defina TEST_DATABASE_URL para rodar este teste",
}, async () => {
  const schema = `teste_acesso_${Date.now()}`;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`CREATE SCHEMA ${schema}`);
  const banco = await abrirBanco(url, { options: `-c search_path=${schema}` });
  const api = criarApi(banco, { segredo });
  await new Promise((ok) => api.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${api.address().port}`;

  const chamar = (metodo, rota, body, token) => fetch(base + rota, {
    method: metodo,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const login = async (usuario, senha) => chamar("POST", "/login", { usuario, senha });
  const tokenDe = async (usuario, senha) => (await (await login(usuario, senha)).json()).token;

  try {
    await salvarUsuario(banco, { id: randomUUID(), usuario: "rose", nome: "Rose Oliveira", senhaHash: await gerarHashSenha("coord1234"), perfil: "coordenacao" });
    await salvarUsuario(banco, { id: randomUUID(), usuario: "carla", nome: "Carla Souza", senhaHash: await gerarHashSenha("carla1234") });

    // ---- Login devolve o perfil ----
    const r = await (await login("rose", "coord1234")).json();
    const { id: _roseId, ...roseSemId } = r.usuario;
    assert.ok(_roseId);
    assert.deepEqual(roseSemId, { usuario: "rose", nome: "Rose Oliveira", perfil: "coordenacao", equipe: null, despensa: false, podeDespensa: true });
    assert.equal(r.precisaTrocarSenha, false);
    const coord = r.token;
    const carla = await tokenDe("carla", "carla1234");
    assert.equal((await (await chamar("GET", "/eu", undefined, carla)).json()).usuario.perfil, "educadora");

    // ---- Educadora não acessa a área da coordenação nem a despensa ----
    for (const [m, rota, body] of [
      ["GET", "/usuarios"], ["POST", "/usuarios", {}], ["GET", "/pedidos-senha"], ["GET", "/relatorios?periodo=mes"],
      ["POST", "/acolhidos", {}], ["POST", "/estoque/entradas", { nome: "X", quantidade: 1, validade: null }],
      ["POST", "/doacoes", {}],
    ]) assert.equal((await chamar(m, rota, body, carla)).status, 403, `${m} ${rota}`);
    // Mas usa o plantão normalmente.
    assert.equal((await chamar("GET", "/estoque", undefined, carla)).status, 200);
    assert.equal((await chamar("POST", "/registros", { tipo: "ronda", observacao: "ok" }, carla)).status, 201);

    // ---- Novo usuário (tela 23) sai com senha temporária ----
    for (const body of [
      { nome: "Tainá", usuario: "Taina Pereira", perfil: "educadora" },
      { nome: "", usuario: "taina.pereira", perfil: "educadora" },
      { nome: "Tainá", usuario: "taina.pereira", perfil: "chefe" },
      { nome: "Tainá", usuario: "taina.pereira", perfil: "educadora", equipe: "Tarde" },
    ]) assert.equal((await chamar("POST", "/usuarios", body, coord)).status, 400, JSON.stringify(body));
    const criado = await chamar("POST", "/usuarios", {
      nome: "Tainá Pereira", usuario: "taina.pereira", celular: "(48) 9 9876-1234", perfil: "educadora", equipe: "Noite A", despensa: false,
    }, coord);
    assert.equal(criado.status, 201);
    const { usuario: taina, senhaTemporaria } = await criado.json();
    assert.match(senhaTemporaria, /^Plantao-\d{4}$/);
    assert.equal(taina.equipe, "Noite A");
    assert.equal(taina.senhaTemporaria, true);
    assert.equal((await chamar("POST", "/usuarios", { nome: "Outra", usuario: "taina.pereira", perfil: "educadora" }, coord)).status, 409);

    // ---- Primeiro acesso (tela 01b): só consegue trocar a senha ----
    const l1 = await (await login("taina.pereira", senhaTemporaria)).json();
    assert.equal(l1.precisaTrocarSenha, true);
    const t1 = l1.token;
    const bloqueada = await chamar("GET", "/registros", undefined, t1);
    assert.equal(bloqueada.status, 403);
    assert.equal((await bloqueada.json()).codigo, "TROCAR_SENHA");
    assert.equal((await chamar("POST", "/eu/senha", { senhaAtual: "errada", novaSenha: "nova12345" }, t1)).status, 400);
    assert.equal((await chamar("POST", "/eu/senha", { senhaAtual: senhaTemporaria, novaSenha: "curta1" }, t1)).status, 400);
    assert.equal((await chamar("POST", "/eu/senha", { senhaAtual: senhaTemporaria, novaSenha: "somenteletras" }, t1)).status, 400);
    assert.equal((await chamar("POST", "/eu/senha", { senhaAtual: senhaTemporaria, novaSenha: "Nova2026plantao" }, t1)).status, 200);
    assert.equal((await chamar("GET", "/registros", undefined, t1)).status, 200);
    assert.equal((await login("taina.pereira", senhaTemporaria)).status, 401);
    assert.equal((await login("taina.pereira", "Nova2026plantao")).status, 200);

    // ---- Bloqueio + "Esqueci minha senha" (01c) + senha temporária (22) ----
    for (let i = 0; i < 5; i++) await login("carla", "errada");
    assert.equal((await login("carla", "carla1234")).status, 423);
    assert.equal((await chamar("POST", "/senha/pedido", { usuario: "carla" })).status, 200);
    assert.equal((await chamar("POST", "/senha/pedido", { usuario: "carla" })).status, 200);
    assert.equal((await chamar("POST", "/senha/pedido", { usuario: "nao.existe" })).status, 200);
    const pedidos = await (await chamar("GET", "/pedidos-senha", undefined, coord)).json();
    assert.deepEqual(pedidos.map((p) => p.usuario), ["carla"]);
    const lista = await (await chamar("GET", "/usuarios", undefined, coord)).json();
    const carlaU = lista.find((u) => u.usuario === "carla");
    assert.ok(carlaU.bloqueadoEm);
    assert.equal(carlaU.tentativas, 5);
    const gerada = await (await chamar("POST", `/usuarios/${carlaU.id}/senha-temporaria`, undefined, coord)).json();
    assert.equal(gerada.usuario.bloqueadoEm, null);
    assert.deepEqual(await (await chamar("GET", "/pedidos-senha", undefined, coord)).json(), []);
    // O token antigo da Carla deixou de valer (sessões encerradas).
    assert.equal((await chamar("GET", "/registros", undefined, carla)).status, 401);
    const l2 = await (await login("carla", gerada.senhaTemporaria)).json();
    assert.equal(l2.precisaTrocarSenha, true);
    // Senha temporária vencida.
    await banco.query("UPDATE usuarios SET senha_expira_em = now() - interval '1 hour' WHERE usuario = 'carla'");
    const vencida = await login("carla", gerada.senhaTemporaria);
    assert.equal(vencida.status, 401);
    assert.match((await vencida.json()).erro, /venceu/);

    // ---- Editar usuário (21): despensa, encerrar sessões, desativar ----
    const t2 = await tokenDe("taina.pereira", "Nova2026plantao");
    assert.equal((await chamar("POST", "/estoque/entradas", { nome: "Leite", quantidade: 1, validade: null }, t2)).status, 403);
    const comDespensa = await (await chamar("PATCH", `/usuarios/${taina.id}`, { despensa: true }, coord)).json();
    assert.equal(comDespensa.despensa, true);
    assert.equal((await chamar("POST", "/estoque/entradas", { nome: "Leite", quantidade: 1, validade: null }, t2)).status, 201);
    assert.equal((await chamar("POST", `/usuarios/${taina.id}/encerrar-sessoes`, undefined, coord)).status, 200);
    assert.equal((await chamar("GET", "/estoque", undefined, t2)).status, 401);
    const t3 = await tokenDe("taina.pereira", "Nova2026plantao");
    assert.equal((await chamar("GET", "/estoque", undefined, t3)).status, 200);
    assert.equal((await chamar("PATCH", `/usuarios/${taina.id}`, { ativo: false }, coord)).status, 200);
    assert.equal((await chamar("GET", "/estoque", undefined, t3)).status, 401);
    assert.equal((await login("taina.pereira", "Nova2026plantao")).status, 401);
    // A coordenadora não tira o próprio acesso.
    const roseId = lista.find((u) => u.usuario === "rose").id;
    assert.equal((await chamar("PATCH", `/usuarios/${roseId}`, { perfil: "educadora" }, coord)).status, 400);
    assert.equal((await chamar("PATCH", `/usuarios/${roseId}`, { ativo: false }, coord)).status, 400);
    assert.equal((await chamar("PATCH", `/usuarios/${randomUUID()}`, { nome: "X" }, coord)).status, 404);

    // ---- Cadastrar acolhido (16-19) ----
    const novo = {
      nome: "Heitor Lima", apelido: "Heitor", nascimento: "2021-02-14", sexo: "M", cpf: "000.000.000-00",
      acolhidoEm: "2026-10-27", encaminhadoPor: "Conselho Tutelar · Siderópolis", municipio: "Siderópolis",
      processo: "0000000-00.0000.8.24.0020", estagio: "Em análise", irmaoId: "a3",
      alergias: ["Dipirona"], medicacoes: [{ nome: "Sulfato ferroso 25 mg/ml", posologia: "10 gotas · 1x ao dia · até 27/01/2027", proximoHorario: "08:00" }],
      cartaoSus: "", ubs: "UBS Centro · Siderópolis", cuidados: "Dorme com luz acesa.",
      documentos: ["Certidão de nascimento", "Guia de acolhimento"], visivelEquipe: true, permitePdf: true,
    };
    for (const body of [
      { ...novo, nascimento: "2000-01-01" },
      { ...novo, municipio: "Florianópolis" },
      { ...novo, estagio: "Outro" },
      { ...novo, documentos: ["RG"] },
      { ...novo, sexo: "X" },
      { ...novo, irmaoId: "a999" },
      { ...novo, medicacoes: [{ nome: "X", posologia: "Y", proximoHorario: "25:00" }] },
    ]) assert.equal((await chamar("POST", "/acolhidos", body, coord)).status, 400, JSON.stringify(body).slice(0, 80));
    const cad = await chamar("POST", "/acolhidos", novo, coord);
    assert.equal(cad.status, 201);
    const heitor = await cad.json();
    assert.equal(heitor.iniciais, "HE");
    assert.equal(heitor.faixa, "crianca");
    assert.match(heitor.idade, /^\d+ anos$/);
    assert.equal(heitor.alergia, "Dipirona");
    assert.deepEqual(heitor.alergias, ["Dipirona"]);
    assert.deepEqual(heitor.etiquetas.map((e) => e.texto), ["Medicação", "Irmãos"]);
    assert.equal(heitor.comportamento, "Dorme com luz acesa.");
    assert.equal(heitor.nascimento, "2021-02-14");
    const todos = await (await chamar("GET", "/acolhidos", undefined, coord)).json();
    assert.equal(todos.length, 8);
    const julia = todos.find((a) => a.id === "a3");
    assert.equal(julia.irmaoId, heitor.id);
    assert.ok(julia.etiquetas.some((e) => e.texto === "Irmãos"));
    // Registro para o acolhido novo funciona.
    assert.equal((await chamar("POST", "/registros", { tipo: "medicacao", acolhidoId: heitor.id, quantidade: "10 gotas" }, coord)).status, 201);
    assert.equal((await chamar("POST", "/registros", { tipo: "ocorrencia", acolhidoId: heitor.id, observacao: "Febre" }, coord)).status, 201);

    // ---- Relatórios (24) ----
    assert.equal((await chamar("GET", "/relatorios?periodo=semana", undefined, coord)).status, 400);
    const rel = await (await chamar("GET", "/relatorios?periodo=ano", undefined, coord)).json();
    assert.equal(rel.periodo, "ano");
    assert.equal(rel.medicacoes, 1);
    assert.equal(rel.ocorrencias, 1);
    assert.equal(rel.acolhidos_com_ocorrencia, 1);
    assert.ok(rel.registros >= 3);
    assert.ok(Number.isInteger(rel.recibos) && Number.isInteger(rel.cestas));
    assert.deepEqual(rel.ocorrenciasPorAcolhido, [{ nome: "Heitor Lima", total: 1 }]);
  } finally {
    await new Promise((ok) => api.close(ok));
    await banco.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});
