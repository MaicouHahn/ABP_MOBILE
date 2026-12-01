import { randomUUID } from "node:crypto";
import pg from "pg";
import { acolhidosIniciais, doacoesIniciais, estoqueInicial } from "./dados-iniciais.js";

const { Pool } = pg;

// Cria as tabelas na primeira vez que a API sobe. Rodar de novo não apaga nada.
const CRIAR_TABELAS = `
  CREATE TABLE IF NOT EXISTS registros (
    id UUID PRIMARY KEY,
    tipo TEXT NOT NULL CHECK (tipo IN ('troca', 'banho', 'mamadeira', 'medicacao', 'ronda', 'ocorrencia')),
    acolhido_id TEXT,
    quantidade TEXT,
    observacao TEXT,
    quando TIMESTAMPTZ NOT NULL,
    autora TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS registros_quando_idx ON registros (quando DESC, id DESC);

  CREATE TABLE IF NOT EXISTS usuarios (
    id UUID PRIMARY KEY,
    usuario TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    senha_hash TEXT NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- Colunas novas: ADD COLUMN IF NOT EXISTS atualiza bancos criados antes desta versão.
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS perfil TEXT NOT NULL DEFAULT 'educadora'
    CHECK (perfil IN ('educadora', 'supervisora', 'tecnica', 'administrativo', 'coordenacao'));
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT true;
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS celular TEXT;
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS equipe TEXT
    CHECK (equipe IN ('Dia A', 'Dia B', 'Noite A', 'Noite B'));
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS despensa BOOLEAN NOT NULL DEFAULT false;
  -- Senha temporária: vale 24 h e precisa ser trocada no primeiro acesso.
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS senha_temporaria BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS senha_expira_em TIMESTAMPTZ;
  -- Bloqueio depois de 5 senhas erradas (fica gravado, vale mesmo se a API reiniciar).
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS tentativas INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS bloqueado_em TIMESTAMPTZ;
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ultimo_acesso TIMESTAMPTZ;
  -- "Encerrar sessões": tokens emitidos antes deste momento deixam de valer.
  ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS sessoes_desde TIMESTAMPTZ;

  -- Pedidos feitos na tela "Esqueci minha senha".
  CREATE TABLE IF NOT EXISTS pedidos_senha (
    id UUID PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES usuarios(id),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    atendido_em TIMESTAMPTZ
  );

  CREATE TABLE IF NOT EXISTS acolhidos (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    iniciais TEXT NOT NULL,
    idade TEXT NOT NULL,
    municipio TEXT NOT NULL,
    faixa TEXT NOT NULL CHECK (faixa IN ('bebe', 'crianca', 'adolescente')),
    tom TEXT NOT NULL,
    etiquetas JSONB NOT NULL DEFAULT '[]',
    acolhido_em DATE NOT NULL,
    alergia TEXT,
    medicacoes JSONB NOT NULL DEFAULT '[]',
    comportamento TEXT NOT NULL DEFAULT '',
    escola TEXT,
    documentos JSONB NOT NULL DEFAULT '[]'
  );

  -- Campos do cadastro em 4 etapas (tela "Cadastrar acolhido").
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS apelido TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS nascimento DATE;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS sexo TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS cpf TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS certidao TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS encaminhado_por TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS processo TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS estagio TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS irmao_id TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS cartao_sus TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS ubs TEXT;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS alergias JSONB NOT NULL DEFAULT '[]';
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS visivel_equipe BOOLEAN NOT NULL DEFAULT true;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS permite_pdf BOOLEAN NOT NULL DEFAULT true;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS criado_em TIMESTAMPTZ NOT NULL DEFAULT now();

  CREATE TABLE IF NOT EXISTS estoque (
    id UUID PRIMARY KEY,
    nome TEXT NOT NULL,
    quantidade INTEGER NOT NULL CHECK (quantidade >= 0),
    unidade TEXT NOT NULL DEFAULT 'un',
    validade DATE,
    minimo INTEGER NOT NULL DEFAULT 0,
    categoria TEXT NOT NULL DEFAULT 'Outros' CHECK (categoria IN ('Alimentos', 'Higiene', 'Limpeza', 'Outros'))
  );
  -- Um item por nome, sem diferenciar maiúsculas: "Arroz" e "arroz" são o mesmo.
  CREATE UNIQUE INDEX IF NOT EXISTS estoque_nome_idx ON estoque (lower(nome));

  CREATE TABLE IF NOT EXISTS doacoes (
    id UUID PRIMARY KEY,
    numero INTEGER NOT NULL UNIQUE,
    doador TEXT NOT NULL,
    data DATE NOT NULL,
    destino TEXT NOT NULL CHECK (destino IN ('Casa', 'Bazar', 'Brechó')),
    itens JSONB NOT NULL,
    autora TEXT,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  -- Edição e exclusão de registros. A exclusão não apaga: marca, com motivo (auditoria).
  ALTER TABLE registros ADD COLUMN IF NOT EXISTS autora_id UUID;
  ALTER TABLE registros ADD COLUMN IF NOT EXISTS editado_em TIMESTAMPTZ;
  ALTER TABLE registros ADD COLUMN IF NOT EXISTS editado_por TEXT;
  ALTER TABLE registros ADD COLUMN IF NOT EXISTS excluido_em TIMESTAMPTZ;
  ALTER TABLE registros ADD COLUMN IF NOT EXISTS excluido_por TEXT;
  ALTER TABLE registros ADD COLUMN IF NOT EXISTS motivo_exclusao TEXT;

  -- Desligamento do acolhido (sai da lista, mas o histórico fica).
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS desligado_em DATE;
  ALTER TABLE acolhidos ADD COLUMN IF NOT EXISTS motivo_desligamento TEXT;

  -- Cancelamento de recibo (o número não é reaproveitado).
  ALTER TABLE doacoes ADD COLUMN IF NOT EXISTS cancelado_em TIMESTAMPTZ;
  ALTER TABLE doacoes ADD COLUMN IF NOT EXISTS cancelado_por TEXT;
  ALTER TABLE doacoes ADD COLUMN IF NOT EXISTS motivo_cancelamento TEXT;

  -- Auditoria de acessos: quem entrou, quem viu cada prontuário e quem alterou cada dado.
  CREATE TABLE IF NOT EXISTS auditoria (
    id UUID PRIMARY KEY,
    quando TIMESTAMPTZ NOT NULL DEFAULT now(),
    usuario_id UUID,
    nome TEXT,
    categoria TEXT NOT NULL CHECK (categoria IN ('acesso', 'alteracao', 'exclusao')),
    acao TEXT NOT NULL,
    entidade TEXT,
    entidade_id TEXT,
    descricao TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auditoria_quando_idx ON auditoria (quando DESC);

  -- Configurações da casa (vagas, turnos, contato da coordenação).
  CREATE TABLE IF NOT EXISTS configuracoes (
    chave TEXT PRIMARY KEY,
    valor JSONB NOT NULL,
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_por TEXT
  );
`;

