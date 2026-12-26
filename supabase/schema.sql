-- =====================================================================
--  Agenda da Manicure — banco de dados (Supabase / PostgreSQL)
--
--  Como usar: no painel do Supabase abra "SQL Editor" → "New query",
--  cole ESTE ARQUIVO INTEIRO e clique em "Run".
--  Pode rodar de novo depois (para atualizar) sem perder dados.
-- =====================================================================

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

-- ---------------------------------------------------------------------
--  TABELAS
-- ---------------------------------------------------------------------

-- A manicure (uma linha por conta)
create table if not exists public.profissionais (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  whatsapp text not null default '',
  endereco text not null default '',
  bio text not null default '',
  duracao_padrao int not null default 180 check (duracao_padrao between 15 and 720),
  servicos text[] not null default array['Pé e mão','Manicure','Pedicure','Alongamento em gel','Manutenção do alongamento','Esmaltação em gel'],
  confirmacao_automatica boolean not null default true,
  antecedencia_min_horas int not null default 2 check (antecedencia_min_horas between 0 and 720),
  cancelamento_min_horas int not null default 24 check (cancelamento_min_horas between 0 and 720),
  fuso text not null default 'America/Sao_Paulo',
  criado_em timestamptz not null default now()
);
-- nome da manicure (saudação do app) e aparência escolhida (layout, cores e letras)
alter table public.profissionais add column if not exists apelido text not null default '' check (char_length(apelido) <= 40);
alter table public.profissionais add column if not exists aparencia jsonb not null default '{}'::jsonb
  check (jsonb_typeof(aparencia) = 'object' and char_length(aparencia::text) <= 500);

-- Clientes + ficha de anamnese (respostas em JSON)
create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null default auth.uid() references public.profissionais(id) on delete cascade,
  nome text not null check (char_length(nome) between 3 and 120),
  telefone text not null check (telefone ~ '^[0-9]{10,11}$'),
  nascimento date,
  email text not null default '',
  instagram text not null default '',
  como_conheceu text not null default '',
  anamnese jsonb not null default '{}'::jsonb,
  observacoes text not null default '',
  origem text not null default 'app' check (origem in ('site', 'app')),
  consentimento_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (profissional_id, telefone)
);

