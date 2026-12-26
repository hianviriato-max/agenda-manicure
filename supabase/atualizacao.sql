-- Atualização do banco: tudo o que mudou desde a primeira versão.
--   · aparência do link (layout, cores e letras) e nome da manicure na saudação
--   · ficha nova: modelo das unhas em cada horário e anotações de cada atendimento
-- Como usar: Supabase → SQL Editor → New query → cole tudo → Run.
-- Não apaga nenhum dado e pode ser rodada mais de uma vez. Se o Supabase avisar que há
-- uma operação "destructive", pode confirmar: é só a troca de uma função por outra mais nova.

alter table public.profissionais add column if not exists apelido text not null default '' check (char_length(apelido) <= 40);
alter table public.profissionais add column if not exists aparencia jsonb not null default '{}'::jsonb
  check (jsonb_typeof(aparencia) = 'object' and char_length(aparencia::text) <= 500);

create or replace function public.pub_perfil(p_slug text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'nome', p.nome, 'slug', p.slug, 'whatsapp', p.whatsapp, 'endereco', p.endereco, 'bio', p.bio,
    'servicos', p.servicos, 'duracao_padrao', p.duracao_padrao, 'fuso', p.fuso,
    'confirmacao_automatica', p.confirmacao_automatica, 'cancelamento_min_horas', p.cancelamento_min_horas,
    'aparencia', p.aparencia)
  from public.profissionais p where p.slug = lower(btrim(p_slug));
$$;

-- ficha por horário: modelo das unhas (a cliente escolhe ao agendar) e avaliação (a manicure anota ao atender)
alter table public.agendamentos add column if not exists preferencias jsonb not null default '{}'::jsonb
  check (jsonb_typeof(preferencias) = 'object' and char_length(preferencias::text) <= 1000);
alter table public.agendamentos add column if not exists avaliacao jsonb not null default '{}'::jsonb
  check (jsonb_typeof(avaliacao) = 'object' and char_length(avaliacao::text) <= 8000);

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

revoke all on function privado.modelo_unhas(jsonb) from public;
revoke all on function public.pub_perfil(text) from public;
revoke all on function public.pub_sessao(text, text) from public;
revoke all on function public.pub_agendar(text, text, uuid, text, text, text, jsonb) from public;
grant execute on function public.pub_perfil(text) to anon, authenticated;
grant execute on function public.pub_sessao(text, text) to anon, authenticated;
grant execute on function public.pub_agendar(text, text, uuid, text, text, text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
