// Service worker do app da manicure:
//  - deixa o app abrir mesmo com internet ruim (guarda as telas);
//  - mostra a notificação quando chega uma reserva (push).
const VERSAO = 'agenda-v4';
const ARQUIVOS = [
  './', './app.html', './agendar.html', './config.js', './manifest.webmanifest', './css/temas.css', './css/estilo.css',
  './js/app.js', './js/agendar.js', './js/api.js', './js/api-demo.js', './js/api-supabase.js', './js/ui.js', './js/tema.js',
  './js/util.js', './js/anamnese.js', './js/vendor/supabase.js', './icons/maharmonie.svg', './icons/maharmonie-192.png', './icons/maharmonie-aviso-96.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => Promise.allSettled(ARQUIVOS.map((a) => c.add(a)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Rede primeiro (para sempre ter a versão nova); se estiver sem internet, usa a cópia guardada.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copia = res.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((r) => r || caches.match('./app.html'))),
  );
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const titulo = d.title || 'Nova reserva';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.body || 'Abra o app para ver os detalhes.',
    icon: 'icons/maharmonie-192.png',
    badge: 'icons/maharmonie-aviso-96.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    vibrate: [100, 60, 100],
    data: { url: d.url || 'app.html#notificacoes' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const alvo = new URL(e.notification.data?.url || 'app.html#notificacoes', self.registration.scope).href;
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const j of janelas) {
      if (new URL(j.url).pathname.endsWith('/app.html')) {
        await j.focus();
        if ('navigate' in j) return j.navigate(alvo);
        return;
      }
    }
    return self.clients.openWindow(alvo);
  })());
});
