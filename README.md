# JR Santana — Site, Agendamento de Visitas e Painel Administrativo

Aplicação fullstack completa para uma empresa de construções e reformas: site
institucional, cadastro e login de clientes, agendamento de visitas técnicas e
painel administrativo para gestão de horários e atendimentos.

Projeto pensado de ponta a ponta — da experiência visual ao banco de dados,
passando por autenticação, regras de negócio, testes de integração e deploy.

[![Demo ao vivo](https://img.shields.io/badge/Demo-jr--reformas.vercel.app-C9A24B?style=for-the-badge&logo=vercel&logoColor=black)](https://jr-reformas.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma_7-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

**Demo ao vivo:** https://jr-reformas.vercel.app/  
*As imagens deste README foram capturadas de um ambiente local com dados
fictícios de demonstração — nenhum dado real de produção é exibido.*

---

## Screenshots

### Site institucional

![Página inicial do site](docs/screenshots/01-home.png)

| Serviços | Login e cadastro |
| --- | --- |
| ![Página de serviços](docs/screenshots/02-servicos.png) | ![Tela de login](docs/screenshots/04-login.png) |

### Área do cliente

| Visão geral | Agendar visita |
| --- | --- |
| ![Painel do cliente](docs/screenshots/05-conta-cliente.png) | ![Fluxo de agendamento](docs/screenshots/07-agendar.png) |

![Meus agendamentos](docs/screenshots/06-meus-agendamentos.png)

### Painel administrativo

![Visão geral do admin](docs/screenshots/08-admin-visao-geral.png)

| Gestão de agenda | Agendamentos |
| --- | --- |
| ![Agenda administrativa](docs/screenshots/09-admin-agenda.png) | ![Lista de agendamentos do admin](docs/screenshots/10-admin-agendamentos.png) |

### Responsivo

<img src="docs/screenshots/11-home-mobile.png" alt="Versão mobile da página inicial" width="320" />

---

## Sobre o projeto

A JR Santana precisava de mais do que um site: queria organizar a demanda por
visitas técnicas, evitar sobreposição de horários e oferecer autoatendimento
aos clientes, sem perder o atendimento próximo da equipe.

A aplicação cobre o fluxo completo:

1. o visitante conhece os serviços e entra em contato;
2. cria uma conta ou faz login como cliente;
3. escolhe um horário livre e descreve a obra;
4. acompanha e gerencia suas visitas;
5. o administrador cria horários, bloqueia períodos e acompanha todos os
   agendamentos.

## Funcionalidades

**Site e aquisição de clientes**
- Home com proposta de valor, serviços, como funciona, galeria, depoimentos,
  FAQ e chamada para WhatsApp.
- Páginas de serviços e contato com formulário de orçamento direcionado ao
  WhatsApp.
- Layout responsivo, com identidade visual própria (grafite + dourado + creme).

**Conta do cliente**
- Cadastro, login, logout e edição de perfil.
- Recuperação e alteração de senha com token de uso único.
- Agendamento em três passos: data → detalhes da obra → confirmação.
- Listagem de visitas futuras, passadas e canceladas.
- Cancelamento com regra de antecedência de 24 horas.

**Painel administrativo**
- Dashboard com indicadores de visitas do dia, próximas visitas, horários
  livres e cancelamentos.
- Criação, bloqueio e exclusão de horários de atendimento.
- Listagem paginada de agendamentos com dados de contato do cliente.
- Briefing da obra gerado por IA (Gemini) sob demanda no card do agendamento:
  resumo, serviços prováveis, pontos de atenção, perguntas ao cliente e
  checklist da visita.
- Rotas e APIs protegidas por papel (`ADMIN` / `CUSTOMER`).

## Decisões técnicas

- **Camada `services` como única ponte com o Prisma.** Nenhum componente ou
  route handler importa `@/lib/prisma` diretamente; a regra é garantida por
  ESLint (`no-restricted-imports`).
- **Status derivado na leitura.** Visitas confirmadas cujo horário já passou
  viram `DONE` automaticamente, sem depender de cron ou job de escrita.
- **Barreira contra double booking no banco.** Um índice único parcial impede
  dois agendamentos ativos para o mesmo horário mesmo sob concorrência.
- **Status HTTP e erros de negócio tipados** nos services, com validação Zod
  compartilhada entre frontend e backend.
- **Testes de integração reais.** Os testes rodam contra um PostgreSQL de
  verdade via Docker, sem mocks do Prisma.
- **Segurança desde o início.** JWT em cookie `httpOnly`, hash de senha com
  bcrypt, rate limit no banco, headers de segurança e proteção contra
  enumeração de contas.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, `proxy.ts`) |
| Linguagem | TypeScript (strict) |
| Banco | PostgreSQL + Prisma 7 (`@prisma/adapter-pg`) |
| Estilo | Tailwind CSS 4 |
| Validação | Zod (schemas compartilhados em `src/lib/schemas`) |
| Auth | JWT em cookie `httpOnly` (`jose`) + `bcryptjs` |
| E-mail | Resend |
| IA | Gemini API (`@google/genai`), briefing da obra sob demanda |
| Testes | Jest + PostgreSQL real (sem mocks do Prisma) |

## Estrutura

```text
src/
  app/            rotas, páginas e route handlers
  components/     UI reutilizável
  lib/            utilidades, schemas, sessão, formatadores
  services/       ÚNICA camada que fala com o Prisma
  generated/      Prisma Client gerado (não versionado)
prisma/           schema, migrations e seed
tests/            testes de integração (services, rotas e proxy)
docs/screenshots/ imagens usadas neste README
```

## Como rodar localmente

Pré-requisitos: Node 20+, Docker (para o PostgreSQL) e o PostgreSQL de
desenvolvimento.

```bash
npm install                 # roda `prisma generate` no postinstall
cp .env.example .env        # preencha JWT_SECRET, APP_URL e ADMIN_*
npm run db:migrate          # aplica as migrations
npm run db:seed             # cria o usuário admin (idempotente)
npm run dev
```

O seed lê `ADMIN_EMAIL` e `ADMIN_PASSWORD` e **só grava a senha na criação** do
usuário. Rodá-lo novamente mantém a senha atual e apenas garante
`role = ADMIN`. Os horários de atendimento são criados pelo painel em
`/admin/agenda`.

### Variáveis de ambiente

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `DATABASE_URL` | sim | conexão do Postgres (em produção, use a URL *pooled*) |
| `DIRECT_URL` | em produção | conexão direta usada apenas por `migrate`/`seed` |
| `ADMIN_EMAIL` | no seed | e-mail do admin criado por `npm run db:seed` |
| `ADMIN_PASSWORD` | no seed | senha inicial do admin (mínimo 6 caracteres) |
| `JWT_SECRET` | sim | assinatura dos JWTs de sessão e de reset |
| `APP_URL` | sim | base dos links de e-mail e metadata (somente servidor) |
| `RESEND_API_KEY` | em produção | envio do e-mail de recuperação |
| `EMAIL_FROM` | não | remetente verificado no Resend |
| `EXPOSE_RESET_TOKEN` | **nunca em produção** | devolve o token de reset na resposta (só para testes locais) |
| `GEMINI_API_KEY` | para o briefing por IA | chave da Gemini API; sem ela o briefing do painel responde 503 |
| `GEMINI_MODEL` | não | modelo Flash do Gemini (padrão `gemini-3.5-flash-lite`) |

Sem `RESEND_API_KEY` a recuperação de senha responde 200 (para não revelar se a
conta existe), mas **não envia** o e-mail e registra um `console.error`.

**Limitação do Resend sem domínio próprio:** o remetente padrão
(`onboarding@resend.dev`) é o endereço de testes do Resend e só entrega para o
e-mail dono da conta Resend. Para enviar recuperação de senha a clientes reais é
preciso verificar um domínio próprio no Resend (registros DNS) e configurar
`EMAIL_FROM` com esse domínio. Enquanto isso não é feito, a API do Resend recusa
outros destinatários; o erro retornado pelo SDK é registrado no log do servidor
e o envio falha explicitamente, sem afetar a resposta neutra da rota.

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` / `npm start` | build e execução de produção |
| `npm run lint` | ESLint (inclui a regra de acesso ao Prisma) |
| `npm test` | Jest (sobe o Docker e prepara o banco de teste) |
| `npm run db:migrate` | `prisma migrate dev` no banco de desenvolvimento |
| `npm run db:seed` | cria o admin inicial (`ADMIN_EMAIL`/`ADMIN_PASSWORD`), idempotente |
| `npm run db:generate` | regenera o Prisma Client |
| `npm run db:studio` | Prisma Studio |

## Testes

Os testes de integração usam um PostgreSQL real no Docker, não mocks do Prisma.

```bash
npm test
```

O `pretest` faz tudo automaticamente:

1. sobe o container de `docker-compose.yml`;
2. gera o Prisma Client;
3. cria o database `jr_reformas_test` se necessário;
4. aplica as migrations nesse database.

Os specs rodam em série (`maxWorkers: 1`) e truncam as tabelas antes de cada
caso. São mockados apenas `next/headers` (cookie store), `@/lib/mail`,
`@/lib/background` (para o `after()` rodar dentro do teste) e `@/lib/ai/gemini`
(nenhuma chamada real à API do Gemini nos testes).

Cobertura funcional: cadastro/login/logout, perfil e senha, recuperação de senha
(token de uso único e revogação de sessão), rate limit, slots, agendamentos
(criação, cancelamento, status derivado), paginação do admin, serializers e
proxy de rotas.

## Segurança

- Senhas com `bcrypt` (10 rounds); nunca retornadas pela API.
- JWT em cookie `httpOnly`, `SameSite=Lax`, `Secure` em produção.
- Trocar/redefinir a senha grava `passwordChangedAt` e **revoga** tokens emitidos
  antes disso; o token de reset vale uma vez só.
- Rate limit em Postgres (`RateLimitCounter`): login 10/15 min por IP+e-mail,
  recuperação 5/15 min por IP e 3/15 min por e-mail. Responde `429` com
  `Retry-After`.
- Headers de segurança (CSP, HSTS em produção, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`) em `next.config.ts`.
- Recuperação de senha responde de forma neutra para não permitir enumeração de
  e-mails. O envio usa `after()` para não vazar tempo de resposta.
