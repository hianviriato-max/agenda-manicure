# Agenda da Manicure

Plataforma para manicures com duas partes ligadas ao mesmo banco de dados:

| Parte | Arquivo | Quem usa |
|---|---|---|
| **App da manicure** (instala no celular como aplicativo) | `app.html` | A manicure: agenda, atendimentos do dia, fichas das clientes, avisos |
| **Site de agendamento** | `agendar.html?p=seu-link` | As clientes: cadastro único com ficha de anamnese e escolha do horário |
| Página inicial | `index.html` | Em modo demonstração mostra os dois lados juntos; no ar, vira a porta de entrada |

---

## 1. Testar agora (modo demonstração)

Enquanto o `config.js` estiver sem os dados do Supabase, tudo funciona com **dados de exemplo** guardados só no navegador. Nada é enviado para a internet.

Para abrir no computador:

```bash
cd agenda-manicure
python3 -m http.server 8000
# abra http://localhost:8000 no navegador
```

> Precisa ser por um endereço `http://` (servidor). Abrir o arquivo com dois cliques não funciona, porque o navegador bloqueia os módulos JavaScript.

Dicas para a demonstração:
- No site da cliente, faça um cadastro de teste e agende: o aviso chega na hora no app da manicure (com som e contador no sino).
- Cliente de exemplo que já tem cadastro: telefone **(11) 95555-0101**, nascimento **12/03/1988**.
- Em **Ajustes → Restaurar dados de exemplo**, tudo volta ao começo.

---

## 2. O que já faz

**App da manicure**
- **Hoje**: atendimentos do dia em linha do tempo, horários livres, pedidos aguardando confirmação e os próximos atendimentos.
- **Agenda**: calendário do mês com horários livres e ocupados. Em **Montar agenda**, você escolhe **semana, quinzena ou mês**, os dias de atendimento, a duração (padrão de **3 horas**) e os horários de início. O app cria todos os horários de uma vez e pula os que já existem. Também dá para adicionar um horário avulso, remover um horário ou fechar um dia inteiro (feriado, folga).
- **Atendimento**: dados da cliente, **alertas de saúde da ficha** (diabetes, alergias, anticoagulante, gestação, micose…), recado da cliente e se ela avisou alguma mudança na saúde. Botões para confirmar, concluir, marcar falta, cancelar e mensagens prontas no WhatsApp (confirmação, lembrete, cancelamento).
- **Clientes**: busca por nome ou telefone, ficha completa de anamnese, suas anotações particulares, histórico de atendimentos, agendamento manual (para quem marca pelo WhatsApp) e exclusão total dos dados.
- **Avisos**: cada reserva ou cancelamento feito pelo site gera um aviso com **nome da cliente, dia e hora**. Com o app aberto, aparece na hora. Com as notificações ativadas, chega no celular mesmo com o app fechado.
- **Ajustes**: seu link para enviar às clientes (copiar ou mandar no WhatsApp), perfil, endereço, serviços oferecidos, duração padrão, antecedência mínima, prazo de cancelamento, confirmação automática ou manual e fuso horário.

**Site da cliente**
- Primeira vez: **cadastro + ficha de anamnese** em 4 passos curtos (dados, saúde, unhas e pés, preferências) com autorização de uso dos dados (LGPD). É feito **uma única vez**.
- Depois: a cliente entra com **telefone + data de nascimento** (o celular dela já fica lembrado) e só escolhe o horário.
- Calendário mostra **apenas os horários que a manicure liberou** e que estão livres. Dois clientes nunca conseguem pegar o mesmo horário.
- Confirmação com botão para salvar na agenda do celular e falar com a manicure no WhatsApp.
- A cliente vê seus próximos horários e pode cancelar até o prazo definido pela manicure.

---

## 3. Colocar no ar

Você vai precisar de duas contas gratuitas: **Supabase** (banco de dados e login) e um lugar para publicar o site, como **Netlify** (o mais simples).

### Passo 1: banco de dados (Supabase)
Siga o guia detalhado em **[`supabase/COMO-CONFIGURAR.md`](supabase/COMO-CONFIGURAR.md)**. Em resumo:
1. Crie um projeto grátis em supabase.com.
2. Em **SQL Editor**, cole todo o arquivo `supabase/schema.sql` e clique em **Run**.
3. Em **Project Settings → API**, copie a **Project URL** e a chave pública (**publishable** ou **anon**).

### Passo 2: preencher o `config.js`
```js
SUPABASE_URL: 'https://SEU-PROJETO.supabase.co',
SUPABASE_KEY: 'sua-chave-publica',
```
A chave pública pode ficar no site: quem protege os dados são as regras de segurança do banco (cada manicure só enxerga os próprios dados; as clientes só usam as funções de agendamento).

### Passo 3: publicar o site
Pelo **Netlify Drop** (sem programar):
1. Entre em app.netlify.com/drop.
2. Arraste a pasta `agenda-manicure` inteira para a página.
3. Pronto: você recebe um endereço `https://algum-nome.netlify.app` (dá para trocar o nome em *Site settings*).

