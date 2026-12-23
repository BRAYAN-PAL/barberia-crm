// Compatible with apiVersion 3 of the supplied Apps Script. No keys bundled in the CRM.
export function validEndpoint(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' || url.port || url.username || url.password || url.search || url.hash || !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)) throw new Error('Usa la URL HTTPS de Google Apps Script terminada en /exec.');
  return url.href;
}

export function mergeMessages(previous, incoming) {
  const map = new Map(previous.map(message => [message.id, message]));
  for (const message of incoming) {
    if (!message.id || !message.owner || !Number.isSafeInteger(message.seq) || message.seq < 2 || !['android', 'pc'].includes(message.direction) || typeof message.text !== 'string') throw new Error('Google devolvió un mensaje inválido.');
    map.set(message.id, message);
  }
  return [...map.values()].sort((a, b) => a.seq - b.seq);
}

export function delivery(message, state = {}) {
  if (!message.seq) return 'pending';
  if (Number(state.read) >= message.seq) return 'read';
  if (Number(state.received) >= message.seq) return 'received';
  return 'sent';
}

export function groups(messages, states = {}, readMarks = {}) {
  const map = new Map();
  for (const message of messages) {
    if (!map.has(message.owner)) map.set(message.owner, {owner: message.owner, name: message.name, messages: []});
    const group = map.get(message.owner);
    group.messages.push(message);
    if (message.direction === 'android') group.name = message.name;
    group.last = message;
  }
  return [...map.values()].map(group => ({...group, unread: group.messages.filter(message => message.direction === 'android' && message.seq > Math.max(readMarks[group.owner] || 1, states[group.owner]?.pc?.read || 1)).length})).sort((a, b) => b.last.seq - a.last.seq);
}

export function jsonp(config, after, signal) {
  return new Promise((resolve, reject) => {
    const callback = 'mensajes_cb_' + crypto.randomUUID().replaceAll('-', '');
    const script = document.createElement('script');
    const url = new URL(validEndpoint(config.url));
    Object.entries({role: 'receiver', key: config.key, after, callback, _: Date.now()}).forEach(([key, value]) => url.searchParams.set(key, value));
    let finished = false;
    const cleanup = () => {
      clearTimeout(timer); script.remove(); signal?.removeEventListener('abort', abort);
      // A late JSONP response must never call a previous session's callback.
      window[callback] = () => {};
      setTimeout(() => { delete window[callback]; }, 60000);
    };
    const fail = message => { if (finished) return; finished = true; cleanup(); reject(new Error(message)); };
    const abort = () => fail('Consulta cancelada.');
    const timer = setTimeout(() => fail('Google tardó demasiado. Se volverá a intentar.'), 20000);
    window[callback] = value => { if (finished) return; finished = true; cleanup(); value?.ok ? resolve(value) : reject(new Error(value?.error || 'Respuesta inválida de Google.')); };
    script.onerror = () => fail('No se pudo conectar con Google. Revisa la conexión y la implementación.');
    signal?.addEventListener('abort', abort, {once: true});
    if (signal?.aborted) { abort(); return; }
    script.referrerPolicy = 'no-referrer'; script.src = url.href; document.head.append(script);
  });
}

export async function postSheets(config, body, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, {once: true});
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(abort, 20000);
  try {
    await fetch(validEndpoint(config.url), {method: 'POST', mode: 'no-cors', credentials: 'omit', headers: {'Content-Type': 'text/plain;charset=UTF-8'}, body: JSON.stringify({...body, role: 'receiver', key: config.key}), signal: controller.signal});
    // An opaque response is NOT proof the message was written. Poll its UUID.
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', abort); }
}

export function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
export function saveLocal(key, value) {
  // Fail visibly instead of silently losing an outbox entry or draft.
  localStorage.setItem(key, JSON.stringify(value));
}
