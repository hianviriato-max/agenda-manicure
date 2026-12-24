# Testes do back-end

Nada aqui é usado pelo app: são só os testes do banco (`supabase/schema.sql`), da camada `js/api-supabase.js`, da função `enviar-push` e da página `ferramentas/gerar-chaves.html`.

| Arquivo | O que testa | Precisa de |
|---|---|---|
| `schema.test.cjs` | tabelas, regras de segurança (RLS), funções `pub_*`, gatilhos de aviso, reserva simultânea | Postgres 16 + `pg` |
| `api-supabase.test.mjs` | `js/api-supabase.js` inteiro, contra o banco real (via `fake-supabase.mjs`, que traduz as chamadas do supabase-js em SQL com o papel e o usuário certos) | Postgres 16 + `pg` |
| `api-navegador.test.cjs` | o mesmo arquivo no Chromium, com o supabase-js de verdade e respostas HTTP simuladas (confere o formato das requisições) | Playwright |
| `push.test.cjs` | a função `enviar-push` rodando no Deno, com Supabase e serviço de push simulados (descriptografa a mensagem e confere a assinatura VAPID) | Deno, `web-push`, `http_ece` |
| `gerar-chaves.test.cjs` | as chaves geradas pela página são válidas para o `web-push` | Playwright, `web-push` |

## Preparar o Postgres (uma vez)

Um Postgres 16 local que imita o Supabase (usuários `anon`, `authenticated`, `service_role`, esquema `auth`, publicação do Realtime):

```bash
D=/var/lib/postgresql/agenda-test
su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D -U supabase_admin --auth=trust"
su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $D -l $D/log.txt -o '-p 54329 -k /tmp -c listen_addresses=127.0.0.1 -c timezone=UTC -c wal_level=logical' start"
psql -h 127.0.0.1 -p 54329 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -f testes/backend/emular-supabase.sql
psql -h 127.0.0.1 -p 54329 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/schema.sql
```

O `schema.sql` pode ser aplicado quantas vezes quiser (os testes também foram feitos aplicando duas vezes seguidas).

## Rodar

Dependências npm numa pasta qualquer fora do projeto (`npm i pg@8 web-push@3.6.7 http_ece@1.2.0`), apontada por `NODE_PATH`:

```bash
export PGPORT=54329 NODE_PATH=/caminho/node_modules   # PGDATABASE=outro_banco é opcional
node testes/backend/schema.test.cjs
node testes/backend/api-supabase.test.mjs
NODE_PATH=$NODE_PATH:/opt/node22/lib/node_modules node testes/backend/api-navegador.test.cjs
NODE_PATH=$NODE_PATH:/opt/node22/lib/node_modules node testes/backend/gerar-chaves.test.cjs
DENO=/caminho/deno node testes/backend/push.test.cjs
```

O Deno pode vir do npm (`npm i deno`); use `DENO_NO_UPDATE_CHECK=1` se a rede bloquear a verificação de versão.

## O que estes testes não cobrem

O PostgREST, o login (GoTrue), o Realtime e o ambiente de Edge Functions de verdade do Supabase, e os serviços de push reais (Google, Apple, Mozilla). Antes de usar com clientes, faça o teste completo descrito no fim de `supabase/COMO-CONFIGURAR.md` (passo 5.4) num projeto Supabase real.