- O briefing por IA envia **somente a descrição da obra** ao Gemini: nome,
  e-mail, telefone, endereço e observações nunca saem do servidor. A rota é
  restrita a `ADMIN`, idempotente sem `force` (evita gastar cota à toa) e tem
  rate limit próprio por admin (10 gerações a cada 15 minutos).

## Briefing por IA (Gemini)

No painel `/admin/agendamentos`, cada card tem a seção **Briefing da IA**. O
administrador clica em «Gerar briefing com IA» e recebe, a partir da descrição
da obra, um resumo estruturado com serviços prováveis, pontos de atenção,
perguntas para o cliente e checklist da visita técnica.

- O resultado é validado com Zod, gravado em `AppointmentBriefing` e incluído
  apenas na listagem do admin (o cliente não recebe esse campo).
- Sem `force`, um briefing já existente é devolvido sem chamar a API.
- `GEMINI_MODEL` permite trocar o modelo sem alterar código; confirme o nome
  vigente e os limites do plano gratuito em ai.google.dev/gemini-api/docs.
- No **plano gratuito** o Google pode usar os dados enviados para melhorar
  produtos — por isso a API recebe apenas a descrição da obra, nunca dados
  pessoais do cliente. Cota gratuita é por projeto (RPM e RPD, reset à meia-noite
  do Pacífico); erros de cota viram `429` e falhas do provedor viram `502`/`504`.