-- Acesso da cliente pelo site (fica separado: nem a manicure lê isto)
create table if not exists public.cliente_acessos (
  cliente_id uuid primary key references public.clientes(id) on delete cascade,
  token_hash text,
  falhas int not null default 0,
  bloqueada_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
create index if not exists cliente_acessos_token_idx on public.cliente_acessos (token_hash);

-- Horários que a manicure libera na agenda
create table if not exists public.horarios (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null default auth.uid() references public.profissionais(id) on delete cascade,
  inicio timestamptz not null,
  fim timestamptz not null,
  criado_em timestamptz not null default now(),
  check (fim > inicio and fim - inicio <= interval '12 hours'),
  unique (profissional_id, inicio)
);
create index if not exists horarios_prof_inicio_idx on public.horarios (profissional_id, inicio);

-- Atendimentos marcados
create table if not exists public.agendamentos (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null default auth.uid() references public.profissionais(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  horario_id uuid references public.horarios(id) on delete set null,
  inicio timestamptz not null,
  fim timestamptz not null,
  servico text not null default '',
  observacoes text not null default '',
  mudanca_saude text not null default '',
  status text not null default 'confirmado' check (status in ('pendente', 'confirmado', 'concluido', 'cancelado', 'faltou')),
  cancelado_por text check (cancelado_por in ('cliente', 'profissional')),
  origem text not null default 'app' check (origem in ('site', 'app')),
  criado_em timestamptz not null default now(),
  check (fim > inicio)
);
-- ficha por horário: modelo das unhas (a cliente escolhe ao agendar) e avaliação (a manicure anota ao atender)
alter table public.agendamentos add column if not exists preferencias jsonb not null default '{}'::jsonb
  check (jsonb_typeof(preferencias) = 'object' and char_length(preferencias::text) <= 1000);
alter table public.agendamentos add column if not exists avaliacao jsonb not null default '{}'::jsonb
  check (jsonb_typeof(avaliacao) = 'object' and char_length(avaliacao::text) <= 8000);
-- Um horário só pode ter UM atendimento ativo (impede reserva dupla)
create unique index if not exists agendamentos_horario_ativo_uidx
  on public.agendamentos (horario_id) where status <> 'cancelado' and horario_id is not null;
create index if not exists agendamentos_prof_inicio_idx on public.agendamentos (profissional_id, inicio);
create index if not exists agendamentos_cliente_idx on public.agendamentos (cliente_id);

-- Avisos para a manicure (nova reserva, cancelamento)
create table if not exists public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  tipo text not null,
  titulo text not null,
  mensagem text not null,
  agendamento_id uuid references public.agendamentos(id) on delete cascade,
  cliente_id uuid references public.clientes(id) on delete cascade,
  lida boolean not null default false,
  push_enviado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists notificacoes_prof_idx on public.notificacoes (profissional_id, criado_em desc);

-- Celulares da manicure que recebem notificação push
create table if not exists public.push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  dispositivo text not null default '',
  criado_em timestamptz not null default now()
);
create index if not exists push_inscricoes_prof_idx on public.push_inscricoes (profissional_id);

-- ---------------------------------------------------------------------
--  SEGURANÇA (Row Level Security): cada manicure só vê os próprios dados.
--  Clientes do site não acessam tabelas: usam só as funções pub_* abaixo.
-- ---------------------------------------------------------------------
alter table public.profissionais   enable row level security;
alter table public.clientes        enable row level security;
alter table public.cliente_acessos enable row level security;
alter table public.horarios        enable row level security;
alter table public.agendamentos    enable row level security;
alter table public.notificacoes    enable row level security;
alter table public.push_inscricoes enable row level security;

revoke all on public.profissionais, public.clientes, public.cliente_acessos, public.horarios,
  public.agendamentos, public.notificacoes, public.push_inscricoes from anon;
revoke all on public.cliente_acessos from authenticated;
-- permissões explícitas: funciona mesmo em projeto que não libera as tabelas novas automaticamente
-- (o que cada manicure enxerga continua limitado pelas políticas RLS abaixo)
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on public.profissionais, public.clientes, public.horarios,
  public.agendamentos, public.notificacoes, public.push_inscricoes to authenticated;
grant all on public.profissionais, public.clientes, public.cliente_acessos, public.horarios,
  public.agendamentos, public.notificacoes, public.push_inscricoes to service_role;

drop policy if exists prof_ler on public.profissionais;
drop policy if exists prof_criar on public.profissionais;
drop policy if exists prof_editar on public.profissionais;
create policy prof_ler on public.profissionais for select to authenticated using (id = (select auth.uid()));
create policy prof_criar on public.profissionais for insert to authenticated with check (id = (select auth.uid()));
create policy prof_editar on public.profissionais for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists clientes_dona on public.clientes;
create policy clientes_dona on public.clientes for all to authenticated
  using (profissional_id = (select auth.uid())) with check (profissional_id = (select auth.uid()));

drop policy if exists horarios_dona on public.horarios;
create policy horarios_dona on public.horarios for all to authenticated
  using (profissional_id = (select auth.uid())) with check (profissional_id = (select auth.uid()));

drop policy if exists agendamentos_dona on public.agendamentos;
create policy agendamentos_dona on public.agendamentos for all to authenticated
  using (profissional_id = (select auth.uid()))
  with check (
    profissional_id = (select auth.uid())
    and exists (select 1 from public.clientes c where c.id = cliente_id and c.profissional_id = (select auth.uid()))
    and (horario_id is null or exists (select 1 from public.horarios h where h.id = horario_id and h.profissional_id = (select auth.uid())))
  );

drop policy if exists notificacoes_ler on public.notificacoes;
drop policy if exists notificacoes_editar on public.notificacoes;
drop policy if exists notificacoes_apagar on public.notificacoes;
create policy notificacoes_ler on public.notificacoes for select to authenticated using (profissional_id = (select auth.uid()));
create policy notificacoes_editar on public.notificacoes for update to authenticated
  using (profissional_id = (select auth.uid())) with check (profissional_id = (select auth.uid()));
create policy notificacoes_apagar on public.notificacoes for delete to authenticated using (profissional_id = (select auth.uid()));

drop policy if exists push_ler on public.push_inscricoes;
drop policy if exists push_apagar on public.push_inscricoes;
create policy push_ler on public.push_inscricoes for select to authenticated using (profissional_id = (select auth.uid()));
create policy push_apagar on public.push_inscricoes for delete to authenticated using (profissional_id = (select auth.uid()));

-- ---------------------------------------------------------------------
--  FUNÇÕES INTERNAS
-- ---------------------------------------------------------------------
create or replace function privado.hash(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p, ''), 'UTF8')), 'hex');
$$;