Também funciona em Vercel, Cloudflare Pages ou GitHub Pages: é um site estático, sem etapa de build. O endereço precisa ser **https**, senão o celular não instala o app nem recebe notificações.

### Passo 4: avisar o Supabase do endereço
No Supabase, em **Authentication → URL Configuration**:
- **Site URL**: o endereço do app, por exemplo `https://algum-nome.netlify.app/app.html`.
- **Redirect URLs**: o endereço do site com `/**` no final, por exemplo `https://algum-nome.netlify.app/**`.

Isso faz os links de confirmação de e-mail e de "esqueci a senha" voltarem para o app.

### Passo 5: criar a sua conta
Abra `https://seu-endereco/app.html`, toque em **Criar conta grátis**, depois preencha o nome do studio, o seu link (ex.: `ana-unhas`) e o WhatsApp. Em seguida, vá em **Agenda → Montar agenda**.

> **Use o mesmo e-mail da conta do Supabase.** O envio de e-mails grátis do Supabase só manda mensagens para quem faz parte da equipe do projeto. Com outro e-mail, a confirmação e o "esqueci a senha" não chegam. Outras saídas estão no `supabase/COMO-CONFIGURAR.md` (passo 3).

### Passo 6: instalar no celular
- **Android (Chrome)**: abra o app, toque no menu ⋮ e em **Instalar app** (ou use o botão em Ajustes).
- **iPhone (Safari)**: toque em **Compartilhar** e em **Adicionar à Tela de Início**. Abra sempre pelo ícone.

### Passo 7: notificações no celular (recomendado)
1. Abra `https://seu-endereco/ferramentas/gerar-chaves.html` e gere as chaves.
2. Siga a parte de notificações do `supabase/COMO-CONFIGURAR.md` (criar a função `enviar-push` e cadastrar as chaves).
3. Coloque a chave **pública** em `VAPID_PUBLIC_KEY` no `config.js` e publique de novo.
4. No celular, abra o app instalado e toque em **Ajustes → Ativar notificações**.

> No iPhone, as notificações só funcionam com o app instalado na Tela de Início (iOS 16.4 ou mais novo).

### Passo 8: mandar o link para as clientes
Em **Ajustes → Seu link de agendamento**, toque em **Copiar link** ou **Enviar no WhatsApp**. Vale colocar o link na bio do Instagram.

---

## 4. Personalizar

| O quê | Onde |
|---|---|
| Nome do app | `config.js` → `NOME_APP` |
| Perguntas da ficha de anamnese | `js/anamnese.js` → `SECOES` (cada pergunta pode gerar um alerta para a manicure) |
| Cores e fontes | `css/estilo.css` → variáveis no topo do arquivo |
| Sistema para uma manicure só | `config.js` → `SLUG_PADRAO: 'seu-link'` (o site abre sem precisar de `?p=`) |
| Serviços, duração, prazos | No próprio app, em **Ajustes** |

---

## 5. Segurança e LGPD

Dados de saúde são **dados pessoais sensíveis** pela LGPD. O sistema já foi pensado para isso:
- A cliente só envia a ficha depois de **autorizar** o uso dos dados para o atendimento (data da autorização fica registrada).
- Somente a manicure dona da conta acessa as fichas (regras de segurança do próprio banco, não só da tela).
- O site público **nunca mostra** dados de saúde: nem para a própria cliente.
- A entrada da cliente é por telefone + data de nascimento, com **bloqueio de 1 hora após 5 tentativas erradas**.
- **Excluir cliente** apaga cadastro, ficha e histórico de uma vez (direito de exclusão).

Boas práticas: use uma senha forte na conta, não empreste o celular desbloqueado e, se quiser, publique uma página curta de política de privacidade com o seu contato.

---

## 6. Arquivos

```
agenda-manicure/
├── index.html            Página inicial (demonstração ou porta de entrada)
├── app.html              App da manicure
├── agendar.html          Site de agendamento das clientes
├── config.js             Configuração (Supabase, nome, chave de notificação)
├── manifest.webmanifest  Dados para instalar como aplicativo
├── sw.js                 Funciona com internet fraca + recebe notificações
├── css/estilo.css        Visual do app e do site
├── css/demo.css          Visual da página de demonstração
├── js/app.js             Telas do app da manicure
├── js/agendar.js         Telas do site da cliente
├── js/anamnese.js        Perguntas da ficha e alertas de saúde
├── js/api.js             Escolhe entre demonstração e Supabase
├── js/api-demo.js        "Servidor" de demonstração (dados de exemplo)
├── js/api-supabase.js    Conexão com o Supabase
├── js/ui.js · js/util.js Peças de tela, datas, fuso horário, telefone
├── icons/                Ícones do aplicativo
├── ferramentas/          Gerador de chaves para as notificações
└── supabase/             Banco de dados (schema.sql), função de notificação e guia
```

---

## 7. Próximos passos possíveis

- Publicar nas lojas (Google Play e App Store) empacotando o mesmo app com Capacitor.
- Lembrete automático para a cliente na véspera (WhatsApp Business API ou e-mail).
- Sinal via Pix para garantir a reserva.
- Serviços com durações e preços diferentes.
- Relatórios: atendimentos por mês, faturamento, clientes que sumiram.
