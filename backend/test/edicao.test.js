import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { abrirBanco, salvarUsuario } from "../src/banco.js";
import { criarApi } from "../src/server.js";
import { gerarHashSenha } from "../src/auth.js";

const url = process.env.TEST_DATABASE_URL;
const segredo = "segredo-de-teste-com-mais-de-32-caracteres";

test("editar e excluir registros, acolhidos, estoque e recibos; auditoria e configurações", {
  skip: !url && "defina TEST_DATABASE_URL para rodar este teste",
}, async () => {
  const schema = `teste_edicao_${Date.now()}`;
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
  const tokenDe = async (usuario, senha) =>
    (await (await chamar("POST", "/login", { usuario, senha })).json()).token;

  try {
    await salvarUsuario(banco, { id: randomUUID(), usuario: "rose", nome: "Rose Oliveira", senhaHash: await gerarHashSenha("coord1234"), perfil: "coordenacao" });
    await salvarUsuario(banco, { id: randomUUID(), usuario: "carla", nome: "Carla Souza", senhaHash: await gerarHashSenha("carla1234") });
    await salvarUsuario(banco, { id: randomUUID(), usuario: "joana", nome: "Joana Silva", senhaHash: await gerarHashSenha("joana1234"), perfil: "supervisora" });
    const coord = await tokenDe("rose", "coord1234");
    const carla = await tokenDe("carla", "carla1234");
    const joana = await tokenDe("joana", "joana1234");

    // ---- Registros: a autora edita/exclui o próprio por 12 h ----
    const r1 = await (await chamar("POST", "/registros", { tipo: "banho", acolhidoId: "a1", observacao: "água morna" }, carla)).json();
    assert.ok(r1.autoraId);
    const editado = await chamar("PATCH", `/registros/${r1.id}`, { observacao: "água morna, sem febre" }, carla);
    assert.equal(editado.status, 200);
    const re = await editado.json();
    assert.equal(re.observacao, "água morna, sem febre");
    assert.equal(re.editadoPor, "Carla Souza");
    assert.ok(re.editadoEm);
    // Outra educadora não mexe no registro da Carla.
    assert.equal((await chamar("PATCH", `/registros/${r1.id}`, { observacao: "x" }, joana)).status, 403);
    assert.equal((await chamar("DELETE", `/registros/${r1.id}`, { motivo: "errado" }, joana)).status, 403);
    // Ronda precisa continuar com descrição.
    const ronda = await (await chamar("POST", "/registros", { tipo: "ronda", observacao: "Tudo calmo" }, carla)).json();
    assert.equal((await chamar("PATCH", `/registros/${ronda.id}`, { observacao: " " }, carla)).status, 400);
    // Depois de 12 h, só a coordenação.
    await banco.query("UPDATE registros SET quando = now() - interval '13 hours' WHERE id = $1", [ronda.id]);
    assert.equal((await chamar("PATCH", `/registros/${ronda.id}`, { observacao: "Tudo calmo (revisto)" }, carla)).status, 403);
    assert.equal((await chamar("PATCH", `/registros/${ronda.id}`, { observacao: "Tudo calmo (revisto)" }, coord)).status, 200);
    // Exclusão pede motivo e não apaga do banco.
    assert.equal((await chamar("DELETE", `/registros/${r1.id}`, {}, carla)).status, 400);
    assert.equal((await chamar("DELETE", `/registros/${r1.id}`, { motivo: "Registrei no acolhido errado" }, carla)).status, 200);
    assert.equal((await chamar("DELETE", `/registros/${r1.id}`, { motivo: "de novo" }, carla)).status, 404);
    const lista = await (await chamar("GET", "/registros", undefined, carla)).json();
    assert.ok(!lista.some((r) => r.id === r1.id));
    const { rows: [apagado] } = await banco.query("SELECT excluido_por, motivo_exclusao FROM registros WHERE id = $1", [r1.id]);
    assert.deepEqual(apagado, { excluido_por: "Carla Souza", motivo_exclusao: "Registrei no acolhido errado" });

    // ---- Acolhido: editar e desligar (coordenação) ----
    assert.equal((await chamar("PATCH", "/acolhidos/a3", { escola: "5º ano" }, carla)).status, 403);
    assert.equal((await chamar("PATCH", "/acolhidos/a3", { municipio: "Lages" }, coord)).status, 400);
    const julia = await (await chamar("PATCH", "/acolhidos/a3", {
      escola: "5º ano · E.E.B. (matutino)", alergias: ["Dipirona"], apelido: "Ju",
      medicacoes: [{ nome: "Vitamina D", posologia: "2 gotas · 1x ao dia", proximoHorario: "08:00" }],
    }, coord)).json();
    assert.equal(julia.escola, "5º ano · E.E.B. (matutino)");
    assert.equal(julia.alergia, "Dipirona");
    assert.equal(julia.iniciais, "JU");
    assert.ok(julia.etiquetas.some((e) => e.texto === "Medicação"));
    assert.ok(julia.etiquetas.some((e) => e.texto === "Escola"));
    assert.equal((await chamar("POST", "/acolhidos/a7/desligar", { data: "2026-11-30" }, coord)).status, 400);
    assert.equal((await chamar("POST", "/acolhidos/a7/desligar", { data: "2026-11-30", motivo: "Retorno à família" }, coord)).status, 200);
    const acolhidos = await (await chamar("GET", "/acolhidos", undefined, coord)).json();
    assert.equal(acolhidos.length, 6);
    assert.equal((await chamar("POST", "/registros", { tipo: "banho", acolhidoId: "a7" }, carla)).status, 400);
    assert.equal((await chamar("POST", "/acolhidos/a1/visto", undefined, carla)).status, 200);
    assert.equal((await chamar("POST", "/acolhidos/a1/visto", undefined, carla)).status, 200);

    // ---- Estoque: ajustar e remover (despensa) ----
    const estoque = await (await chamar("GET", "/estoque", undefined, joana)).json();
    const arroz = estoque.find((i) => i.nome === "Arroz 5 kg");
    const pao = estoque.find((i) => i.nome === "Pão de forma");
    assert.equal((await chamar("PATCH", `/estoque/${arroz.id}`, { quantidade: 2 }, carla)).status, 403);
    assert.equal((await chamar("PATCH", `/estoque/${arroz.id}`, { quantidade: -1 }, joana)).status, 400);
    assert.equal((await chamar("PATCH", `/estoque/${arroz.id}`, { nome: "Pão de forma" }, joana)).status, 409);
    const ajustado = await (await chamar("PATCH", `/estoque/${arroz.id}`, { quantidade: 5, minimo: 6, validade: null }, joana)).json();
    assert.deepEqual([ajustado.quantidade, ajustado.minimo, ajustado.validade], [5, 6, null]);
    assert.equal((await chamar("DELETE", `/estoque/${pao.id}`, { motivo: "Venceu" }, joana)).status, 200);
    assert.equal((await (await chamar("GET", "/estoque", undefined, joana)).json()).length, 8);

    // ---- Recibo: cancelar (coordenação) ----
    const recibo = (await (await chamar("GET", "/doacoes", undefined, coord)).json()).find((d) => d.numero === 1);
    assert.equal((await chamar("POST", `/doacoes/${recibo.id}/cancelar`, { motivo: "Emitido em duplicidade" }, joana)).status, 403);
    const cancelado = await (await chamar("POST", `/doacoes/${recibo.id}/cancelar`, { motivo: "Emitido em duplicidade" }, coord)).json();
    assert.equal(cancelado.canceladoPor, "Rose Oliveira");
    assert.equal((await chamar("POST", `/doacoes/${recibo.id}/cancelar`, { motivo: "de novo" }, coord)).status, 404);
    const novo = await (await chamar("POST", "/doacoes", { doador: "Padaria", data: "2026-11-30", destino: "Casa", itens: [{ descricao: "Pães", quantidade: 10 }] }, coord)).json();
    assert.equal(novo.numero, 3); // o número cancelado não é reaproveitado
    const rel = await (await chamar("GET", "/relatorios?periodo=ano", undefined, coord)).json();
    assert.equal(rel.desligamentos, 1);
    assert.equal(rel.cestas, 0); // a cesta do recibo cancelado não conta

    // ---- Configurações ----
    const config = await (await chamar("GET", "/configuracoes", undefined, carla)).json();
    assert.deepEqual(config.vagas, { "Criciúma": 14, "Siderópolis": 4, "Nova Veneza": 3 });
    assert.equal((await chamar("PATCH", "/configuracoes", { vagas: { "Criciúma": 15 } }, carla)).status, 403);
    assert.equal((await chamar("PATCH", "/configuracoes", { vagas: { "Lages": 2 } }, coord)).status, 400);
    assert.equal((await chamar("PATCH", "/configuracoes", { turnos: { dia: "" } }, coord)).status, 400);
    const nova = await (await chamar("PATCH", "/configuracoes", {
      vagas: { "Criciúma": 15 }, coordenacao: { telefone: "(48) 3433-1234", horario: "08h às 18h" },
    }, coord)).json();
    assert.deepEqual(nova.vagas, { "Criciúma": 15, "Siderópolis": 4, "Nova Veneza": 3 });
    const publica = await (await chamar("GET", "/config/publica")).json();
    assert.equal(publica.coordenacao.telefone, "(48) 3433-1234");
    assert.equal(publica.vagas, undefined);

    // ---- Auditoria ----
    await chamar("POST", "/login", { usuario: "carla", senha: "errada" });
    assert.equal((await chamar("GET", "/auditoria", undefined, carla)).status, 403);
    const tudo = await (await chamar("GET", "/auditoria", undefined, coord)).json();
    const acoes = tudo.map((e) => e.acao);
    for (const a of ["entrou", "senha_errada", "editou", "excluiu", "desligou", "viu", "cancelou", "configuracoes"]) {
      assert.ok(acoes.includes(a), `faltou ${a}`);
    }
    assert.equal(tudo.filter((e) => e.acao === "viu").length, 1); // visto repetido em 30 min não duplica
    const exclusoes = await (await chamar("GET", "/auditoria?categoria=exclusao", undefined, coord)).json();
    assert.ok(exclusoes.every((e) => e.categoria === "exclusao"));
    assert.ok(exclusoes.some((e) => e.descricao.includes("Registrei no acolhido errado")));
    const busca = await (await chamar("GET", `/auditoria?busca=${encodeURIComponent("Ana Clara")}`, undefined, coord)).json();
    assert.ok(busca.length >= 1 && busca.every((e) => /Ana Clara/.test(e.descricao) || /Ana Clara/.test(e.nome ?? "")));
    const doAcolhido = await (await chamar("GET", "/auditoria?entidade=acolhido&entidadeId=a3", undefined, coord)).json();
    assert.ok(doAcolhido.length >= 1 && doAcolhido.every((e) => e.entidadeId === "a3"));
    assert.equal((await chamar("GET", "/auditoria?categoria=outra", undefined, coord)).status, 400);
    const pagina2 = await (await chamar("GET", `/auditoria?antes=${encodeURIComponent(tudo[tudo.length - 1].quando)}`, undefined, coord)).json();
    assert.ok(Array.isArray(pagina2));
  } finally {
    await new Promise((ok) => api.close(ok));
    await banco.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});
