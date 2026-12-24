/*
 * Configuração do Agenda da Manicure
 * ----------------------------------
 * Enquanto SUPABASE_URL estiver vazio, o app roda em MODO DEMONSTRAÇÃO:
 * tudo funciona com dados de exemplo guardados só neste navegador.
 *
 * Para colocar no ar de verdade, siga o LEIA-ME.md e preencha os campos abaixo.
 */
window.APP_CONFIG = {
  // Nome que aparece no app e no site
  NOME_APP: 'Agenda da Manicure',

  // Supabase (banco de dados online) → Project Settings → API
  SUPABASE_URL: 'https://femkkryauazahnnytcim.supabase.co',   // ex.: 'https://abcdefghijk.supabase.co'
  SUPABASE_KEY: 'sb_publishable_k_DfbWolUofE5ba_cp6TuA_7-gTFiLA',   // chave pública: "publishable" (sb_publishable_...) ou "anon"

  // Notificações no celular (opcional) → gere em ferramentas/gerar-chaves.html
  VAPID_PUBLIC_KEY: '',

  // Opcional: se só uma manicure usa o sistema, coloque o link dela aqui
  // e o site agendar.html abre direto nela (sem precisar de ?p=...)
  SLUG_PADRAO: '',
};
