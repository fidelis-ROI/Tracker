# API pública do Tracker (`/api/v1`)

API REST por **token** para integrações externas (scripts, n8n, Zapier, formulários) gerarem/preencherem/acompanharem/medirem cards, e lerem clientes e NPS.

## Autenticação
Defina a variável de ambiente **`TRACKER_API_TOKEN`** (no Railway → serviço Tracker → Variables) com um segredo forte (ex.: `openssl rand -hex 32`). Toda requisição envia:

```
Authorization: Bearer <TRACKER_API_TOKEN>
```

(ou o header `x-api-key: <TRACKER_API_TOKEN>`). Sem a variável configurada, a API **nega tudo** (401). O token dá acesso total — guarde com cuidado e troque se vazar.

Base URL: `https://tracker-production-b258.up.railway.app`

## Endpoints

### Descobrir IDs
- `GET /api/v1/boards` — boards + tags (ids para criar cards).
- `GET /api/v1/clients` — clientes.
- `GET /api/v1/collaborators` — operadores (responsáveis).

### Clientes
- `POST /api/v1/clients` — cria cliente. Body: `name` obrigatório; `slug` opcional (gerado a partir do nome se omitido; se enviado e já existir, retorna 409); opcionais `hasDesigner (default true), active (default true), brand (roi|nitroads, default roi), color (#RRGGBB — cor no kanban; null/omitido = automática), ticket, contractDate (ISO), services (array), setupFee, setupInstallments, operatorIds (array de collaboratorId), links ([{label,url}]), driveUrl, usefulInfo, logoUrl1..3, notes`.

### Cards
- `POST /api/v1/cards` — cria. Body: `boardId` e `title` obrigatórios; opcionais `description, status, priority (baixa|media|alta), assigneeId, tagId, clientId, parentId, dueDate (ISO), checklist ([{text, done?}]), actorName`.
- `GET /api/v1/cards?boardId=&status=&clientId=&assigneeId=&overdue=true&limit=50` — lista/filtra.
- `GET /api/v1/cards/:id` — card completo (checklist, comentários, subtarefas).
- `PATCH /api/v1/cards/:id` — atualiza/move/preenche. Body: qualquer de `title, description, status, priority, assigneeId, coAssigneeId, tagId, clientId, startDate, dueDate, actorName`.
- `POST /api/v1/cards/:id/comments` — Body: `body` (texto), `actorName` opcional.

### Checklist
- `POST /api/v1/cards/:id/checklist` — adiciona itens ao fim do checklist. Body: `items` (`[{text, done?}]`, obrigatório), `actorName` opcional. Registra na timeline.
- `PATCH /api/v1/cards/:id/checklist/:itemId` — marca feito/reabre ou edita o texto. Body: `done` e/ou `text`, `actorName` opcional. Registra na timeline quando o item é marcado como feito ou reaberto.
- Apagar item **não** é exposto na API — remoção só pela tela.

### Medir
- `GET /api/v1/metrics?boardId=&clientId=` → `{ total, open, done, overdue, byStatus, byPriority, byAssignee[] }`.

### NPS (leitura)
- `GET /api/v1/nps?clientId=&month=YYYY-MM&limit=100` — respostas de NPS (nota aquisição/entrega, comentário, data, cliente, operadores).

Status possíveis do card: `backlog, todo, doing, review, blocked, done`.

## Exemplos (curl)

```bash
TOKEN="<seu-token>"
BASE="https://tracker-production-b258.up.railway.app"

# 1) descobrir um board e seus ids
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/v1/boards"

# 1b) criar um cliente (slug gerado a partir do nome)
curl -s -X POST "$BASE/api/v1/clients" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Loja Exemplo","brand":"nitroads","hasDesigner":true}'

# 2) gerar um card
curl -s -X POST "$BASE/api/v1/cards" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"boardId":"<BOARD_ID>","title":"Criar campanha X","priority":"alta","dueDate":"2026-12-05T23:59","assigneeId":"<COLLAB_ID>","clientId":"<CLIENT_ID>"}'

# 3) mover para "doing"
curl -s -X PATCH "$BASE/api/v1/cards/<CARD_ID>" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"doing"}'

# 4) comentar
curl -s -X POST "$BASE/api/v1/cards/<CARD_ID>/comments" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"body":"Primeira versão no ar","actorName":"n8n"}'

# 4b) adicionar itens ao checklist
curl -s -X POST "$BASE/api/v1/cards/<CARD_ID>/checklist" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"items":[{"text":"Briefing aprovado"},{"text":"Criativos no ar"}],"actorName":"n8n"}'

# 4c) marcar um item do checklist como feito
curl -s -X PATCH "$BASE/api/v1/cards/<CARD_ID>/checklist/<ITEM_ID>" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"done":true}'

# 5) acompanhar os atrasados de um cliente
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/v1/cards?clientId=<CLIENT_ID>&overdue=true"

# 6) medir
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/v1/metrics?boardId=<BOARD_ID>"
```

## Observações
- A API é somente token (sem sessão/login). Para revogar, troque `TRACKER_API_TOKEN` no Railway e redeploy.
- Cards criados/alterados pela API disparam notificação ao responsável e entram na timeline (ator = `actorName` ou "API").
- Precisa do app no ar e da variável configurada para funcionar.
