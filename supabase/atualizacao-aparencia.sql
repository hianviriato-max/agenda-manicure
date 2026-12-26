-- Atualização: aparência do link (layout, cores e letras) e nome da manicure na saudação.
-- Como usar: Supabase → SQL Editor → New query → cole tudo → Run.
-- Não apaga nada e pode ser rodada mais de uma vez.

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

revoke all on function public.pub_perfil(text) from public;
grant execute on function public.pub_perfil(text) to anon, authenticated;

notify pgrst, 'reload schema';