create or replace function privado.novo_token() returns text
language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
$$;

create or replace function privado.normalizar_telefone(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if length(d) > 11 and left(d, 2) = '55' then d := substr(d, 3); end if;
  if length(d) > 11 and left(d, 1) = '0' then d := regexp_replace(d, '^0+', ''); end if;
  return d;
end $$;

create or replace function privado.quando_texto(p_inicio timestamptz, p_fuso text) returns text
language plpgsql stable set search_path = '' as $$
declare v timestamp := p_inicio at time zone coalesce(nullif(p_fuso, ''), 'America/Sao_Paulo');
begin
  return (array['dom','seg','ter','qua','qui','sex','sáb'])[extract(dow from v)::int + 1]
    || ', ' || to_char(v, 'DD/MM') || ' às ' || to_char(v, 'HH24:MI');
end $$;

-- Antes de gravar um atendimento: copia início/fim do horário escolhido
create or replace function privado.agendamento_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare h public.horarios;
begin
  if new.horario_id is not null and (tg_op = 'INSERT' or new.horario_id is distinct from old.horario_id) then
    select * into h from public.horarios where id = new.horario_id;
    if found then
      if h.profissional_id <> new.profissional_id then raise exception 'HORARIO_INDISPONIVEL'; end if;
      new.inicio := h.inicio;
      new.fim := h.fim;
    end if;
  end if;
  if new.status <> 'cancelado' then new.cancelado_por := null; end if;
  return new;
end $$;

-- Depois de gravar: cria o aviso para a manicure
create or replace function privado.agendamento_notificar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_fuso text; v_nome text; v_tipo text; v_titulo text;
begin
  if tg_op = 'INSERT' then
    if new.origem <> 'site' then return new; end if;
    v_tipo := 'novo_agendamento';
    v_titulo := case when new.status = 'pendente' then 'Novo pedido de horário' else 'Nova reserva' end;
  else
    -- só avisa quando a própria cliente cancelou pelo site (não quando a manicure registra o cancelamento)
    if not (new.status = 'cancelado' and old.status <> 'cancelado' and new.cancelado_por = 'cliente'
            and auth.uid() is distinct from new.profissional_id) then return new; end if;
    v_tipo := 'cancelamento';
    v_titulo := 'Reserva cancelada pela cliente';
  end if;
  select fuso into v_fuso from public.profissionais where id = new.profissional_id;
  select nome into v_nome from public.clientes where id = new.cliente_id;
  insert into public.notificacoes (profissional_id, tipo, titulo, mensagem, agendamento_id, cliente_id)
  values (new.profissional_id, v_tipo, v_titulo,
          coalesce(v_nome, 'Cliente') || ' · ' || privado.quando_texto(new.inicio, v_fuso)
            || case when coalesce(new.servico, '') <> '' then ' · ' || new.servico else '' end,
          new.id, new.cliente_id);
  return new;
end $$;

drop trigger if exists agendamentos_antes on public.agendamentos;
create trigger agendamentos_antes before insert or update on public.agendamentos
  for each row execute function privado.agendamento_antes();

drop trigger if exists agendamentos_notificar on public.agendamentos;
create trigger agendamentos_notificar after insert or update of status on public.agendamentos
  for each row execute function privado.agendamento_notificar();

-- ---------------------------------------------------------------------
--  FUNÇÕES PÚBLICAS (usadas pelo site de agendamento, sem login)
--  Nunca devolvem dados de saúde.
-- ---------------------------------------------------------------------

create or replace function public.pub_perfil(p_slug text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'nome', p.nome, 'slug', p.slug, 'whatsapp', p.whatsapp, 'endereco', p.endereco, 'bio', p.bio,
    'servicos', p.servicos, 'duracao_padrao', p.duracao_padrao, 'fuso', p.fuso,
    'confirmacao_automatica', p.confirmacao_automatica, 'cancelamento_min_horas', p.cancelamento_min_horas,
    'aparencia', p.aparencia)
  from public.profissionais p where p.slug = lower(btrim(p_slug));
$$;

create or replace function public.pub_horarios_livres(p_slug text, p_de timestamptz, p_ate timestamptz)
returns table (id uuid, inicio timestamptz, fim timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.id, h.inicio, h.fim
  from public.horarios h
  join public.profissionais p on p.id = h.profissional_id
  where p.slug = lower(btrim(p_slug))
    and h.inicio >= p_de
    and h.inicio < p_ate
    and h.inicio > now() + make_interval(hours => p.antecedencia_min_horas)
    and not exists (select 1 from public.agendamentos a where a.horario_id = h.id and a.status <> 'cancelado')
  order by h.inicio
  limit 600;
$$;

create or replace function public.pub_cadastrar(p_slug text, p_dados jsonb, p_anamnese jsonb) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_prof public.profissionais;
  v_cli public.clientes;
  v_nome text := regexp_replace(btrim(coalesce(p_dados->>'nome', '')), '\s+', ' ', 'g');
  v_tel text := privado.normalizar_telefone(p_dados->>'telefone');
  v_nasc date;
  v_token text := privado.novo_token();
begin
  select * into v_prof from public.profissionais where slug = lower(btrim(p_slug));
  if not found then raise exception 'PROFISSIONAL_NAO_ENCONTRADA'; end if;
  if coalesce(p_dados->>'consentimento', 'false') <> 'true' then raise exception 'CONSENTIMENTO_OBRIGATORIO'; end if;
  if char_length(v_nome) not between 3 and 120 then raise exception 'NOME_INVALIDO'; end if;
  if v_tel !~ '^[0-9]{10,11}$' then raise exception 'TELEFONE_INVALIDO'; end if;
  begin
    v_nasc := (p_dados->>'nascimento')::date;
  exception when others then
    raise exception 'NASCIMENTO_INVALIDO';
  end;
  if v_nasc is null or v_nasc > current_date or v_nasc < date '1900-01-01' then raise exception 'NASCIMENTO_INVALIDO'; end if;
  if p_anamnese is null or jsonb_typeof(p_anamnese) <> 'object' or length(p_anamnese::text) > 20000 then
    raise exception 'DADOS_INVALIDOS';
  end if;
  -- proteção contra robôs: no máximo 40 cadastros pelo site por hora
  if (select count(*) from public.clientes
      where profissional_id = v_prof.id and origem = 'site' and criado_em > now() - interval '1 hour') >= 40 then
    raise exception 'MUITAS_TENTATIVAS';
  end if;

  select * into v_cli from public.clientes where profissional_id = v_prof.id and telefone = v_tel for update;
  if found and v_cli.consentimento_em is not null then raise exception 'JA_CADASTRADA'; end if;

  if found then
    -- a manicure já tinha cadastrado esta cliente pelo app: a cliente completa a ficha
    update public.clientes set
      nome = v_nome, nascimento = v_nasc,
      email = left(btrim(coalesce(p_dados->>'email', '')), 160),
      instagram = left(regexp_replace(btrim(coalesce(p_dados->>'instagram', '')), '^@', ''), 60),
      como_conheceu = left(coalesce(p_dados->>'como_conheceu', ''), 60),
      anamnese = p_anamnese, consentimento_em = now()
    where id = v_cli.id returning * into v_cli;
  else
    insert into public.clientes (profissional_id, nome, telefone, nascimento, email, instagram, como_conheceu, anamnese, origem, consentimento_em)
    values (v_prof.id, v_nome, v_tel, v_nasc,
            left(btrim(coalesce(p_dados->>'email', '')), 160),
            left(regexp_replace(btrim(coalesce(p_dados->>'instagram', '')), '^@', ''), 60),
            left(coalesce(p_dados->>'como_conheceu', ''), 60),
            p_anamnese, 'site', now())
    returning * into v_cli;
  end if;

  insert into public.cliente_acessos (cliente_id, token_hash) values (v_cli.id, privado.hash(v_token))
  on conflict (cliente_id) do update set token_hash = excluded.token_hash, falhas = 0, bloqueada_ate = null, atualizado_em = now();

  return json_build_object('token', v_token, 'nome', v_cli.nome);
exception when unique_violation then
  raise exception 'JA_CADASTRADA';
end $$;

-- Cliente que já tem cadastro entra com telefone + data de nascimento.
-- Erros voltam como {"erro": "..."} (sem exceção) para o contador de tentativas ser salvo.
create or replace function public.pub_identificar(p_slug text, p_telefone text, p_nascimento date) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_prof uuid;
  v_cli public.clientes;
  v_ac public.cliente_acessos;
  v_token text;
begin
  select id into v_prof from public.profissionais where slug = lower(btrim(p_slug));
  if v_prof is null then return json_build_object('erro', 'PROFISSIONAL_NAO_ENCONTRADA'); end if;
  select * into v_cli from public.clientes where profissional_id = v_prof and telefone = privado.normalizar_telefone(p_telefone);
  if not found then return json_build_object('erro', 'NAO_ENCONTRADA'); end if;

  insert into public.cliente_acessos (cliente_id) values (v_cli.id) on conflict (cliente_id) do nothing;
  select * into v_ac from public.cliente_acessos where cliente_id = v_cli.id for update;
  if v_ac.bloqueada_ate is not null and v_ac.bloqueada_ate > now() then return json_build_object('erro', 'BLOQUEADA'); end if;
  if v_cli.consentimento_em is null or v_cli.nascimento is null then return json_build_object('erro', 'CADASTRO_INCOMPLETO'); end if;

  if p_nascimento is null or v_cli.nascimento <> p_nascimento then
    update public.cliente_acessos set
      falhas = case when v_ac.falhas + 1 >= 5 then 0 else v_ac.falhas + 1 end,
      bloqueada_ate = case when v_ac.falhas + 1 >= 5 then now() + interval '1 hour' else null end,
      atualizado_em = now()
    where cliente_id = v_cli.id;
    return json_build_object('erro', 'DADOS_NAO_CONFEREM');
  end if;

  v_token := privado.novo_token();
  update public.cliente_acessos set token_hash = privado.hash(v_token), falhas = 0, bloqueada_ate = null, atualizado_em = now()
  where cliente_id = v_cli.id;
  return json_build_object('token', v_token, 'nome', v_cli.nome);
end $$;

-- Modelo das unhas: aceita só formato, comprimento e cor
create or replace function privado.modelo_unhas(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'formato', nullif(left(btrim(p->>'formato'), 80), ''),
    'comprimento', nullif(left(btrim(p->>'comprimento'), 80), ''),
    'cor', nullif(left(btrim(p->>'cor'), 80), '')));
$$;

-- "preferencias" = último modelo escolhido por ela (ou o da ficha), para já vir marcado no próximo horário
create or replace function public.pub_sessao(p_slug text, p_token text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'nome', c.nome,
    'preferencias', coalesce((
      select privado.modelo_unhas(a.preferencias) from public.agendamentos a
      where a.cliente_id = c.id and a.preferencias <> '{}'::jsonb order by a.criado_em desc limit 1), privado.modelo_unhas(c.anamnese)),
    'agendamentos', coalesce((
      select json_agg(json_build_object('id', a.id, 'inicio', a.inicio, 'fim', a.fim, 'servico', a.servico, 'status', a.status) order by a.inicio)
      from public.agendamentos a
      where a.cliente_id = c.id and a.fim > now() - interval '30 days'), '[]'::json))
  from public.clientes c
  join public.cliente_acessos ac on ac.cliente_id = c.id
  join public.profissionais p on p.id = c.profissional_id
  where p.slug = lower(btrim(p_slug))
    and length(coalesce(p_token, '')) >= 32
    and ac.token_hash = privado.hash(p_token);
$$;

drop function if exists public.pub_agendar(text, text, uuid, text, text, text); -- versão anterior, sem o modelo das unhas
create or replace function public.pub_agendar(
  p_slug text, p_token text, p_horario_id uuid,
  p_servico text default '', p_observacoes text default '', p_mudanca_saude text default '',
  p_preferencias jsonb default '{}'::jsonb
) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_prof public.profissionais;
  v_cli public.clientes;
  v_h public.horarios;
  v_ag public.agendamentos;
  v_notif uuid;
begin
  select * into v_prof from public.profissionais where slug = lower(btrim(p_slug));
  if not found then raise exception 'PROFISSIONAL_NAO_ENCONTRADA'; end if;

  select c.* into v_cli from public.clientes c
  join public.cliente_acessos ac on ac.cliente_id = c.id
  where c.profissional_id = v_prof.id and length(coalesce(p_token, '')) >= 32 and ac.token_hash = privado.hash(p_token);
  if not found then raise exception 'SESSAO_INVALIDA'; end if;

  -- trava o horário: duas clientes ao mesmo tempo não conseguem pegar o mesmo
  select * into v_h from public.horarios where id = p_horario_id and profissional_id = v_prof.id for update;
  if not found
     or v_h.inicio <= now() + make_interval(hours => v_prof.antecedencia_min_horas)
     or exists (select 1 from public.agendamentos a where a.horario_id = v_h.id and a.status <> 'cancelado') then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;

  if (select count(*) from public.agendamentos a
      where a.cliente_id = v_cli.id and a.status in ('pendente', 'confirmado') and a.inicio > now()) >= 3 then
    raise exception 'LIMITE_AGENDAMENTOS';
  end if;

  insert into public.agendamentos (profissional_id, cliente_id, horario_id, inicio, fim, servico, observacoes, mudanca_saude, preferencias, status, origem)
  values (v_prof.id, v_cli.id, v_h.id, v_h.inicio, v_h.fim,
          left(btrim(coalesce(p_servico, '')), 80), left(btrim(coalesce(p_observacoes, '')), 500), left(btrim(coalesce(p_mudanca_saude, '')), 500),
          coalesce(privado.modelo_unhas(p_preferencias), '{}'::jsonb),
          case when v_prof.confirmacao_automatica then 'confirmado' else 'pendente' end, 'site')
  returning * into v_ag;

  select id into v_notif from public.notificacoes where agendamento_id = v_ag.id order by criado_em desc limit 1;
  return json_build_object('id', v_ag.id, 'inicio', v_ag.inicio, 'fim', v_ag.fim, 'status', v_ag.status,
                           'servico', v_ag.servico, 'notificacao_id', v_notif);
exception when unique_violation then
  raise exception 'HORARIO_INDISPONIVEL';
end $$;

create or replace function public.pub_cancelar(p_slug text, p_token text, p_agendamento_id uuid) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_prof public.profissionais;
  v_cli uuid;
  v_ag public.agendamentos;
  v_notif uuid;
begin
  select * into v_prof from public.profissionais where slug = lower(btrim(p_slug));
  if not found then raise exception 'PROFISSIONAL_NAO_ENCONTRADA'; end if;
  select c.id into v_cli from public.clientes c
  join public.cliente_acessos ac on ac.cliente_id = c.id
  where c.profissional_id = v_prof.id and length(coalesce(p_token, '')) >= 32 and ac.token_hash = privado.hash(p_token);
  if v_cli is null then raise exception 'SESSAO_INVALIDA'; end if;

  select * into v_ag from public.agendamentos
  where id = p_agendamento_id and cliente_id = v_cli and status in ('pendente', 'confirmado') for update;
  if not found then raise exception 'NAO_ENCONTRADO'; end if;
  if v_ag.inicio - now() < make_interval(hours => v_prof.cancelamento_min_horas) then raise exception 'PRAZO_ENCERRADO'; end if;

  update public.agendamentos set status = 'cancelado', cancelado_por = 'cliente' where id = v_ag.id;
  select id into v_notif from public.notificacoes where agendamento_id = v_ag.id and tipo = 'cancelamento' order by criado_em desc limit 1;
  return json_build_object('ok', true, 'notificacao_id', v_notif);
end $$;

-- ---------------------------------------------------------------------
--  FUNÇÕES DA MANICURE (exigem login)
-- ---------------------------------------------------------------------
create or replace function public.slug_disponivel(p_slug text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(p_slug) ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(p_slug) between 3 and 40
     and not exists (select 1 from public.profissionais
                     where slug = lower(p_slug) and id is distinct from auth.uid());
$$;

-- Cria vários horários de uma vez, pulando os que batem com horários já existentes
create or replace function public.criar_horarios(p_lista jsonb) returns int
language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_ini timestamptz;
  v_fim timestamptz;
  v_n int := 0;
begin
  if v_uid is null then raise exception 'NAO_AUTENTICADA'; end if;
  if jsonb_typeof(p_lista) <> 'array' or jsonb_array_length(p_lista) > 1000 then raise exception 'DADOS_INVALIDOS'; end if;
  for v_item in select value from jsonb_array_elements(p_lista) loop
    v_ini := (v_item->>'inicio')::timestamptz;
    v_fim := (v_item->>'fim')::timestamptz;
    continue when v_ini is null or v_fim is null or v_fim <= v_ini or v_fim - v_ini > interval '12 hours';
    continue when exists (select 1 from public.horarios h
                          where h.profissional_id = v_uid and h.inicio < v_fim and h.fim > v_ini);
    insert into public.horarios (profissional_id, inicio, fim) values (v_uid, v_ini, v_fim) on conflict do nothing;
    if found then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;

-- Registra o celular da manicure para receber notificações
create or replace function public.salvar_push(p_endpoint text, p_p256dh text, p_auth text, p_dispositivo text default '') returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NAO_AUTENTICADA'; end if;
  if coalesce(p_endpoint, '') !~ '^https://' then raise exception 'DADOS_INVALIDOS'; end if;
  delete from public.push_inscricoes where endpoint = p_endpoint;
  insert into public.push_inscricoes (profissional_id, endpoint, p256dh, auth, dispositivo)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_dispositivo, ''), 120));
