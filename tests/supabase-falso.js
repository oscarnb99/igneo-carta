// Se carga en el navegador en lugar de supabase-js: misma forma de uso, pero cada llamada va al
// Postgres local de tests/bd-local.js con los permisos de quien la hace (window.__bd).
window.supabase = { createClient() {
  let email = sessionStorage.getItem('test:email');
  const oyentes = [];
  const sesion = () => email ? { user: { email } } : null;
  const llamar = async p => {
    const r = await window.__bd({ ...p, email });
    return r.error ? { data: null, error: r.error } : { data: r.data, error: null };
  };
  const consulta = tabla => {
    const q = { tabla, donde: [], orden: null, limite: null, uno: false };
    const b = {
      select: c => { q.columnas = c; return b; },
      eq: (c, v) => { q.donde.push([c, v]); return b; },
      order: (c, o = {}) => { q.orden = [c, o.ascending !== false]; return b; },
      limit: n => { q.limite = n; return b; },
      update: v => { q.cambios = v; return b; },
      single: () => { q.uno = true; return b; },
      maybeSingle: () => { q.uno = true; return b; },
      then: (ok, mal) => llamar({ q }).then(ok, mal),
    };
    return b;
  };
  return {
    from: consulta,
    rpc: (fn, args = {}) => llamar({ fn, args }),
    auth: {
      getSession: async () => ({ data: { session: sesion() } }),
      onAuthStateChange: f => { oyentes.push(f); },
      signInWithPassword: async c => {
        email = c.email;
        sessionStorage.setItem('test:email', email);
        oyentes.forEach(f => f('SIGNED_IN', sesion()));
        return { data: { session: sesion() }, error: null };
      },
      signOut: async () => {
        email = null;
        sessionStorage.setItem('test:email', '');
        oyentes.forEach(f => f('SIGNED_OUT', null));
        return {};
      },
    },
    // los avisos en directo se imitan preguntando cada poco
    channel: () => {
      const ch = {
        on: (a, b, f) => { ch.f = f; return ch; },
        subscribe: () => { ch.t = setInterval(() => ch.f && ch.f(), 700); return ch; },
      };
      return ch;
    },
    removeChannel: ch => clearInterval(ch.t),
  };
} };
