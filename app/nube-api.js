/* Detrás del Mostrador · conexión con la nube (la usan la app y el panel del dueño).
   Dos motores con la misma forma: Supabase (real) y "demo" (simulado en este navegador). */
(() => {
  'use strict';
  const C = window.DDM_NUBE || {};
  const modo = new URLSearchParams(location.search).get('nube') === 'demo' || new URLSearchParams(location.search).get('demo') === '1'
    ? 'demo' : (C.supabaseUrl && C.supabaseKey ? 'supabase' : 'local');

  const DIA = 864e5;
  const estadoDe = (c) => {
    if (!c) return 'sin-cuenta';
    const ahora = Date.now();
    const pago = c.pago_hasta ? Date.parse(c.pago_hasta) : 0;
    const prueba = Date.parse(c.prueba_hasta);
    if (pago > ahora) return 'activo';
    if (prueba > ahora) return 'prueba';
    if (pago && pago + (C.diasGracia || 3) * DIA > ahora) return 'gracia';
    return 'vencido';
  };
  const diasHasta = (iso) => Math.ceil((Date.parse(iso) - Date.now()) / DIA);

  // ---------- Motor Supabase ----------
  function motorSupabase() {
    let sb = null;
    const cliente = async () => {
      if (sb) return sb;
      if (!window.supabase) {
        await new Promise((ok, mal) => {
          const s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
          s.onload = ok; s.onerror = () => mal(new Error('Sin conexión'));
          document.head.appendChild(s);
        });
      }
      sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, storageKey: 'ddm-sesion' } });
      return sb;
    };
    const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    return {
      async sesion() { const s = await cliente(); const { data } = await s.auth.getSession(); return data.session ? { email: data.session.user.email, id: data.session.user.id } : null; },
      async enviarCodigo(email) { const s = await cliente(); ok(await s.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })); },
      async verificar(email, token) { const s = await cliente(); ok(await s.auth.verifyOtp({ email, token, type: 'email' })); },
      async salir() { const s = await cliente(); await s.auth.signOut(); },
      async token() { const s = await cliente(); const { data } = await s.auth.getSession(); return data.session?.access_token || null; },
      async miComercio() { const s = await cliente(); return ok(await s.from('comercios').select('*').maybeSingle()); },
      async crearComercio(d) {
        const s = await cliente();
        return ok(await s.rpc('crear_comercio', { p_nombre: d.nombre, p_rubro: d.rubro, p_barrio: d.barrio, p_telefono: d.telefono, p_acepta: d.acepta }));
      },
      async aceptarTerminos(version, dispositivo) {
        const s = await cliente();
        return ok(await s.rpc('aceptar_terminos', { p_version: version, p_dispositivo: dispositivo }));
      },
      async subir(cid, estado, kpis) {
        const s = await cliente();
        ok(await s.from('datos').upsert({ comercio_id: cid, estado, kpis, actualizado: new Date().toISOString() }));
      },
      async bajar(cid) { const s = await cliente(); return ok(await s.from('datos').select('estado, actualizado').eq('comercio_id', cid).maybeSingle()); },
      // Solo la marca de versión de la copia (para saber si otro celular subió algo, sin bajar todo)
      async rev(cid) { const s = await cliente(); const d = ok(await s.from('datos').select('rev:estado->>_rev').eq('comercio_id', cid).maybeSingle()); return d ? d.rev || '' : null; },
      async linkPago() {
        const s = await cliente();
        const r = ok(await s.functions.invoke('mp-suscribir', { body: {} }));
        if (!r || !r.url) throw new Error((r && r.error) || 'No se pudo armar el pago');
        return r.url;
      },
      // Panel del dueño
      async esAdmin() { const s = await cliente(); const u = (await s.auth.getUser()).data.user; if (!u) return false; const r = await s.from('admins').select('user_id').eq('user_id', u.id); return !!(r.data && r.data.length); },
      async listar() {
        const s = await cliente();
        const cs = ok(await s.from('comercios').select('*').order('creado', { ascending: false }));
        const ds = ok(await s.from('datos').select('comercio_id, kpis, actualizado'));
        const ps = ok(await s.from('pagos').select('*').order('creado', { ascending: false }));
        const porId = Object.fromEntries(ds.map((d) => [d.comercio_id, d]));
        return cs.map((c) => ({ ...c, kpis: porId[c.id]?.kpis || {}, actualizado: porId[c.id]?.actualizado || null, pagos: ps.filter((p) => p.comercio_id === c.id) }));
      },
      async solicitudes() { const s = await cliente(); return ok(await s.from('solicitudes').select('*').neq('estado', 'resuelta').order('creado', { ascending: false })); },
      async marcarSolicitud(id, estado) { const s = await cliente(); ok(await s.rpc('marcar_solicitud', { p_id: id, p_estado: estado })); },
      async registrarPago(id, meses, monto, medio) { const s = await cliente(); return ok(await s.rpc('registrar_pago', { p_comercio: id, p_meses: meses, p_monto: monto, p_medio: medio })); },
      async extenderPrueba(id, dias) { const s = await cliente(); return ok(await s.rpc('extender_prueba', { p_comercio: id, p_dias: dias })); },
      async setAbono(id, servicio, precio, plan) { const s = await cliente(); return ok(await s.rpc('set_abono', { p_comercio: id, p_servicio: servicio, p_precio: precio, p_plan: plan })); },
    };
  }

  // ---------- Motor demo (todo simulado en este navegador) ----------
  function motorDemo() {
    const K = 'ddm-nube-demo';
    const leer = () => { try { return JSON.parse(localStorage.getItem(K)) || { comercios: [], datos: {}, pagos: [] }; } catch { return { comercios: [], datos: {}, pagos: [] }; } };
    const guardar = (db) => { try { localStorage.setItem(K, JSON.stringify(db)); } catch {} };
    const espera = (ms = 350) => new Promise((r) => setTimeout(r, ms));
    const ses = () => { try { return JSON.parse(localStorage.getItem(K + '-sesion')); } catch { return null; } };
    return {
      demo: true,
      async sesion() { return ses(); },
      async enviarCodigo() { await espera(); },
      async verificar(email, token) { await espera(); if (!/^\d{6,10}$/.test(token)) throw new Error('El código son solo números'); localStorage.setItem(K + '-sesion', JSON.stringify({ email, id: 'u-' + email })); },
      async salir() { localStorage.removeItem(K + '-sesion'); },
      async miComercio() { const s = ses(); return s ? leer().comercios.find((c) => c.owner === s.id) || null : null; },
      async crearComercio(d) {
        await espera(); const db = leer(); const s = ses();
        const c = { id: 'c-' + Date.now().toString(36), servicio: '', precio: 0, owner: s.id, email: s.email, nombre: d.nombre, rubro: d.rubro, barrio: d.barrio, telefono: d.telefono, acepta_ver: d.acepta, plan: 'barrio', terminos_version: null, prueba_hasta: new Date(Date.now() + (C.diasPrueba || 14) * DIA).toISOString(), pago_hasta: null, creado: new Date().toISOString() };
        db.comercios.push(c); guardar(db); return c;
      },
      async aceptarTerminos(version) { const db = leer(); const s = ses(); const c = db.comercios.find((x) => x.owner === s?.id); if (!c) return null; Object.assign(c, { terminos_version: version, terminos_fecha: new Date().toISOString() }); guardar(db); return c; },
      async subir(cid, estado, kpis) { const db = leer(); db.datos[cid] = { estado, kpis, actualizado: new Date().toISOString() }; guardar(db); },
      async bajar(cid) { return leer().datos[cid] || null; },
      async rev(cid) { const d = leer().datos[cid]; return d ? (d.estado && d.estado._rev) || '' : null; },
      async linkPago() { await espera(); const s = ses(); const c = leer().comercios.find((x) => x.owner === s?.id); if (!c || !(c.precio > 0)) throw new Error('Todavía no tenés un servicio elegido. Escribinos por WhatsApp y lo armamos.'); return 'https://www.mercadopago.com.ar/'; },
      async esAdmin() { return true; },
      async solicitudes() { return (leer().solicitudes || []).filter((x) => x.estado !== 'resuelta'); },
      async marcarSolicitud(id, estado) { const db = leer(); const x = (db.solicitudes || []).find((y) => y.id === id); if (x) x.estado = estado; guardar(db); },
      async listar() { const db = leer(); return db.comercios.map((c) => ({ ...c, kpis: db.datos[c.id]?.kpis || {}, actualizado: db.datos[c.id]?.actualizado || null, pagos: db.pagos.filter((p) => p.comercio_id === c.id) })); },
      async registrarPago(id, meses, monto, medio) {
        const db = leer(); const c = db.comercios.find((x) => x.id === id);
        const d = new Date(Math.max(Date.now(), c.pago_hasta ? Date.parse(c.pago_hasta) : 0)); d.setMonth(d.getMonth() + meses);
        c.pago_hasta = d.toISOString(); db.pagos.unshift({ comercio_id: id, monto, meses, medio, creado: new Date().toISOString() }); guardar(db); return c;
      },
      async extenderPrueba(id, dias) { const db = leer(); const c = db.comercios.find((x) => x.id === id); c.prueba_hasta = new Date(Math.max(Date.now(), Date.parse(c.prueba_hasta)) + dias * DIA).toISOString(); guardar(db); return c; },
      async setAbono(id, servicio, precio, plan) { const db = leer(); const c = db.comercios.find((x) => x.id === id); Object.assign(c, { servicio, precio, plan: plan || c.plan }); guardar(db); return c; },
      _db: { leer, guardar },
    };
  }

  window.DDMApi = { modo, api: modo === 'supabase' ? motorSupabase() : modo === 'demo' ? motorDemo() : null, estadoDe, diasHasta, config: C };
})();
