# Portal de Notas

Portal de gestão e visualização de notas acadêmicas — implementação educativa em TypeScript seguindo princípios Hexagonal, DDD, CQRS e Event-Driven.

Principais contextos: Identidade & Acesso, Catalogo Academico, Matriculas, Boletim, Vinculo Docente e Relatorios.

---

## Rápido começo (desenvolvimento)

1. Subir dependências de infraestrutura:

```bash
docker compose up -d
```

2. Backend

```bash
# na raiz do repositório
npm install
npm run dev        # inicia em http://localhost:3000
```

3. Frontend

```bash
cd src\apps\portal\frontend
npm install
npm start          # inicia em http://localhost:8032
```

> Copie `.env.example` para `.env` tanto no backend quanto no frontend antes de rodar.

---

## Scripts úteis (raiz)

- npm run dev           — inicia backend em modo de desenvolvimento
- npm run build         — build do backend
- npm test              — executa testes
- npm run lint          — linting
- npm run seed:mongo    — popula dados de exemplo no MongoDB
- npm run seed:mongo:docker — executa seed via container (se não tiver mongosh local)

Frontend (src\apps\portal\frontend):
- npm start             — inicia CRA (porta 8032)
- npm run build         — build do frontend
- npm test              — testes frontend

---

## Infraestrutura

- MongoDB (`mongo:7`) — porta 27017, database: `portal_notas`
- RabbitMQ (`rabbitmq:3-management`) — AMQP 5672, UI 15672

Use `docker compose ps` para verificar serviços.

---

## Variáveis de ambiente

Principais variáveis (veja `.env.example`):

- MONGODB_URI
- RABBITMQ_URL
- RABBITMQ_EXCHANGE
- RABBITMQ_CONNECT_MAX_RETRIES (opcional, padrão: 5)
- RABBITMQ_CONNECT_INITIAL_DELAY_MS (opcional, padrão: 500)
- RABBITMQ_CONNECT_MAX_DELAY_MS (opcional, padrão: 5000)
- JWT_SECRET (obrigatório)
- JWT_REFRESH_SECRET (recomendado; se ausente, é derivado de `JWT_SECRET`)
- FRONTEND_ORIGIN
- REACT_APP_API_URL (frontend)

---

## Segurança da API

- O backend aplica **headers de segurança** com `helmet`.
- O endpoint `POST /auth/login` possui **rate limiting** (janela de 15 minutos, até 10 tentativas por IP).
- Em caso de excesso de tentativas, a API retorna `429` com mensagem orientando a tentar novamente depois.
- Falhas de autenticação retornam mensagem uniforme (**Credenciais inválidas**) para reduzir enumeração de usuários.

## Sessão por cookie e refresh token

- O acesso usa **cookie `httpOnly`** (`portal_access_token`) com vida curta.
- O refresh usa **cookie `httpOnly`** (`portal_refresh_token`) com rotação a cada renovação.
- O endpoint `POST /auth/refresh` emite novos cookies e revoga o refresh anterior.
- O endpoint `POST /auth/logout` revoga a sessão de refresh atual e limpa cookies.

## Health checks

- `GET /health/live`
  - Verifica se o processo HTTP está ativo.
  - Retorno esperado: `200` com `{ ok: true, status: "live" }`.

- `GET /health/ready`
  - Verifica prontidão das dependências críticas (MongoDB e RabbitMQ).
  - Retorna `200` quando pronto e `503` quando não pronto.

---

## Observabilidade e resiliência

- Cada request recebe/propaga `x-request-id`.
- Logs estruturados em JSON para requests, validações e erros não tratados.
- O backend tenta reconectar ao RabbitMQ com retry e backoff exponencial na inicialização/publicação.

---

## Estratégia de sessão (frontend)

### Estado atual

- O frontend utiliza sessão baseada em cookie `httpOnly`.
- Não há persistência de token de acesso em `localStorage`.

### Benefícios

- Reduz risco de exfiltração de token em cenários de XSS.
- Permite renovação de sessão com refresh token rotativo no backend.

### Próximos passos recomendados

1. Reforçar proteção CSRF para operações sensíveis.
2. Implementar revogação por dispositivo/sessão (visão de sessões ativas).
3. Ajustar políticas de expiração por perfil de risco.

---

## Testes de frontend (comportamento)

- `PrivateRoute` agora possui testes cobrindo:
  - estado de loading;
  - redirecionamento para login sem sessão;
  - bloqueio de perfil não autorizado;
  - renderização quando autenticado e autorizado.
- `AuthContext` possui testes para:
  - sincronização inicial com `/auth/me`;
  - fallback para `/auth/refresh`;
  - limpeza de estado quando sessão expira;
  - fluxo de logout.

