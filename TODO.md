# ToDo — versão Turso/Render

- [x] **Persistência SQLite remota.** Produção usa Turso/libSQL com `@libsql/client`, lendo `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`; SQLite local fica para desenvolvimento. O boot de produção exige as duas credenciais.
- [x] **Painel na rota /admin.** Login e painel acessíveis em `/admin`; lista, geração `DKZYT-XXXX-XXXX`, durações de 1/7/30 dias ou vitalícia, desativação e exclusão implementadas.
- [x] **Senha administrativa sem exposição.** A senha é obtida exclusivamente de `ADMIN_PASSWORD`; documentação orienta configurar no Render o valor exato informado pelo usuário, sem gravá-lo em arquivos versionados.
- [x] **API POST /api/verify.** Recebe `{key, hwid}`, valida registro, atividade, expiração e HWID; formato de sucesso HTTP 200 e de erro HTTP 401 preservados.
- [x] **Deploy pelo celular.** `render.yaml` declara serviço Free, healthcheck, comandos e variáveis privadas; README contém passos de Turso, GitHub via navegador móvel, botão Blueprint e URL `/admin`.
- [x] **Validação automatizada.** Sete testes passaram, incluindo auth/CSRF, CRUD de Keys, regras de licença, persistência SQL.js local e adaptador `@libsql/client` em arquivo SQLite local. Não foi feita conexão a uma conta Turso real por falta das credenciais do usuário.
