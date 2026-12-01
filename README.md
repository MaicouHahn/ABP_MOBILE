# Acolher

App mobile para a **Nossa Casa** (Criciúma/SC), casa de acolhimento institucional de crianças e adolescentes. O objetivo é substituir os cadernos de papel e os grupos de WhatsApp usados no plantão por um único aplicativo.

> ABP de **Desenvolvimento Mobile** · Engenharia de Software, 5ª fase · SATC 2026.2

## Links

| | |
|---|---|
| API publicada (Render) | https://acolher-api-xm43.onrender.com |
| Teste rápido da API | https://acolher-api-xm43.onrender.com/health |

> Para só testar o app, use a API publicada: crie o `.env` na raiz com
> `EXPO_PUBLIC_API_URL=https://acolher-api-xm43.onrender.com`, rode `npx expo start -c` e entre com o usuário de teste fornecido pela equipe.
> O plano gratuito do Render "dorme" após ~15 min sem uso; o primeiro acesso pode levar até 1 minuto.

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
- **Login de verdade, com perfis:** só entra quem está cadastrado no banco. São 5 perfis (Educadora, Supervisora, Equipe técnica, Administrativo e Coordenação), e o app abre a área certa para cada um. As senhas são guardadas com hash (scrypt) e a API devolve um token (JWT, válido por 12 h).
- **Segurança de acesso:** depois de 5 senhas erradas, a conta fica **bloqueada** até a coordenação gerar uma senha temporária. Senhas temporárias (formato `Plantao-1234`) valem 24 h e obrigam a pessoa a criar a própria senha no primeiro acesso. A coordenação pode encerrar as sessões ou desativar alguém, e isso vale na hora.
- **Área da coordenação** (igual ao protótipo do Figma): Painel com pendências, Gestão, Equipe e acessos, Novo usuário, senha temporária, cadastro de acolhido em 4 etapas e Relatórios.
- **Estoque e doações** só aparecem para quem é "responsável pela despensa" (ou é supervisora, administrativo ou coordenação).
- **Editar e excluir:** a educadora edita ou exclui os próprios registros por até 12 h; a coordenação, qualquer um. A coordenação também edita e desliga acolhidos e cancela recibos, e a despensa ajusta ou remove itens do estoque. Exclusões pedem motivo e não apagam do banco (registros e recibos ficam marcados; acolhidos desligados saem da lista).
- **Auditoria de acessos:** grava entradas no app, senhas erradas, bloqueios, prontuários abertos e toda alteração ou exclusão, com nome e horário. A coordenação consulta em Gestão → Auditoria (ou "Histórico" no prontuário).
- **Configurações:** vagas por município, horários dos turnos e contato da coordenação, editáveis pelo app.
- **Tudo fica no PostgreSQL:** acolhidos, registros do plantão, estoque e doações (recibos com número sequencial). A autora de registros e recibos vem do login, não do app.
- Na primeira vez que a API liga, ela cria as tabelas e insere **dados fictícios de exemplo** (7 acolhidos, 9 itens de estoque e 2 recibos) nas tabelas vazias.

### Rotas da API

