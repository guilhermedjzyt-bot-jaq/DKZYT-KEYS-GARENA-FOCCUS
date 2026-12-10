# DKZYT Keys — painel admin e verificação Android

Projeto completo em Node.js + Express, painel responsivo HTML/CSS/JS na rota **`/admin`**, API **`POST /api/verify`** e SQLite compatível remoto via Turso/libSQL. O serviço lê `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`; em produção recusa iniciar se Turso ou as credenciais administrativas estiverem ausentes. Para testes locais, há fallback SQLite em `data/keys.sqlite`.

## Deploy mais rápido pelo celular: GitHub + Render + Turso

Não é possível um deploy seguro literalmente sem etapas: primeiro é preciso criar o banco e informar quatro segredos ao Render. Depois disso, o `render.yaml` deste projeto permite lançar o serviço pelo botão de deploy Blueprint. As credenciais não são gravadas no GitHub.

### 1. Criar o SQLite na nuvem Turso

1. No navegador do celular, abra [Turso Cloud](https://app.turso.tech/) e entre/crie uma conta.
2. No painel, crie um database, por exemplo `dkyzt-keys`, e selecione a região mais próxima dos seus usuários.
3. Na tela de conexão/detalhes do database, copie o endereço libSQL (`libsql://...`) e gere um **Database Auth Token** com acesso de leitura e escrita. Guarde os dois temporariamente em um local privado. Não os publique em issue, comentário ou arquivo no GitHub.
4. O plano gratuito do Turso lista atualmente (consulte a [página de preços](https://turso.tech/pricing)) até 100 databases, 5 GB de armazenamento, 500 milhões de linhas lidas e 10 milhões escritas por mês. Os limites e a política de excedentes podem mudar; confira-os ao criar a conta.

### 2. Criar o repositório usando o GitHub no celular

1. Baixe e extraia o ZIP desta entrega pelo app Arquivos/Files.
2. No Chrome, abra [GitHub](https://github.com), faça login, toque **+ → New repository** e crie `dkyzt-keys` na branch `main`.
3. Dentro do repositório, toque **Add file → Upload files**. Se os controles não aparecerem, no menu ⋮ do Chrome selecione **Versão para computador**.
4. Envie os arquivos e pastas extraídos: `server.js`, `package.json`, `package-lock.json`, `render.yaml`, `src/`, `public/`, `test/`, além de `.gitignore`, `.env.example`, `README.md` e `REFERENCES.md`. O arquivo `.env.example` é apenas um modelo vazio.
5. Não envie `.env`, valores de senha/token, `node_modules` nem `data/keys.sqlite`. Faça commit na branch `main`.

### 3. Um clique de deploy no Render

Após o repositório estar no GitHub, abra o botão abaixo. Troque `SEU_USUARIO` se seu usuário ou nome do repositório for diferente:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/SEU_USUARIO/dkyzt-keys)

Ou entre no [Render Dashboard](https://dashboard.render.com/), escolha **New → Blueprint**, conecte o repositório e confirme o serviço definido por `render.yaml`. O plano configurado é **Free**; Render cria um Web Service Node, usa `npm install`/`npm start`, habilita health check `/health` e TLS/HTTPS para a URL pública.

O Blueprint solicitará os valores das variáveis marcadas privadas. Preencha:

| Variável | Valor |
|---|---|
| `ADMIN_PASSWORD` | Digite exatamente a senha administrativa definida por você na solicitação. Ela não está embutida no código nem no repositório. |
| `ADMIN_SESSION_SECRET` | Um segredo aleatório longo, exclusivo e diferente da senha do painel. |
| `TURSO_DATABASE_URL` | URL `libsql://...` copiada dos detalhes do database Turso. |
| `TURSO_AUTH_TOKEN` | Token de database Turso com permissões de leitura e escrita. |

O arquivo `render.yaml` já define `NODE_ENV=production` e `COOKIE_SECURE=true`. Termine o formulário e toque **Apply/Deploy**. Quando o Render indicar **Live**, abra `https://NOME-DO-SERVICO.onrender.com/admin` no celular. Faça login com a senha configurada. A raiz `/` redireciona para `/admin`.

### API no aplicativo Android

URL: `POST https://NOME-DO-SERVICO.onrender.com/api/verify`

Cabeçalho: `Content-Type: application/json`

```json
{"key":"DKZYT-AB12-CD34","hwid":"ID_DO_CELULAR"}
```

Sucesso (HTTP 200): `{"status":"success","message":"Key válida","expires_at":"YYYY-MM-DD"}`. Para uma licença vitalícia, `expires_at` é `null`. Para Key inexistente, desativada, expirada ou usada em outro HWID, responde HTTP 401: `{"status":"error","message":"Key inválida ou expirada"}`. O primeiro uso válido vincula o HWID; o mesmo código só continuará funcionando no dispositivo original.

## Funções do painel

O administrador pode listar Keys e conferir criação/expiração, gerar formato `DKZYT-XXXX-XXXX` com validade de 1 dia, 7 dias, 30 dias ou vitalícia, desativar imediatamente uma licença e excluí-la. A interface é responsiva e adequada ao navegador do celular.

## Uso local (opcional)

Requer Node.js 20+. Copie `.env.example` para `.env` e preencha `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `COOKIE_SECURE=false`, `NODE_ENV=development`. Sem as variáveis Turso, o projeto usa um arquivo SQLite local em `data/keys.sqlite`. Em seguida, execute `npm install`, `npm test` e `npm start`; abra `http://localhost:3000/admin`. O SQLite local é apenas para desenvolvimento; em produção, o código exige Turso para impedir que um deploy Render Free pareça persistente enquanto usa disco efêmero.

## Segurança

- Nunca envie `.env`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` ou `TURSO_AUTH_TOKEN` ao GitHub.
- O painel usa cookie assinado, comparação de senha em tempo constante, proteção CSRF e limitação de tentativas de login.
- Guarde o auth token Turso como segredo. Se ele for exposto, revogue-o e gere outro pelo painel de Turso.
- O Render Free pode hibernar após inatividade, mas o estado das Keys fica no Turso, não no filesystem do serviço. A primeira requisição após hibernação pode demorar.
- A conta do Turso tem cota gratuita publicada; acompanhe uso e configuração de excedentes na conta.

## Referências oficiais

- [Turso JavaScript SDK — referência](https://docs.turso.tech/sdk/ts/reference)
- [Turso JavaScript SDK — quickstart](https://docs.turso.tech/sdk/ts/quickstart)
- [Turso + Render](https://docs.turso.tech/features/embedded-replicas/with-render)
- [Planos e cotas Turso](https://turso.tech/pricing)
- [Deploy Node + Express no Render](https://render.com/docs/deploy-node-express-app)
- [Render Blueprint YAML](https://render.com/docs/blueprint-spec)
- [GitHub Docs: envio de arquivos ao repositório](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)