- Sem `GEMINI_API_KEY`, o botão responde `503` com mensagem amigável.

## Deploy na Vercel

1. Crie o Postgres pelo Marketplace (Neon/Supabase) e use a **connection string
   pooled** em `DATABASE_URL`.
2. Configure `JWT_SECRET`, `APP_URL`, `RESEND_API_KEY` e `EMAIL_FROM`. Não
   configure `EXPOSE_RESET_TOKEN`.
3. O build roda `prisma generate` via `postinstall`. Aplique as migrations com
   `npx prisma migrate deploy` usando a URL **direta** (`DIRECT_URL`) e crie o
   admin com `npm run db:seed` — os dois comandos são manuais e **não** rodam no
   build:

   ```bash
   DATABASE_URL="$DIRECT_URL" npx prisma migrate deploy
   DATABASE_URL="$DIRECT_URL" npm run db:seed
   ```

   Depois do primeiro login em `/admin`, troque a senha em `/admin/conta`.

Limitações conhecidas:

- O rate limit é de janela fixa e grava uma linha por tentativa — adequado ao
  volume do site, não a tráfego de larga escala.
- O rate limit roda na aplicação (route handlers), não na borda: ele protege
  contas e caixas de e-mail, não a cota de invocações da plataforma.
- `Appointment_active_slot_key` é um índice único parcial criado só na migration
  (ver comentário no `schema.prisma`); recrie-o à mão após um `prisma db pull`.
- Os horários não são gerados automaticamente: o admin precisa criar novos slots
  em `/admin/agenda` para manter o site com disponibilidade.
- O envio de e-mails usa o Resend em modo de teste (`onboarding@resend.dev`) por
  enquanto não há um domínio próprio verificado — ver a limitação descrita em
  [Variáveis de ambiente](#variáveis-de-ambiente).
- O briefing por IA depende do plano gratuito do Gemini: a cota (RPM/RPD) é por
  projeto e, ao esgotar, o botão responde `429` até a janela reabrir. Se o
  catálogo mudar, ajuste o modelo em `GEMINI_MODEL` sem alterar código.

## Identidade visual

Paleta preto/grafite + dourado + creme, tipografia Archivo (display) e Inter
(texto). Textos, contatos e placeholders da empresa ficam centralizados em
`src/lib/config.ts`.