| Método | Rota | Login? | O que faz |
|---|---|---|---|
| GET | `/health` | não | Confere se a API e o banco estão no ar |
| POST | `/login` | não | Recebe `{ usuario, senha }` e devolve `{ token, usuario, precisaTrocarSenha }` |
| POST | `/senha/pedido` | não | "Esqueci minha senha": avisa a coordenação |
| GET | `/eu` | sim | Dados de quem está logado |
| POST | `/eu/senha` | sim | `{ senhaAtual, novaSenha }`: troca a senha (primeiro acesso) |
| GET | `/registros` | sim | Lista os registros do plantão |
| POST | `/registros` | sim | Cria um registro (o acolhido precisa existir no banco) |
| GET | `/acolhidos` | sim | Lista os acolhidos |
| GET | `/estoque` | sim | Lista os itens do estoque |
| POST | `/estoque/entradas` | despensa | `{ nome, quantidade, validade }`: soma ao item de mesmo nome ou cria um novo |
| GET | `/doacoes` | sim | Lista os recibos de doação |
| POST | `/doacoes` | despensa | `{ doador, data, destino, itens }`: emite um recibo com o próximo número |
| POST | `/acolhidos` | coordenação | Cadastro de acolhido (4 etapas) |
| GET | `/relatorios?periodo=mes\|trimestre\|ano` | coordenação | Números do Balanço Social e relatórios |
| GET | `/usuarios` | coordenação | Lista a equipe |
| POST | `/usuarios` | coordenação | Cria usuário e devolve a senha temporária |
| PATCH | `/usuarios/:id` | coordenação | Altera nome, celular, perfil, equipe, despensa ou ativo |
| POST | `/usuarios/:id/senha-temporaria` | coordenação | Gera senha temporária e desbloqueia a conta |
| POST | `/usuarios/:id/encerrar-sessoes` | coordenação | Desconecta todos os celulares da pessoa |
| GET | `/pedidos-senha` | coordenação | Pedidos de "Esqueci minha senha" em aberto |
| PATCH | `/registros/:id` | autora (12 h) ou coordenação | `{ observacao?, quantidade? }` |
| DELETE | `/registros/:id` | autora (12 h) ou coordenação | `{ motivo }` — marca como excluído |
| PATCH | `/acolhidos/:id` | coordenação | Edita o prontuário (só os campos enviados) |
| POST | `/acolhidos/:id/desligar` | coordenação | `{ data, motivo }` |
| POST | `/acolhidos/:id/visto` | sim | Registra na auditoria que o prontuário foi aberto |
| PATCH | `/estoque/:id` | despensa | `{ nome?, quantidade?, minimo?, validade?, categoria?, unidade? }` |
| DELETE | `/estoque/:id` | despensa | `{ motivo? }` |
| POST | `/doacoes/:id/cancelar` | coordenação | `{ motivo }` |
| GET | `/auditoria` | coordenação | `?categoria=acesso\|alteracao\|exclusao&busca=&antes=&entidade=&entidadeId=` (50 por vez) |
| GET | `/configuracoes` | sim | Vagas, turnos e contato da coordenação |
| PATCH | `/configuracoes` | coordenação | `{ vagas?, turnos?, coordenacao?, nomeCasa? }` |
| GET | `/config/publica` | não | Contato da coordenação (tela "Esqueci minha senha") |

Datas sem horário (validade, data da doação, data de acolhimento) usam o formato `AAAA-MM-DD`.

Rotas com login exigem o cabeçalho `Authorization: Bearer <token>`.

Protótipo completo (Figma): https://www.figma.com/design/cE8d6YVtWiO9QyuOXTC2aR

## Pré-requisitos

- **Node.js 22.12 ou mais recente** (recomendado: 24). Confira com `node -v`.
- **Git**.
- Um banco PostgreSQL. Usamos o **Neon** (https://neon.tech), plano gratuito.
- No celular, o app **Expo Go**. Outra opção é um emulador Android ou o simulador do iOS.

## Como rodar

Baixe o projeto:

```bash
git clone https://github.com/MaicouHahn/ABP_MOBILE.git
cd ABP_MOBILE
```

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

Cadastre a **primeira coordenadora** (o comando pergunta usuário, nome, perfil e senha; escolha o perfil **5 · Coordenação**):

```bash
npm run criar-usuario
```

O resto da equipe a coordenação cadastra **pelo app**: Gestão → Equipe e acessos → Novo usuário. Cada pessoa recebe uma senha temporária e cria a própria senha no primeiro acesso. Rodar o comando de novo com um usuário que já existe troca a senha e o perfil e desbloqueia a conta.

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
- [x] Perfis de acesso e área da coordenação (Painel, Gestão, Equipe, Novo usuário, senha temporária)
- [x] Tabelas e rotas de acolhidos, estoque e doações
- [x] Cadastrar acolhido pelo app (4 etapas)
- [x] Relatórios
- [ ] Fotos de acolhidos e de documentos (precisa de armazenamento de arquivos)
- [x] Auditoria de acessos e Configurações
- [x] Editar e excluir registros, editar e desligar acolhidos, ajustar estoque, cancelar recibos
- [ ] Telas da educadora no padrão novo do Figma (Medicações do dia, Ocorrência, Passagem de plantão, Notificações, Prontuário completo)
- [ ] Exportar a auditoria e os relatórios em PDF

## Fluxo de trabalho

- A branch `main` é protegida. Cada tarefa é feita em `feature/<nome>` e entra por pull request.
- Commits seguem o padrão *Conventional Commits* (`feat:`, `fix:`, `docs:`).
- Backlog e sprints ficam no GitHub Projects.

## Equipe

| Integrante                                         | Papel                |
| -------------------------------------------------- | -------------------- |
| [*Maicou*](https://github.com/MaicouHahn)          | Product Owner        |
| [*Guilherme*](https://github.com/gvm7b)            | Scrum Master         |
| [*Yasmin*](https://github.com/bfontanayasmin)      | Desenvolvimento / UX |
| [*Evandro Luiz*](https://github.com/evandroluizrd) | Desenvolvimento      |