---

## Baseline operacional de segurança

- **Segredos**
  - Não comite `.env` em repositório.
  - Trate `JWT_SECRET` e `JWT_REFRESH_SECRET` como segredos sensíveis e faça rotação periódica.
- **CORS por ambiente**
  - Defina `FRONTEND_ORIGIN` de acordo com o ambiente (dev/homolog/prod).
  - Evite origem ampla (`*`) em produção.
- **Logs**
  - Não registrar token JWT, senhas, cookies, ou payloads sensíveis.
  - Em erros, priorizar mensagens técnicas sem dados pessoais.

---

## Testes e CI

- O repositório possui workflow de CI em `.github/workflows/ci.yml` com:
  - lint, build e testes de backend;
  - build e testes de frontend;
  - auditoria de dependências.

### Manutenção dos lockfiles

O backend e o frontend são projetos npm independentes. Use Node.js 22, como no CI, e mantenha cada `package-lock.json` junto do respectivo `package.json`. Para sincronizar após uma alteração de dependências e verificar instalações limpas:

```bash
npm install --package-lock-only
npm install --package-lock-only --prefix src/apps/portal/frontend
npm ci
npm ci --prefix src/apps/portal/frontend
```

Revise e versione os lockfiles alterados com os manifests correspondentes. Na estabilização da Fase 1, os lockfiles existentes já estavam sincronizados; não foi necessária troca de versões ou do `react-scripts`.

### Governança de segurança automatizada

- **CodeQL** em `.github/workflows/codeql.yml` para análise estática contínua.
- **Dependabot** em `.github/dependabot.yml` para atualizações semanais de dependências e GitHub Actions. Cada atualização de versão é proposta em PR individual, limitado a cinco PRs abertos por ecossistema para manter lotes pequenos; atualizações de segurança são tratadas separadamente.
- **Secret scanning em CI** com Gitleaks em `.github/workflows/secret-scanning.yml`.

### Política de falha no pipeline

- **Bloqueante**: lint/build/test e auditoria de dependências de produção do backend (`npm audit --omit=dev --audit-level=moderate`).
- **Advisory (temporário)**: auditoria de dependências de produção do frontend (`npm audit --prefix src/apps/portal/frontend --omit=dev --audit-level=moderate`). A cadeia legada do `react-scripts` ainda reporta vulnerabilidades; os resultados ficam visíveis no CI, mas não bloqueiam merge até a atualização controlada dessa cadeia.

### Rotina e critérios para atualizar dependências

1. Revisar semanalmente os PRs do Dependabot; tratar primeiro PRs de segurança, priorizando dependências de produção e severidade crítica/alta, e fechar PRs substituídos ou obsoletos.
2. Revisar patches antes de minors; majors por último e individualmente. Não agrupar atualizações nem projetos: backend e frontend mantêm manifests e lockfiles separados.
3. Antes do merge, exigir CI verde, revisar o diff do lockfile e confirmar instalação limpa (`npm ci` no projeto afetado), testes/build e auditoria. Para o frontend, considerar explicitamente o resultado advisory e registrar findings legados que ainda não possam ser corrigidos sem mudança maior.
4. Não habilitar auto-merge: um revisor aprova os critérios acima, e mudanças major exigem avaliação de compatibilidade e impacto.

Comandos para verificar ambos os projetos localmente:

```bash
npm ci
npm audit --omit=dev --audit-level=moderate
npm ci --prefix src/apps/portal/frontend
npm audit --prefix src/apps/portal/frontend --omit=dev --audit-level=moderate
```

---

## Plano de modernização do frontend (`react-scripts`)

Planejamento incremental recomendado:

1. **Inventário de compatibilidade**: mapear bibliotecas e scripts acoplados ao CRA.
2. **PoC com Vite**: criar branch de experimento com build paralelo (sem troca imediata).
3. **Migração de testes**: alinhar setup de testes (`jest`/`vitest`) antes do cutover.
4. **Cutover controlado**: trocar o pipeline de build em PR dedicado com rollback simples.

---

## Boas práticas e notas importantes

- O frontend NÃO deve conectar diretamente ao RabbitMQ — consuma via API/projeções.
- Sempre incluir `?turmaId=` nas chamadas que exigem `turmaId` (boletins/disciplinas).
- Validar `res.ok` antes de chamar `res.json()` em requests fetch.

---

## Contribuindo

1. Abra uma issue descrevendo a mudança.
2. Crie um branch nomeado `feat/<descricao>` ou `fix/<descricao>`.
3. Faça PR com descrição e link para issue.
