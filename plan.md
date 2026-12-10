# Plano — DKZYT Keys (Turso)

## Implementação

Servidor Node.js/Express com UI estática responsiva protegida por senha na rota `/admin`, API pública `POST /api/verify` e rotas autenticadas de administração. A persistência em produção usa Turso Cloud, banco remoto compatível com SQLite/libSQL, através do cliente oficial `@libsql/client` e das variáveis `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`. O SQLite local serve apenas para desenvolvimento; produção falha cedo se Turso não estiver configurado, evitando perda silenciosa de dados no filesystem efêmero do Render Free.

A senha administrativa será carregada exclusivamente de `ADMIN_PASSWORD` (o valor exato pedido pelo usuário será digitado diretamente como variável secreta no Render, nunca commitado). Sessões usam assinatura HMAC, cookie HttpOnly/Secure no Render e token CSRF para mutações. `render.yaml` define serviço Node gratuito, build/start, healthcheck e prompts para segredos.

A API valida formato e existência, status ativo, expiração e vínculo HWID; grava HWID no primeiro uso válido e rejeita identificador diferente. Painel permite listar, gerar com duração 1/7/30 dias ou vitalícia, desativar e excluir Keys.

## Estrutura

`server.js` inicia Express e monta `/admin`, `/api/verify` e `/api/admin/*`. `src/db.js` abstrai Turso/libSQL e fallback SQLite local. `src/license-service.js` gera Keys e aplica regras; `src/auth.js` assina sessão e verifica CSRF; `src/routes/` contém endpoints. `public/` contém o painel mobile-first. `test/` valida HTTP e regras. `render.yaml` declara o Web Service; `.env.example` é um modelo sem credenciais; `README.md` explica Turso, GitHub pelo navegador e deploy Blueprint Render.

## Direção visual

Console operacional escuro: grafite reduz distração, verde-lima marca licença ativa, âmbar sinaliza atenção, vermelho indica bloqueio. A interface é mobile-first, usa cartões de Key para telas estreitas, chips de estado, identificadores monoespaçados, tipografia de sistema, mensagens de retorno próximas às ações e confirmações em operações destrutivas.
