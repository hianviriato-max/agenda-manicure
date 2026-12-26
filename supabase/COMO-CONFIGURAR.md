# Como configurar o banco de dados (Supabase)

O Supabase é o "cofre" online onde ficam a agenda, as clientes e as fichas. Ele tem plano grátis, que é suficiente para começar.

Você vai precisar de uns 20 minutos. Não precisa saber programar: é copiar e colar.

> Os nomes dos botões abaixo são os do painel do Supabase no fim de 2026. O Supabase muda o painel de vez em quando: se um botão estiver com um nome um pouco diferente, procure algo parecido no mesmo lugar.

---

## 1. Criar a conta e o projeto

1. Entre em **supabase.com** e clique em **Start your project** (Começar). Crie a conta com seu e-mail ou com o GitHub.
2. Clique em **New project** (Novo projeto).
3. Preencha:
   - **Name** (nome): por exemplo `agenda-manicure`.
   - **Database password** (senha do banco): clique em **Generate a password** e guarde essa senha num lugar seguro. Você quase nunca vai usá-la, mas não perca.
   - **Region** (região): escolha **South America (São Paulo)**, que deixa tudo mais rápido no Brasil.
   - Se aparecerem opções avançadas de segurança ou de **Data API**, deixe como vieram (a Data API precisa ficar ligada, usando o esquema **public**).
4. Clique em **Create new project** e espere uns 2 minutos até o projeto ficar pronto.

## 2. Criar as tabelas (rodar o arquivo schema.sql)

1. No menu da esquerda, clique em **SQL Editor**.
2. Clique em **New query** (ou no botão **+**).
3. Abra o arquivo `supabase/schema.sql` deste projeto num editor de texto (Bloco de Notas serve), selecione tudo (Ctrl+A), copie (Ctrl+C) e cole na caixa do Supabase (Ctrl+V).
4. Clique em **Run** (ou aperte Ctrl+Enter).
5. Se aparecer um aviso dizendo que a consulta tem "operações destrutivas", pode confirmar (**Run this query**): o arquivo só apaga e recria as regras dele mesmo, nunca os seus dados.
6. No fim deve aparecer **Success. No rows returned**. Pronto.

Quando sair uma versão nova do `schema.sql`, é só repetir este passo: os dados que já existem ficam guardados.

**Para atualizar um banco que já estava funcionando** (tela Aparência e ficha do atendimento), basta colar o arquivo `supabase/atualizacao.sql` (bem mais curto) e clicar em **Run**. O resultado esperado é **Success. No rows returned**.

## 3. Configurar o login da manicure

No menu da esquerda, clique em **Authentication**.

**Endereço do app** (para os links de confirmação e de "esqueci a senha" voltarem para o lugar certo):

1. Abra **URL Configuration**.
2. Em **Site URL**, coloque o endereço do app depois de publicado, terminando em `app.html`. Exemplo: `https://minha-agenda.netlify.app/app.html`
3. Em **Redirect URLs**, clique em **Add URL** e coloque o endereço do site com `/**` no final. Exemplo: `https://minha-agenda.netlify.app/**`
4. Salve.

Se o site ainda não foi publicado, volte aqui depois de publicar.

**Atenção com os e-mails:** o envio de e-mails grátis do Supabase só manda mensagens para o e-mail de quem faz parte da equipe do projeto (o e-mail com que a conta do Supabase foi criada) e só alguns por hora. Por isso:

- O mais simples é a manicure criar a conta no app **com o mesmo e-mail da conta do Supabase**. Assim chegam o link de confirmação e o de "esqueci a senha".
- Se outra pessoa criou o projeto no Supabase, convide o e-mail da manicure para a equipe (**Organization settings → Team → Invite**), ou desligue a confirmação de e-mail (logo abaixo).
- Para mandar e-mails para qualquer endereço, é preciso ligar um serviço de e-mail próprio em **Authentication → Emails → SMTP Settings**. Para uma manicure sozinha, isso não é necessário.

