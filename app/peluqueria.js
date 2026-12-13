/* Detrás del Mostrador · Módulo Peluquería
   Para peluquerías, barberías y centros de estética: agenda de turnos, lista de servicios con precio,
   recordatorio por WhatsApp y clientes frecuentes. Al cobrar un turno entra a la caja como venta.
   Se engancha en app.js a través de window.DDM. Se guarda como el resto (celular y nube). */
(() => {
  'use strict';
  const D = window.DDM;
  if (!D) return;
  const { $, esc, money, uid, toast, kpi, vacio, dayKey, hoyKey, fromKey, addDays, parseMonto, confirmar, HOOKS, RENDER, TITULOS } = D;

  const turnos = () => (D.S.turnos || (D.S.turnos = []));
  const servicios = () => (D.S.servicios || (D.S.servicios = []));
  const num = (v) => { const n = parseMonto(v); return Number.isFinite(n) ? n : NaN; };
  const fechaCorta = (k) => fromKey(k).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
  const clave = (n) => (n || '').trim().toLowerCase();

  function waNum(tel) {
    if (/^\s*\+/.test(tel || '')) return String(tel).replace(/\D/g, '');
    let n = String(tel || '').replace(/\D/g, '');
    if (!n) return '';
    n = n.replace(/^0/, '');
    if (!n.startsWith('54')) n = '549' + (n.length === 12 ? n.replace(/^(\d{2,4})15/, '$1') : n);
    return n;
  }
  const wa = (tel, txt) => { const n = waNum(tel); return n ? `https://wa.me/${n}?text=${encodeURIComponent(txt)}` : ''; };

  // ---------- Vista ----------
  function renderTurnos() {
    const hoy = hoyKey(), ts = turnos();
    const ini = dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const pend = ts.filter((t) => t.estado === 'pend');
    const hechosMes = ts.filter((t) => t.estado === 'hecho' && t.fecha >= ini);
    const faltas = ts.filter((t) => t.estado === 'falto' && t.fecha >= ini).length;
    $('#tnKpis').innerHTML =
      kpi('Turnos hoy', String(pend.filter((t) => t.fecha === hoy).length), 'por atender', true) +
      kpi('Esta semana', String(pend.filter((t) => t.fecha >= hoy && t.fecha <= dayKey(addDays(new Date(), 7))).length), 'turnos agendados') +
      kpi('Cobrado este mes', money(hechosMes.reduce((a, t) => a + (t.precio || 0), 0)), `${hechosMes.length} ${hechosMes.length === 1 ? 'turno' : 'turnos'}`) +
      kpi('Faltaron este mes', String(faltas), faltas ? '<span class="down">mandá recordatorio el día antes</span>' : 'bien');

    // Servicios
    const sv = servicios();
    $('#tnServ').innerHTML = sv.length ? sv.map((s) => `<li class="crow tight"><span><b>${esc(s.nombre)}</b> <span class="opt">${money(s.precio)}</span></span><button class="link" type="button" data-tnservdel="${s.id}">Quitar</button></li>`).join('')
      : '<li class="empty">Cargá tus servicios: corte, color, barba, uñas…</li>';
    const sel = $('#formTurno').servicio, val = sel.value;
    sel.innerHTML = '<option value="">Elegí un servicio</option>' + sv.map((s) => `<option value="${s.id}">${esc(s.nombre)} · ${money(s.precio)}</option>`).join('');
    sel.value = val;
    $('#tnClientesDl').innerHTML = [...new Set([...D.S.clientes.map((c) => c.nombre), ...ts.map((t) => t.cliente)])].map((n) => `<option value="${esc(n)}">`).join('');

    // Agenda
    const f = $('#tnFiltro').value;
    let l = f === 'hoy' ? pend.filter((t) => t.fecha <= hoy) : f === 'semana' ? pend.filter((t) => t.fecha <= dayKey(addDays(new Date(), 7))) : ts.filter((t) => t.estado !== 'pend');
    l = l.slice().sort((a, b) => f === 'hist' ? (b.fecha + b.hora).localeCompare(a.fecha + a.hora) : (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(0, 80);
    $('#tnLista').innerHTML = l.length ? l.map((t) => item(t, hoy)).join('')
      : vacio(ts.length ? 'No hay turnos acá.' : 'Anotá el primer turno arriba: quién, qué servicio y a qué hora.');

    // Frecuentes
    const g = {};
    for (const t of ts.filter((x) => x.estado === 'hecho')) {
      const k = clave(t.cliente), c = g[k] || (g[k] = { nombre: t.cliente, tel: '', n: 0, total: 0, ult: '' });
      c.n++; c.total += t.precio || 0; if (t.fecha > c.ult) c.ult = t.fecha; if (t.tel) c.tel = t.tel;
    }
    const fr = Object.values(g).sort((a, b) => b.n - a.n || b.total - a.total).slice(0, 10);
    $('#tnFrec').innerHTML = fr.length ? fr.map((c) => {
      const dias = Math.round((fromKey(hoy) - fromKey(c.ult)) / 864e5);
      const link = dias >= 30 ? wa(c.tel, `Hola ${c.nombre}! Hace un tiempo que no te vemos. ¿Querés que te guarde un turno esta semana? ${D.S.cfg.nombre || ''}`.trim()) : '';
      return `<li class="crow tight"><span><b>${esc(c.nombre)}</b><small class="opt"> · ${c.n} ${c.n === 1 ? 'visita' : 'visitas'} · ${money(c.total)} · ${dias === 0 ? 'vino hoy' : `hace ${dias} días`}</small></span>${link ? `<a class="btn sm" href="${link}" target="_blank" rel="noopener">Invitar a volver</a>` : dias >= 30 ? '<span class="down small">hace mucho</span>' : ''}</li>`;
    }).join('') : '<li class="empty">Cuando cobres turnos, acá ves quién viene más y a quién hace mucho que no ves.</li>';
  }

  function item(t, hoy) {
    const pend = t.estado === 'pend';
    const tag = t.estado === 'hecho' ? ['venta', 'Cobrado'] : t.estado === 'falto' ? ['gasto', 'Faltó'] : t.fecha < hoy ? ['gasto', 'Atrasado'] : t.fecha === hoy ? ['cobro', 'Hoy'] : ['cobro', fechaCorta(t.fecha)];
    const rec = pend ? wa(t.tel, `Hola ${t.cliente}! Te recuerdo tu turno de ${t.servicio} el ${fechaCorta(t.fecha)} a las ${t.hora}. Si no podés venir, avisame así lo doy a otra persona. ¡Gracias! ${D.S.cfg.nombre || ''}`.trim()) : '';
    return `<li><div class="mov">
        <span class="tag ${tag[0]}">${tag[1]}</span>
        <span class="desc"><b>${esc(t.hora)} · ${esc(t.cliente)}</b><small>${esc([t.servicio, t.fecha !== hoy ? fechaCorta(t.fecha) : ''].filter(Boolean).join(' · '))}</small></span>
        <span class="amt">${money(t.precio || 0)}</span></div>
      <div class="crow tight" style="justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:2px 0 12px">
        ${pend ? `${rec ? `<a class="btn sm" href="${rec}" target="_blank" rel="noopener">Recordar por WhatsApp</a>` : ''}
        <button class="btn sm" type="button" data-tnfalto="${t.id}">Faltó</button>
        <button class="btn sm main" type="button" data-tncobrar="${t.id}" data-medio="efectivo">Cobrar efectivo</button>
        <button class="btn sm main" type="button" data-tncobrar="${t.id}" data-medio="transferencia">Cobrar transf.</button>` : ''}
        <button class="link" type="button" data-tnborrar="${t.id}">Borrar</button></div></li>`;
  }

  // ---------- Acciones ----------
  function guardarTurno(e) {
    e.preventDefault();
    const f = $('#formTurno'), s = servicios().find((x) => x.id === f.servicio.value);
    const cliente = f.cliente.value.trim();
    if (!cliente) { toast('Poné el nombre del cliente.'); return; }
    if (!s) { toast('Elegí un servicio (cargalo abajo si no está).'); return; }
    if (!f.fecha.value || !f.hora.value) { toast('Poné el día y la hora.'); return; }
    const ya = turnos().find((t) => t.estado === 'pend' && t.fecha === f.fecha.value && t.hora === f.hora.value);
    let tel = f.tel.value.trim();
    if (!tel) { const c = D.S.clientes.find((x) => clave(x.nombre) === clave(cliente)); tel = c?.tel || [...turnos()].reverse().find((t) => clave(t.cliente) === clave(cliente) && t.tel)?.tel || ''; }
    turnos().push({ id: uid(), cliente, tel, servicio: s.nombre, precio: s.precio, fecha: f.fecha.value, hora: f.hora.value, estado: 'pend' });
    D.save();
    toast(ya ? `Turno guardado. Ojo: ya tenías a ${ya.cliente} a esa hora.` : 'Turno guardado.');
    f.cliente.value = ''; f.tel.value = '';
    renderTurnos();
  }
  function guardarServicio(e) {
    e.preventDefault();
    const f = $('#formServ'), nombre = f.nombre.value.trim(), precio = num(f.precio.value);
    if (!nombre) { toast('Poné el nombre del servicio.'); return; }
    if (!(precio >= 0)) { toast('Poné el precio.'); return; }
    servicios().push({ id: uid(), nombre: nombre.slice(0, 40), precio });
    D.save(); f.reset(); toast('Servicio agregado.'); renderTurnos();
  }

  // ---------- Registro y eventos ----------
  Object.assign(RENDER, { turnos: renderTurnos });
  Object.assign(TITULOS, { turnos: 'Turnos' });
  HOOKS.alertas.push((al) => {
    const n = turnos().filter((t) => t.estado === 'pend' && t.fecha === hoyKey()).length;
    if (n) al.push(['', `Hoy tenés ${n} ${n === 1 ? 'turno' : 'turnos'}. Mirá la <a href="#turnos">agenda</a>.`]);
  });

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, t = turnos().find((x) => x.id === (d.tncobrar || d.tnfalto || d.tnborrar));
    if (d.tncobrar && t) {
      D.S.movs.push({ id: uid(), tipo: 'venta', medio: d.medio, monto: t.precio || 0, fecha: new Date().toISOString(), clienteId: '', nota: `Turno: ${t.servicio} · ${t.cliente}`.slice(0, 80), turnoId: t.id });
      t.estado = 'hecho'; D.save(); toast(`Cobrado ${money(t.precio || 0)}. Entró a la caja.`); renderTurnos();
    } else if (d.tnfalto && t) { t.estado = 'falto'; D.save(); renderTurnos(); }
    else if (d.tnborrar && t) {
      if (!(await confirmar(`¿Borrar el turno de ${t.cliente}?${t.estado === 'hecho' ? ' La venta queda en la caja.' : ''}`))) return;
      D.S.turnos = turnos().filter((x) => x !== t); D.save(); renderTurnos();
    } else if (d.tnservdel) { D.S.servicios = servicios().filter((x) => x.id !== d.tnservdel); D.save(); renderTurnos(); }
  });
  $('#formTurno').addEventListener('submit', guardarTurno);
  $('#formServ').addEventListener('submit', guardarServicio);
  $('#tnFiltro').addEventListener('change', renderTurnos);
  $('#formTurno').fecha.value = hoyKey();
  if (location.hash === '#turnos') D.route();
})();