/** Insere os dados fictícios de exemplo nas tabelas que ainda estiverem vazias. */
async function semearDadosIniciais(banco) {
  const { rows: [qtd] } = await banco.query(
    `SELECT (SELECT count(*) FROM acolhidos)::int AS acolhidos,
            (SELECT count(*) FROM estoque)::int AS estoque,
            (SELECT count(*) FROM doacoes)::int AS doacoes`,
  );
  if (qtd.acolhidos === 0) {
    for (const a of acolhidosIniciais) {
      await banco.query(
        `INSERT INTO acolhidos (id, nome, iniciais, idade, municipio, faixa, tom, etiquetas, acolhido_em,
                                alergia, medicacoes, comportamento, escola, documentos)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11::jsonb, $12, $13, $14::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [a.id, a.nome, a.iniciais, a.idade, a.municipio, a.faixa, a.tom, JSON.stringify(a.etiquetas), a.acolhidoEm,
          a.alergia ?? null, JSON.stringify(a.medicacoes), a.comportamento, a.escola ?? null, JSON.stringify(a.documentos)],
      );
    }
  }
  if (qtd.estoque === 0) {
    for (const i of estoqueInicial()) {
      await banco.query(
        `INSERT INTO estoque (id, nome, quantidade, unidade, validade, minimo, categoria)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
        [randomUUID(), i.nome, i.quantidade, i.unidade, i.validade, i.minimo, i.categoria],
      );
    }
  }
  if (qtd.doacoes === 0) {
    for (const d of doacoesIniciais()) {
      await banco.query(
        `INSERT INTO doacoes (id, numero, doador, data, destino, itens, autora)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7) ON CONFLICT DO NOTHING`,
        [randomUUID(), d.numero, d.doador, d.data, d.destino, JSON.stringify(d.itens), "Equipe"],
      );
    }
  }
}

/**
 * Cadastra um usuário ou, se ele já existir, troca nome, senha e perfil (e reativa).
 * Usado pelo script npm run criar-usuario.
 * @returns {Promise<boolean>} true se criou, false se atualizou
 */
export async function salvarUsuario(banco, { id, usuario, nome, senhaHash, perfil = "educadora" }) {
  const { rows } = await banco.query(
    `INSERT INTO usuarios (id, usuario, nome, senha_hash, perfil)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (usuario) DO UPDATE
       SET nome = EXCLUDED.nome, senha_hash = EXCLUDED.senha_hash, perfil = EXCLUDED.perfil, ativo = true,
           senha_temporaria = false, senha_expira_em = NULL, tentativas = 0, bloqueado_em = NULL
     RETURNING (xmax = 0) AS criado`,
    [id, usuario, nome, senhaHash, perfil],
  );
  return rows[0].criado;
}

/**
 * Conecta ao PostgreSQL (Neon, Supabase ou um Postgres local) e prepara as tabelas.
 * @param {string} url connection string, ex.: postgresql://usuario:senha@host/banco?sslmode=require
 * @param {object} [extra] opções extras do Pool (usado nos testes)
 */
export async function abrirBanco(url, extra = {}) {
  if (!url) {
    throw new Error("Defina a variável DATABASE_URL com a connection string do banco.");
  }
  const banco = new Pool({ connectionString: url, max: 5, ...extra });
  // Sem isto, uma queda da conexão em segundo plano derrubaria a API.
  banco.on("error", (erro) => console.error("Erro na conexão com o banco:", erro.message));
  await banco.query(CRIAR_TABELAS);
  await semearDadosIniciais(banco);
  return banco;
}
