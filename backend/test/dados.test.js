import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { abrirBanco, salvarUsuario } from "../src/banco.js";
import { criarApi } from "../src/server.js";
import { gerarHashSenha } from "../src/auth.js";

const url = process.env.TEST_DATABASE_URL;
const segredo = "segredo-de-teste-com-mais-de-32-caracteres";

test("acolhidos, estoque e doações ficam no banco e exigem login", {
  skip: !url && "defina TEST_DATABASE_URL para rodar este teste",
}, async () => {
  const schema = `teste_dados_${Date.now()}`;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`CREATE SCHEMA ${schema}`);
  const banco = await abrirBanco(url, { options: `-c search_path=${schema}` });
  const api = criarApi(banco, { segredo });
  await new Promise((ok) => api.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${api.address().port}`;
  try {
    await salvarUsuario(banco, {
      id: randomUUID(), usuario: "rose", nome: "Rose Lima", senhaHash: await gerarHashSenha("senha123"),
      perfil: "supervisora",
    });
    const { token } = await (await fetch(base + "/login", {
      method: "POST", body: JSON.stringify({ usuario: "rose", senha: "senha123" }),
    })).json();
    const auth = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const get = (rota, h = auth) => fetch(base + rota, { headers: h });
    const post = (rota, body) => fetch(base + rota, { method: "POST", headers: auth, body: JSON.stringify(body) });

    // Sem login, tudo bloqueado.
    for (const rota of ["/acolhidos", "/estoque", "/doacoes"]) {
      assert.equal((await get(rota, {})).status, 401, rota);
    }
    assert.equal((await fetch(base + "/doacoes", { method: "POST", body: "{}" })).status, 401);

    // ---- Acolhidos (dados iniciais) ----
    const acolhidos = await (await get("/acolhidos")).json();
    assert.equal(acolhidos.length, 7);
    const ana = acolhidos.find((a) => a.id === "a1");
    assert.equal(ana.nome, "Ana Clara S.");
    assert.equal(ana.acolhidoEm, "2026-03-12");
    assert.equal(ana.tom, "coral");
    assert.deepEqual(ana.etiquetas, [{ texto: "Medicação", tom: "coral" }]);
    assert.equal(ana.medicacoes[0].proximoHorario, "14:00");
    assert.deepEqual(ana.documentos, ["Certidão", "Cartão SUS", "Vacinas", "Portfólio"]);
    assert.equal(acolhidos.find((a) => a.id === "a7").alergia, null);

    // Registro só aceita acolhido que existe no banco.
    assert.equal((await post("/registros", { tipo: "banho", acolhidoId: "a3" })).status, 201);
    assert.equal((await post("/registros", { tipo: "banho", acolhidoId: "a99" })).status, 400);
    assert.equal((await post("/registros", { tipo: "banho", acolhidoId: 3 })).status, 400);

    // ---- Estoque ----
    const estoque = await (await get("/estoque")).json();
    assert.equal(estoque.length, 9);
    assert.ok(estoque.every((i) => typeof i.quantidade === "number"));
    assert.equal(estoque.find((i) => i.nome === "Detergente").validade, null);
    assert.match(estoque.find((i) => i.nome === "Arroz 5 kg").validade, /^\d{4}-\d{2}-\d{2}$/);

    for (const body of [
      { nome: "", quantidade: 1, validade: null },
      { nome: "Leite", quantidade: 0, validade: null },
      { nome: "Leite", quantidade: 1.5, validade: null },
      { nome: "Leite", quantidade: "2", validade: null },
      { nome: "Leite", quantidade: 2, validade: "31/12/2026" },
      { nome: "Leite", quantidade: 2, validade: "2026-02-30" },
    ]) assert.equal((await post("/estoque/entradas", body)).status, 400, JSON.stringify(body));

    // Item existente (sem diferenciar maiúsculas): soma e atualiza a validade.
    const somado = await post("/estoque/entradas", { nome: "  arroz 5 KG ", quantidade: 3, validade: "2027-01-15" });
    assert.equal(somado.status, 201);
    const arroz = await somado.json();
    assert.equal(arroz.nome, "Arroz 5 kg");
    assert.equal(arroz.quantidade, 12);
    assert.equal(arroz.validade, "2027-01-15");
    // Sem validade não apaga a que já existe.
    const semVal = await (await post("/estoque/entradas", { nome: "Arroz 5 kg", quantidade: 1, validade: null })).json();
    assert.equal(semVal.quantidade, 13);
    assert.equal(semVal.validade, "2027-01-15");
    // Item novo.
    const novo = await (await post("/estoque/entradas", { nome: "Leite d'água", quantidade: 5, validade: null })).json();
    assert.deepEqual(
      { nome: novo.nome, quantidade: novo.quantidade, unidade: novo.unidade, validade: novo.validade, categoria: novo.categoria },
      { nome: "Leite d'água", quantidade: 5, unidade: "un", validade: null, categoria: "Outros" },
    );
    assert.equal((await (await get("/estoque")).json()).length, 10);

    // ---- Doações ----
    const doacoes = await (await get("/doacoes")).json();
    assert.deepEqual(doacoes.map((d) => d.numero), [2, 1]);
    assert.equal(doacoes[0].itens.length, 2);

    const valida = { doador: "Padaria Central", data: "2026-11-30", destino: "Casa", itens: [{ descricao: "Pães", quantidade: 20 }] };
    for (const body of [
      { ...valida, doador: " " },
      { ...valida, data: "30/11/2026" },
      { ...valida, destino: "Outro" },
      { ...valida, itens: [] },
      { ...valida, itens: [{ descricao: "", quantidade: 1 }] },
      { ...valida, itens: [{ descricao: "Pães", quantidade: -1 }] },
      { ...valida, itens: "pães" },
    ]) assert.equal((await post("/doacoes", body)).status, 400, JSON.stringify(body));

    const r1 = await post("/doacoes", { ...valida, autora: "Outra Pessoa" });
    assert.equal(r1.status, 201);
    const recibo = await r1.json();
    assert.equal(recibo.numero, 3);
    assert.equal(recibo.data, "2026-11-30");
    assert.equal(recibo.autora, "Rose Lima");
    assert.deepEqual(recibo.itens, [{ descricao: "Pães", quantidade: 20, unidade: "un" }]);
    const recibo2 = await (await post("/doacoes", { ...valida, destino: "Brechó" })).json();
    assert.equal(recibo2.numero, 4);
    assert.deepEqual((await (await get("/doacoes")).json()).map((d) => d.numero), [4, 3, 2, 1]);

    // Reiniciar não duplica os dados iniciais.
    const banco2 = await abrirBanco(url, { options: `-c search_path=${schema}` });
    const { rows: [n] } = await banco2.query("SELECT (SELECT count(*) FROM acolhidos)::int a, (SELECT count(*) FROM doacoes)::int d");
    assert.deepEqual(n, { a: 7, d: 4 });
    await banco2.end();
  } finally {
    await new Promise((ok) => api.close(ok));
    await banco.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});