end $$;

-- ---------------------------------------------------------------------
--  PERMISSÕES DAS FUNÇÕES
-- ---------------------------------------------------------------------
revoke all on all functions in schema privado from public, anon, authenticated;

revoke all on function public.pub_perfil(text) from public;
revoke all on function public.pub_horarios_livres(text, timestamptz, timestamptz) from public;
revoke all on function public.pub_cadastrar(text, jsonb, jsonb) from public;
revoke all on function public.pub_identificar(text, text, date) from public;
revoke all on function public.pub_sessao(text, text) from public;
revoke all on function public.pub_agendar(text, text, uuid, text, text, text, jsonb) from public;
revoke all on function public.pub_cancelar(text, text, uuid) from public;
revoke all on function public.slug_disponivel(text) from public, anon;
revoke all on function public.criar_horarios(jsonb) from public, anon;
revoke all on function public.salvar_push(text, text, text, text) from public, anon;

grant execute on function public.pub_perfil(text) to anon, authenticated;
grant execute on function public.pub_horarios_livres(text, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.pub_cadastrar(text, jsonb, jsonb) to anon, authenticated;
grant execute on function public.pub_identificar(text, text, date) to anon, authenticated;
grant execute on function public.pub_sessao(text, text) to anon, authenticated;
grant execute on function public.pub_agendar(text, text, uuid, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.pub_cancelar(text, text, uuid) to anon, authenticated;
grant execute on function public.slug_disponivel(text) to authenticated;
grant execute on function public.criar_horarios(jsonb) to authenticated;
grant execute on function public.salvar_push(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
--  TEMPO REAL: o app atualiza sozinho quando chega uma reserva
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.notificacoes;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.agendamentos;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