**Confirmação de e-mail (opcional):** por padrão, quem cria uma conta precisa clicar num link enviado por e-mail antes de entrar. Se só você vai usar o app e quer pular essa etapa:

1. Abra **Sign In / Providers** (em alguns painéis: **Providers → Email**).
2. Desligue **Confirm email** e salve.

Sem a confirmação, qualquer pessoa com o endereço do app consegue criar uma conta própria. Ela não vê nada seu (cada conta só enxerga a própria agenda), mas, se preferir, depois de criar a sua conta você pode desligar **Allow new users to sign up** na mesma página.

## 4. Copiar o endereço e a chave pública para o config.js

1. Clique em **Project Settings** (a engrenagem no menu da esquerda) e depois em **API Keys**. Em alguns painéis o botão **Connect** (Conectar), no topo da página inicial do projeto, mostra as mesmas informações.
2. Copie a chave **Publishable key** (começa com `sb_publishable_`). Se o seu projeto só mostrar as chaves antigas, use a **anon public** (na aba **Legacy API Keys**).
3. Copie também o **Project URL** (algo como `https://abcdefghijk.supabase.co`). Ele aparece em **Project Settings → Data API** (ou **API**) e no botão **Connect**.
4. Abra o arquivo `config.js` do projeto e preencha:

```js
SUPABASE_URL: 'https://abcdefghijk.supabase.co',
SUPABASE_KEY: 'sb_publishable_xxxxxxxxxxxxxxxx',
```

**Nunca** coloque no `config.js` a chave **secret** (`sb_secret_...`) nem a **service_role**: elas dão acesso total ao banco. A chave pública pode ficar no site sem problema, porque as regras de segurança do `schema.sql` protegem os dados.

Com isso o app e o site já funcionam de verdade. Os próximos passos são só para as notificações no celular.

---

## 5. Notificações no celular (push)

Sem este passo tudo funciona, mas a manicure só vê as novas reservas quando abre o app. Com ele, o celular apita na hora, como uma mensagem.

### 5.1 Gerar as chaves

1. Abra o arquivo `ferramentas/gerar-chaves.html` no navegador (dê dois cliques nele, ou abra pelo endereço do site publicado: `https://seu-site/ferramentas/gerar-chaves.html`).
2. Clique em **Gerar chaves**.
3. Copie a **chave pública** para o `config.js`, no campo `VAPID_PUBLIC_KEY`, e publique o site de novo.
4. Deixe a página aberta: você vai colar as duas chaves no Supabase no passo 5.3.

### 5.2 Criar a função que envia as notificações

1. No Supabase, clique em **Edge Functions** no menu da esquerda.
2. Clique em **Deploy a new function** e escolha **Via Editor** (editor no navegador).
3. Dê o nome **`enviar-push`** (exatamente assim, com hífen).
4. Apague o código de exemplo que aparece, abra o arquivo `supabase/functions/enviar-push/index.ts` deste projeto, copie tudo e cole no editor.
5. Clique em **Deploy function** e espere terminar.
6. Ainda na função, procure a opção de verificação de JWT. Ela costuma estar em **Details** (Detalhes) ou **Settings** e se chama **Enforce JWT Verification** ou **Verify JWT**. **Desligue** e salve.
   - Por quê: quem chama a função é o site das clientes, que não tem login. Isso não deixa a função aberta a abusos: ela só envia avisos de reservas que existem de verdade no banco, e cada aviso só uma vez.

### 5.3 Cadastrar os segredos da função

1. Em **Edge Functions**, abra **Secrets** (em alguns painéis fica em **Project Settings → Edge Functions**).
2. Adicione estes três, um por vez (**Add new secret**):

