// Supabase Edge Function "enviar-push"
// Envia a notificação (nova reserva / cancelamento) para o celular da manicure.
//
// Quem chama:
//   - o site de agendamento, logo depois da reserva: POST {"notificacao_id": "..."}
//   - (opcional) um Database Webhook do Supabase em INSERT na tabela notificacoes: {"record": {"id": "..."}}
//
// Segurança: a função só envia notificações que já existem no banco e ainda não
// foram enviadas (marca push_enviado_em de forma atômica). Chamadas repetidas ou
// falsas não enviam nada — por isso ela pode rodar com "Verify JWT" desligado.
//
// Secrets necessários (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY  (gere em ferramentas/gerar-chaves.html)
//   VAPID_SUBJECT  (opcional, ex.: mailto:seuemail@exemplo.com)
//   SERVICE_KEY    (opcional: só se SUPABASE_SERVICE_ROLE_KEY não existir no seu projeto;
//                   use a chave secreta "sb_secret_..." do painel)

import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
const CHAVE_SERVICO = Deno.env.get('SERVICE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const VAPID_PUBLIC = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim();
const VAPID_PRIVATE = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim();
const VAPID_SUBJECT = (Deno.env.get('VAPID_SUBJECT') ?? '').trim() || 'mailto:contato@exemplo.com';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Notificacao = { id: string; profissional_id: string; titulo: string; mensagem: string; agendamento_id: string | null };
type Inscricao = { id: string; endpoint: string; p256dh: string; auth: string };

function responder(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** Chamada à API REST do próprio projeto com a chave de serviço (ignora o RLS). */
async function rest<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { apikey: CHAVE_SERVICO, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> ?? {}) };
  // As chaves novas (sb_secret_...) não são JWT: vão só no cabeçalho apikey.
  if (!CHAVE_SERVICO.startsWith('sb_')) headers.Authorization = `Bearer ${CHAVE_SERVICO}`;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, { ...init, headers });
  if (!r.ok) throw new Error(`REST ${r.status}: ${await r.text()}`);
  const texto = await r.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

async function enviar(s: Inscricao, payload: string): Promise<'ok' | 'expirada' | 'falhou'> {
  try {
    const det = webpush.generateRequestDetails(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      payload,
      { TTL: 60 * 60 * 24, urgency: 'high', vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC, privateKey: VAPID_PRIVATE } },
    );
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(det.headers)) if (k.toLowerCase() !== 'content-length') headers[k] = String(v);
    const r = await fetch(det.endpoint, { method: det.method, headers, body: det.body });
    if (r.status === 404 || r.status === 410) {
      // o celular desinstalou o app ou cancelou a permissão
      await rest(`push_inscricoes?id=eq.${s.id}`, { method: 'DELETE' });
      return 'expirada';
    }
    if (!r.ok) {
      console.error('serviço de push recusou', r.status, await r.text());
      return 'falhou';
    }
    await r.body?.cancel();
    return 'ok';
  } catch (e) {
    console.error('falha ao enviar push', e);
    return 'falhou';
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder({ ok: false, erro: 'use POST' }, 405);
  if (!SUPABASE_URL || !CHAVE_SERVICO || !VAPID_PUBLIC || !VAPID_PRIVATE) {
    return responder({ ok: false, erro: 'configuração incompleta: confira os secrets VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY' }, 500);
  }

  let corpo: { notificacao_id?: unknown; record?: { id?: unknown } } = {};
  try { corpo = await req.json(); } catch { /* corpo vazio */ }
  const id = corpo?.record?.id ?? corpo?.notificacao_id;
  if (typeof id !== 'string' || !UUID.test(id)) return responder({ ok: false, erro: 'notificacao_id inválido' }, 400);

  try {
    // 1) Marca como enviada SÓ se ainda não foi (atômico): impede reenvio e spam.
    const linhas = await rest<Notificacao[]>(
      `notificacoes?id=eq.${id}&push_enviado_em=is.null&select=id,profissional_id,titulo,mensagem,agendamento_id`,
      { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ push_enviado_em: new Date().toISOString() }) },
    );
    const n = linhas?.[0];
    if (!n) return responder({ ok: true, enviados: 0, motivo: 'notificação já enviada ou inexistente' });

    // 2) Celulares da manicure que aceitaram receber notificações.
    const inscricoes = await rest<Inscricao[]>(`push_inscricoes?profissional_id=eq.${n.profissional_id}&select=id,endpoint,p256dh,auth`);
    const payload = JSON.stringify({
      title: n.titulo,
      body: n.mensagem,
      tag: n.id,
      url: n.agendamento_id ? `app.html#atendimento-${n.agendamento_id}` : 'app.html#notificacoes',
    });
    const resultados = await Promise.all((inscricoes ?? []).map((s) => enviar(s, payload)));
    return responder({ ok: true, enviados: resultados.filter((r) => r === 'ok').length, resultados });
  } catch (e) {
    console.error(e);
    return responder({ ok: false, erro: String((e as Error)?.message ?? e) }, 500);
  }
});
