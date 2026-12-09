// Memoria del asistente en la base de datos de Supabase (tablas whatsapp_*),
// con las mismas funciones que src/memoria.js (la versión local con SQLite).
// Habla con la API REST de Supabase (PostgREST) usando la clave de servicio,
// que solo existe dentro de la función: las tablas no tienen acceso público.

const CAMPOS_FICHA = ['nombre', 'busca', 'presupuesto', 'plazo', 'notas'];

export function crearMemoriaSupabase({ url, clave }) {
  const base = `${url}/rest/v1`;
  const encabezados = { apikey: clave, 'Content-Type': 'application/json' };
  if (clave.startsWith('eyJ')) encabezados.Authorization = `Bearer ${clave}`;

  async function api(ruta, { metodo = 'GET', cuerpo, prefer } = {}) {
    const r = await fetch(`${base}/${ruta}`, {
      method: metodo,
      headers: { ...encabezados, ...(prefer ? { Prefer: prefer } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await r.text();
    if (!r.ok) throw new Error(`Base de datos respondió ${r.status}: ${texto.slice(0, 300)}`);
    return texto ? JSON.parse(texto) : null;
  }
  const tel = (t) => encodeURIComponent(t);
  const ahora = () => new Date().toISOString();

  return {
    /** true si el mensaje es nuevo; false si ya lo procesamos (Meta lo reenvió). */
    async marcarProcesado(wamid) {
      if (Math.random() < 0.02) {
        const hace7dias = new Date(Date.now() - 7 * 864e5).toISOString();
        api(`whatsapp_procesados?creado=lt.${hace7dias}`, { metodo: 'DELETE' }).catch(() => {});
      }
      const filas = await api('whatsapp_procesados?on_conflict=wamid', {
        metodo: 'POST', cuerpo: { wamid }, prefer: 'resolution=ignore-duplicates,return=representation',
      });
      return Array.isArray(filas) && filas.length === 1;
    },

    async obtenerCliente(telefono, perfil) {
      const fila = { telefono };
      if (perfil) { fila.perfil = perfil; fila.actualizado = ahora(); }
      const [c] = await api('whatsapp_clientes?on_conflict=telefono', {
        metodo: 'POST', cuerpo: fila, prefer: 'resolution=merge-duplicates,return=representation',
      });
      return c;
    },

    async guardarFicha(telefono, datos) {
      const cambios = {};
      for (const c of CAMPOS_FICHA) {
        if (typeof datos[c] === 'string' && datos[c].trim()) cambios[c] = datos[c].trim().slice(0, 500);
      }
      const n = Object.keys(cambios).length;
      if (!n) return 0;
      await api(`whatsapp_clientes?telefono=eq.${tel(telefono)}`, { metodo: 'PATCH', cuerpo: { ...cambios, actualizado: ahora() } });
      return n;
    },

    async ponerHumano(telefono, activo) {
      await api('whatsapp_clientes?on_conflict=telefono', {
        metodo: 'POST', cuerpo: { telefono, humano: !!activo, actualizado: ahora() }, prefer: 'resolution=merge-duplicates',
      });
    },

    async agregarMensaje(telefono, rol, contenido) {
      await api('whatsapp_mensajes', { metodo: 'POST', cuerpo: { telefono, rol, contenido } });
    },

    /** Últimos mensajes, del más viejo al más nuevo. */
    async historial(telefono, limite = 30) {
      const filas = await api(`whatsapp_mensajes?select=rol,contenido&telefono=eq.${tel(telefono)}&order=id.desc&limit=${limite}`);
      return filas.reverse();
    },

    async guardarCita(telefono, { uid, inicio, nombre, contacto }) {
      await api('whatsapp_citas', { metodo: 'POST', cuerpo: { telefono, uid: uid || null, inicio, nombre: nombre || null, contacto: contacto || null } });
    },

    async citas(telefono) {
      return api(`whatsapp_citas?select=uid,inicio,nombre,contacto&telefono=eq.${tel(telefono)}&order=id`);
    },

    /** Las instrucciones del asistente (se editan en la tabla whatsapp_config, fila system_prompt). */
    async leerPrompt() {
      const [fila] = await api('whatsapp_config?select=valor&clave=eq.system_prompt');
      if (!fila?.valor) throw new Error('Falta la fila system_prompt en whatsapp_config');
      return fila.valor;
    },
  };
}