| Nome | Valor |
|---|---|
| `VAPID_PUBLIC_KEY` | a chave pública gerada no passo 5.1 |
| `VAPID_PRIVATE_KEY` | a chave privada gerada no passo 5.1 |
| `VAPID_SUBJECT` | `mailto:` seguido do seu e-mail, ex.: `mailto:ana@exemplo.com` |

3. Salve. Não precisa cadastrar o endereço do projeto nem a chave de serviço: o Supabase já entrega isso para a função sozinho.
   - Só se os registros (**Logs**) da função mostrarem erro **401** ou **"Invalid API key"**: crie também um secret `SERVICE_KEY` com a chave **secret** do projeto (`sb_secret_...`, em **Project Settings → API Keys**). Essa chave fica só aqui, nunca no site.

### 5.4 Ativar no celular da manicure

1. Abra o app no celular e instale na tela inicial:
   - **Android (Chrome):** menu ⋮ → **Instalar app** ou **Adicionar à tela inicial**.
   - **iPhone (Safari):** botão Compartilhar → **Adicionar à Tela de Início**. No iPhone, as notificações só funcionam com o app instalado assim e com iOS 16.4 ou mais novo.
2. Abra o app pelo ícone, entre em **Ajustes** e ative as notificações. Quando o celular perguntar, toque em **Permitir**.
3. Para testar: abra o link de agendamento em outro aparelho e faça uma reserva. A notificação deve chegar em alguns segundos.

### 5.5 (Opcional) Garantia extra de entrega

Normalmente quem chama a função é o próprio site, logo depois da reserva. Se a cliente fechar o navegador no mesmo segundo, o aviso pode não sair (ele continua aparecendo dentro do app). Para garantir:

1. Vá em **Database → Webhooks** (em alguns painéis: **Integrations → Database Webhooks**). Se pedir, clique em **Enable webhooks**.
2. **Create a new hook**:
   - **Name:** `avisar-manicure`
   - **Table:** `notificacoes`
   - **Events:** marque só **Insert**
   - **Type:** **Supabase Edge Functions**, escolha **enviar-push**, método **POST**
3. Clique em **Create webhook**.

Não tem problema a função ser chamada duas vezes (pelo site e pelo webhook): cada aviso é enviado uma vez só.

---

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| A cliente vê "Não encontramos esta agenda" | Confira o link (a parte depois de `?p=`). A manicure precisa ter terminado a tela "Vamos montar sua agenda" no app. |
| Criei a conta mas não consigo entrar | Clique no link de confirmação que chegou por e-mail (veja o spam). Se o e-mail não chegou, leia "Atenção com os e-mails" no passo 3, ou desligue **Confirm email**. |
| O e-mail de "esqueci a senha" não chega | Mesmo motivo: veja "Atenção com os e-mails" no passo 3. |
| O link do e-mail abre um endereço errado | Ajuste **Site URL** e **Redirect URLs** (passo 3). |
| Erro de "permissão" ou "function not found" | Rode o `schema.sql` de novo, inteiro (passo 2). |
| As notificações não chegam | Confira se: o app foi instalado na tela inicial (obrigatório no iPhone); as notificações foram permitidas; a chave pública do `config.js` é a mesma do secret `VAPID_PUBLIC_KEY`; a verificação de JWT da função está desligada. Os **Logs** da função **enviar-push** mostram o motivo dos erros. |
| O projeto aparece como "Paused" (pausado) | No plano grátis, projetos sem nenhum uso por 7 dias são pausados. Clique em **Restore project**. Com uso diário isso não acontece. |

## Cuidados com os dados (LGPD)

A ficha de anamnese tem dados de saúde, que a lei trata como dados sensíveis.

- Use uma senha forte na conta do Supabase e ligue a verificação em duas etapas (nas preferências da sua conta, parte de segurança).
- Não compartilhe a chave **secret**/**service_role** com ninguém.
- Se uma cliente pedir para apagar os dados dela, use o botão **Excluir cliente** no app: isso apaga a ficha, os atendimentos, os avisos com o nome dela e o acesso dela ao site.
