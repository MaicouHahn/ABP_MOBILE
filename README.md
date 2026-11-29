# Acolher

App mobile para a **Nossa Casa** (Criciúma/SC), casa de acolhimento institucional de crianças e adolescentes. O objetivo é substituir os cadernos de papel e os grupos de WhatsApp usados no plantão por um único aplicativo.

> ABP de **Desenvolvimento Mobile** · Engenharia de Software, 5ª fase · SATC 2026.2

## Arquitetura

```
App (Expo / React Native)  ──HTTPS──►  API Node.js (Render)  ──►  PostgreSQL (Neon)
```

| Parte | Pasta | Tecnologia | Onde roda |
|---|---|---|---|
| App mobile | raiz | Expo, React Native, TypeScript | Celular (Expo Go) ou emulador |
| API | `backend/` | Node.js (`node:http`) + `pg` | Nuvem: Render (ou no PC, para desenvolver) |
| Banco de dados | — | PostgreSQL | Nuvem: Neon |

## Estado atual

- Telas: login, início, acolhidos, prontuário, registro rápido, diário do plantão, estoque e doações.
- **Login de verdade:** só entra quem está cadastrado no banco. As senhas são guardadas com hash (scrypt) e a API devolve um token (JWT, válido por 12 h). Depois de 5 senhas erradas, o usuário fica bloqueado por 15 minutos.
- **Registros do plantão** são salvos no PostgreSQL pela API. A autora do registro vem do login, não do app.
- Acolhidos, estoque e doações ainda usam dados de exemplo em memória.

### Rotas da API

| Método | Rota | Login? | O que faz |
|---|---|---|---|
| GET | `/health` | não | Confere se a API e o banco estão no ar |
| POST | `/login` | não | Recebe `{ usuario, senha }` e devolve `{ token, usuario }` |
| GET | `/registros` | sim | Lista os registros do plantão |
| POST | `/registros` | sim | Cria um registro |

Rotas com login exigem o cabeçalho `Authorization: Bearer <token>`.

Protótipo completo (Figma): https://www.figma.com/design/cE8d6YVtWiO9QyuOXTC2aR

## Pré-requisitos

- **Node.js 22.12 ou mais recente** (recomendado: 24). Confira com `node -v`.
- **Git**.
- Um banco PostgreSQL. Usamos o **Neon** (https://neon.tech), plano gratuito.
- No celular, o app **Expo Go**. Outra opção é um emulador Android ou o simulador do iOS.

## Como rodar

São dois terminais: um para a API e outro para o app. Se a API já estiver publicada no Render, pule a parte 1.

### 1. API (terminal 1)

```bash
cd backend
npm install
```

Crie o arquivo `backend/.env` com a connection string do Neon (painel do Neon → **Connect**):

```
DATABASE_URL=postgresql://usuario:senha@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require
```

No PowerShell, dá para criar assim (troque pela sua string):

```powershell
Set-Content -Path .env -Value "DATABASE_URL=postgresql://..."
```

> O `.env` tem a senha do banco. Ele está no `.gitignore` e **nunca** deve ir para o GitHub.

Gere o segredo dos tokens de login (grava `JWT_SECRET` no `.env`):

```bash
npm run gerar-segredo
```

Cadastre as educadoras (o comando pergunta usuário, nome e senha; rodar de novo com o mesmo usuário troca a senha):

```bash
npm run criar-usuario
```

> Como o banco é o mesmo do Neon, os usuários cadastrados aqui já valem para a API publicada no Render.

Inicie a API:

```bash
npm start
```

Deve aparecer `API Acolher na porta 3000 (PostgreSQL conectado)`. As tabelas são criadas sozinhas na primeira vez. Teste em http://localhost:3000/health.

### 2. App (terminal 2, na raiz do projeto)

```bash
npm install
npx expo install --fix
```

Crie o `.env` da raiz com o endereço da API:

```
# API no Render:
EXPO_PUBLIC_API_URL=https://acolher-api.onrender.com
# ou API no seu PC (IPv4 do comando ipconfig + :3000):
EXPO_PUBLIC_API_URL=http://192.168.0.101:3000
```

Use só uma das duas linhas. No emulador Android com a API local, não precisa de `.env` (o app usa `10.0.2.2:3000`).

```bash
npx expo start -c
```

- **Celular:** leia o QR code com o Expo Go. Com a API local, celular e PC precisam estar na mesma rede.
- **Emulador:** pressione `a` (Android) ou `i` (iOS).

Para conferir a tipagem: `npm run typecheck`.

### Testes da API

```bash
cd backend
npm test
```

O teste precisa de `TEST_DATABASE_URL` no `backend/.env` (veja `backend/.env.example`). Ele cria um schema temporário, testa e apaga, sem mexer nas tabelas reais. Sem essa variável, o teste é pulado.

## Publicar a API no Render

1. Crie uma conta em https://render.com (entre com o GitHub).
2. **New → Web Service** e escolha este repositório.
3. Preencha:
   - **Root Directory:** `backend`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Region:** Virginia (US East), a mesma região do banco no Neon
   - **Instance Type:** Free
4. Em **Environment Variables**, adicione:
   - `DATABASE_URL`: a connection string do Neon
   - `JWT_SECRET`: o mesmo valor do seu `backend/.env` (`npm run gerar-segredo` mostra de novo)
5. Em **Advanced → Health Check Path**, coloque `/health`.
6. Crie o serviço. A URL pública fica no topo da página (ex.: `https://acolher-api.onrender.com`).
7. Coloque essa URL no `.env` da raiz do app e reinicie com `npx expo start -c`.

> O plano gratuito do Render "dorme" após ~15 min sem uso e a primeira requisição pode levar ~50 s. Antes de apresentar, abra `/health` no navegador para acordar a API.

## Próximos passos

- [x] API de autenticação (usuário, senha com hash e token JWT) e proteção das rotas
- [ ] Tela/rota para a coordenação cadastrar usuários pelo app
- [ ] Tabelas e rotas de acolhidos, estoque e doações
- [ ] Editar e excluir registros

## Fluxo de trabalho

- A branch `main` é protegida. Cada tarefa é feita em `feature/<nome>` e entra por pull request.
- Commits seguem o padrão *Conventional Commits* (`feat:`, `fix:`, `docs:`).
- Backlog e sprints ficam no GitHub Projects.

## Equipe

| Integrante | Papel |
|---|---|
| _[Maicou](https://github.com/MaicouHahn)_ | Product Owner |
| _[Guilherme](https://github.com/gvm7b)_ | Scrum Master |
| _[Yasmin](https://github.com/bfontanayasmin)_ | Desenvolvimento / UX |
| _[Evandro Luiz](https://github.com/evandroluizrd)_ | Desenvolvimento |
