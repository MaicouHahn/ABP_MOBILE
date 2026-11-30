import pg from "pg";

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
`;

/** Formato aceito para o nome de usuário: "carla.souza", "joao_2", etc. */
export const FORMATO_USUARIO = /^[a-z0-9._-]{3,40}$/;

/**
 * Cadastra um usuário ou, se ele já existir, troca o nome e a senha.
 * @returns {Promise<boolean>} true se criou, false se atualizou
 */
export async function salvarUsuario(banco, { id, usuario, nome, senhaHash }) {
  const { rows } = await banco.query(
    `INSERT INTO usuarios (id, usuario, nome, senha_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (usuario) DO UPDATE SET nome = EXCLUDED.nome, senha_hash = EXCLUDED.senha_hash
     RETURNING (xmax = 0) AS criado`,
    [id, usuario, nome, senhaHash],
  );
  return rows[0].criado;
}

/** Cadastra um usuário novo. Devolve false se o nome de usuário já existe (não altera nada). */
export async function criarUsuario(banco, { id, usuario, nome, senhaHash }) {
  const { rowCount } = await banco.query(
    `INSERT INTO usuarios (id, usuario, nome, senha_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (usuario) DO NOTHING`,
    [id, usuario, nome, senhaHash],
  );
  return rowCount === 1;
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
  return banco;
}
