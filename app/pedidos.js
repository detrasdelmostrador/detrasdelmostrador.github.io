/* Detrás del Mostrador · Pedidos con seña
   Para quien vende por Instagram o WhatsApp: anota cada pedido, la seña y la fecha de entrega.
   La seña y el saldo entran a la caja como ventas, así los reportes dan bien.
   Se engancha en app.js a través de window.DDM. Todo queda en el teléfono. */
(() => {
  'use strict';
  const D = window.DDM;
  if (!D) return;
  const { $, esc, money, uid, toast, kpi, vacio, dayKey, hoyKey, fromKey, addDays, parseMonto, confirmar, HOOKS, RENDER, TITULOS } = D;

  const lista = () => (D.S.pedidos || (D.S.pedidos = []));
  const num = (v) => { const n = parseMonto(v); return Number.isFinite(n) ? n : NaN; };
  const ped = (id) => lista().find((p) => p.id === id);
  const cobradoDe = (p) => { const ms = D.S.movs.filter((m) => m.pedidoId === p.id && m.tipo === 'venta'); return ms.reduce((a, m) => a + m.monto, 0); };
  const saldo = (p) => Math.max(0, (p.total || 0) - cobradoDe(p));
  // Estados: pendiente → listo (hecho, falta que lo retiren) → entregado. También puede cancelarse.
  const abierto = (p) => p.estado !== 'entregado' && p.estado !== 'cancelado';
  const ganancia = (p) => (p.costo > 0 ? (p.total || 0) - p.costo : null);
  const fechaCorta = (k) => fromKey(k).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
  const MEDIOS_PD = ['efectivo', 'transferencia'];

  function waNum(tel) {
    // Con + adelante es un número de otro país (turistas): va tal cual.
    if (/^\s*\+/.test(tel || '')) return String(tel).replace(/\D/g, '');
    let n = String(tel || '').replace(/\D/g, '');
    if (!n) return '';
    n = n.replace(/^0/, '');
    if (!n.startsWith('54')) n = '549' + (n.length === 12 ? n.replace(/^(\d{2,4})15/, '$1') : n);
    return n;
  }
  function waListo(p) {
    const n = waNum(p.tel);
    if (!n) return '';
    const s = saldo(p), shop = D.S.cfg.nombre || '';
    const loc = { pt: 'pt-BR', en: 'en-GB' }[p.idioma] || 'es-AR';
    const cuando = fromKey(p.entrega).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' }) + (p.hora ? ` ${p.hora}` : '');
    const M = {
      es: { ped: `Hola ${p.cliente}! Tu pedido ya está listo: ${p.detalle}.`, res: `Hola ${p.cliente}! Tu reserva está confirmada: ${p.detalle}, ${cuando}.`, debe: ` Te queda por pagar ${money(s)}.`, ok: ' Ya está todo pago.', fin: '¡Gracias!' },
      pt: { ped: `Olá ${p.cliente}! Seu pedido está pronto: ${p.detalle}.`, res: `Olá ${p.cliente}! Sua reserva está confirmada: ${p.detalle}, ${cuando}.`, debe: ` Falta pagar ${money(s)} (pesos argentinos).`, ok: ' Está tudo pago.', fin: 'Obrigado!' },
      en: { ped: `Hi ${p.cliente}! Your order is ready: ${p.detalle}.`, res: `Hi ${p.cliente}! Your booking is confirmed: ${p.detalle}, ${cuando}.`, debe: ` Balance due: ${money(s)} (Argentine pesos).`, ok: ' Fully paid.', fin: 'Thank you!' },
    }[p.idioma || 'es'];
    const txt = `${p.tipo === 'reserva' ? M.res : M.ped}${s > 0 ? M.debe : M.ok} ${M.fin} ${shop}`.trim();
    return `https://wa.me/${n}?text=${encodeURIComponent(txt)}`;
  }

  // Cada cobro de un pedido es una venta en la caja, con la nota del pedido.
  function cobrar(p, monto, medio, que) {
    if (!(monto > 0)) return;
    D.S.movs.push({ id: uid(), tipo: 'venta', medio, monto, fecha: new Date().toISOString(), clienteId: '', nota: `${que}: ${p.cliente}`.slice(0, 80), pedidoId: p.id });
    p.cobrado = (p.cobrado || 0) + monto;
  }

  // ---------- Vista ----------
  function renderPedidos() {
    const hoy = hoyKey(), ps = lista();
    const pend = ps.filter(abierto);
    const atras = pend.filter((p) => p.entrega < hoy);
    const semana = dayKey(addDays(new Date(), 7));
    const ini = dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const senasMes = D.S.movs.filter((m) => m.pedidoId && dayKey(m.fecha) >= ini).reduce((a, m) => a + m.monto, 0);
    $('#pdKpis').innerHTML =
      kpi('Por cobrar', money(pend.reduce((a, p) => a + saldo(p), 0)), `${pend.length} ${pend.length === 1 ? 'pedido abierto' : 'pedidos abiertos'}`, true) +
      kpi('Para entregar hoy', String(pend.filter((p) => p.entrega === hoy).length), atras.length ? `<span class="down">${atras.length} atrasado${atras.length === 1 ? '' : 's'}</span>` : 'al día') +
      kpi('Esta semana', String(pend.filter((p) => p.entrega <= semana).length), 'pedidos para entregar') +
      kpi('Cobrado este mes', money(senasMes), 'señas y saldos');
    // Ganancia: solo de los pedidos entregados este mes que tienen el costo cargado
    const conCosto = ps.filter((p) => p.estado === 'entregado' && p.costo > 0 && dayKey(p.entregado || p.entrega) >= ini);
    if (conCosto.length) $('#pdKpis').innerHTML += kpi('Ganaste este mes', money(conCosto.reduce((a, p) => a + ganancia(p), 0)), `en ${conCosto.length} ${conCosto.length === 1 ? 'pedido entregado' : 'pedidos entregados'} con costo`);

    const f = $('#pdFiltro').value, q = $('#pdBuscar').value.trim().toLowerCase();
    let l = f === 'pend' ? pend : f === 'entr' ? ps.filter((p) => p.estado === 'entregado') : f === 'canc' ? ps.filter((p) => p.estado === 'cancelado') : ps.slice();
    if (q) l = l.filter((p) => (p.cliente + ' ' + p.detalle).toLowerCase().includes(q));
    l.sort((a, b) => (f === 'entr' || f === 'canc' ? b.entrega.localeCompare(a.entrega) : a.entrega.localeCompare(b.entrega)));
    $('#pdLista').innerHTML = l.length ? l.map((p) => item(p, hoy)).join('')
      : vacio(ps.length ? 'No hay pedidos con ese filtro.' : 'Anotá acá cada pedido que te hacen por WhatsApp o Instagram: quién, qué, la seña y para cuándo.');
  }

  function item(p, hoy) {
    const cancelado = p.estado === 'cancelado', listo = p.estado === 'listo';
    const entregado = p.estado === 'entregado' || cancelado, s = saldo(p), g = ganancia(p);
    const tag = cancelado ? ['gasto', 'Cancelado'] : p.estado === 'entregado' ? ['venta', 'Entregado'] : p.entrega < hoy ? ['gasto', listo ? 'Listo, atrasado' : 'Atrasado'] : listo ? ['venta', 'Listo'] : p.entrega === hoy ? ['cobro', 'Hoy'] : ['cobro', 'Pendiente'];
    const plata = cancelado ? `cancelado, cobraste ${money(cobradoDe(p))}` : !entregado && s > 0 ? `resta ${money(s)}` : s > 0 ? `debe ${money(s)}` : 'pagado';
    const det = [fechaCorta(p.entrega) + (p.hora ? ` ${p.hora}` : ''), p.tipo === 'reserva' ? 'Reserva' : '', p.detalle, plata, g != null && !cancelado ? `ganás ${money(g)}` : ''].filter(Boolean).map(esc).join(' · ');
    const wa = !entregado ? waListo(p) : '';
    const marcar = !entregado && !listo && p.tipo !== 'reserva';
    return `<li><button class="mov" type="button" data-pd="${p.id}">
        <span class="tag ${tag[0]}">${tag[1]}</span>
        <span class="desc"><b>${esc(p.cliente)}</b><small>${det}</small></span>
        <span class="amt">${money(p.total)}</span>
      </button>
      ${entregado ? '' : `<div class="crow tight" style="justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:2px 0 12px">
        ${wa ? `<a class="btn sm" href="${wa}" target="_blank" rel="noopener"${marcar ? ` data-pdlisto="${p.id}"` : ''}>${p.tipo === 'reserva' ? 'Confirmar por WhatsApp' : listo ? 'Avisar de nuevo' : 'Avisar que está listo'}</a>` : marcar ? `<button class="btn sm" type="button" data-pdlisto="${p.id}">Marcar listo</button>` : ''}
        <button class="btn sm main" type="button" data-pdentregar="${p.id}">${p.tipo === 'reserva' ? 'Cumplida' : 'Entregar'}${s > 0 ? ' y cobrar' : ''}</button></div>`}</li>`;
  }

  // ---------- Formulario ----------
  let edit = null, medio = 'efectivo', tipo = 'pedido';
  function segTipo() {
    $('#pdTipo').innerHTML = [['pedido', 'Pedido'], ['reserva', 'Reserva']].map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === tipo}" data-pdtipo="${k}">${t}</button>`).join('');
    $('#pdFechaLbl').textContent = tipo === 'reserva' ? 'Fecha de la reserva' : 'Fecha de entrega';
    $('#formPedido').detalle.placeholder = tipo === 'reserva' ? 'Ej. 2 bicis día completo, o cabaña 3 noches' : 'Ej. torta de chocolate para 20, con nombre';
  }
  function segMedio(id, val, attr) {
    $(id).innerHTML = MEDIOS_PD.map((k) => `<button type="button" role="radio" aria-checked="${k === val}" ${attr}="${k}">${D.MEDIOS[k]}</button>`).join('');
  }
  function abrir(id) {
    edit = id ? ped(id) : null;
    const f = $('#formPedido'); f.reset();
    $('#pdT').textContent = edit ? 'Editar pedido' : 'Nuevo pedido';
    $('#pdBorrar').hidden = !edit;
    $('#pdCancelado').hidden = !edit;
    $('#pdCancelado').textContent = edit?.estado === 'cancelado' ? 'Reabrir' : 'Se canceló';
    $('#dlClisPd').innerHTML = [...new Set([...D.S.clientes.map((c) => c.nombre), ...lista().map((p) => p.cliente)])].sort()
      .map((n) => `<option value="${esc(n)}"></option>`).join('');
    medio = 'efectivo'; tipo = edit?.tipo || 'pedido';
    f.idioma.value = edit?.idioma || 'es'; f.hora.value = edit?.hora || '';
    if (edit) {
      f.cliente.value = edit.cliente; f.tel.value = edit.tel || ''; f.detalle.value = edit.detalle;
      f.total.value = String(edit.total).replace('.', ','); f.entrega.value = edit.entrega;
      f.costo.value = edit.costo > 0 ? String(edit.costo).replace('.', ',') : '';
      f.sena.value = ''; f.sena.placeholder = 'Sumar otro pago';
      $('#pdInfo').innerHTML = `Ya cobraste ${money(cobradoDe(edit))}. Si te pagó algo más, ponelo en Seña.`;
    } else {
      f.entrega.value = dayKey(addDays(new Date(), 2));
      f.sena.placeholder = '0';
      $('#pdInfo').textContent = 'La seña entra a la caja como venta del día.';
    }
    segMedio('#pdMedio', medio, 'data-pdmedio');
    segTipo();
    $('#dlgPedido').showModal();
    setTimeout(() => f.cliente.focus(), 30);
  }
  function guardar(e) {
    e.preventDefault();
    const f = $('#formPedido');
    const total = num(f.total.value), sena = f.sena.value.trim() ? num(f.sena.value) : 0;
    const costo = f.costo.value.trim() ? num(f.costo.value) : 0;
    if (!(costo >= 0)) { toast('Lo que te cuesta no es un número.'); return; }
    if (!(total > 0)) { toast('Poné el total del pedido.'); return; }
    if (!(sena >= 0)) { toast('La seña no es un número.'); return; }
    if (!f.entrega.value) { toast('Elegí la fecha de entrega.'); return; }
    const p = edit || { id: uid(), creado: new Date().toISOString(), estado: 'pendiente', cobrado: 0 };
    Object.assign(p, { cliente: f.cliente.value.trim(), tel: f.tel.value.trim(), detalle: f.detalle.value.trim(), total, costo, entrega: f.entrega.value, tipo, hora: f.hora.value, idioma: f.idioma.value });
    if (sena > 0) cobrar(p, sena, medio, edit ? 'Pago pedido' : 'Seña');
    if (!edit) lista().push(p);
    D.save();
    $('#dlgPedido').close();
    toast(edit ? 'Guardado.' : `${tipo === 'reserva' ? 'Reserva' : 'Pedido'} de ${p.cliente} anotado${sena > 0 ? `, seña de ${money(sena)} en la caja` : ''}.`);
    D.render();
  }
  async function borrar() {
    if (!edit) return;
    if (!(await confirmar(`Se borra el pedido de ${edit.cliente}. Lo que ya cobraste queda en la caja.`))) return;
    D.S.pedidos = lista().filter((p) => p.id !== edit.id);
    D.save();
    $('#dlgPedido').close();
    toast('Pedido borrado.');
    D.render();
  }

  // Cancelado: lo cobrado queda en la caja (la seña, si no se devuelve, es plata tuya).
  async function cancelar() {
    if (!edit) return;
    if (edit.estado === 'cancelado') {
      edit.estado = 'pendiente'; delete edit.cancelado;
      D.save(); $('#dlgPedido').close(); toast(`El pedido de ${edit.cliente} vuelve a estar abierto.`); D.render(); return;
    }
    const c = cobradoDe(edit);
    if (!(await confirmar(`El pedido de ${edit.cliente} queda como cancelado.${c > 0 ? ` Los ${money(c)} que cobraste quedan en la caja. Si le devolvés la seña, anotala como gasto.` : ''}`))) return;
    edit.estado = 'cancelado'; edit.cancelado = new Date().toISOString();
    D.save(); $('#dlgPedido').close(); toast('Pedido cancelado.'); D.render();
  }
  function marcarListo(id, desdeLink) {
    const p = ped(id);
    if (!p || !abierto(p) || p.estado === 'listo') return;
    p.estado = 'listo'; p.listo = new Date().toISOString();
    D.save();
    // Desde el link de WhatsApp: se redibuja después, para no cortar la apertura del chat
    if (desdeLink) setTimeout(() => D.render(), 400); else D.render();
  }

  // ---------- Entrega ----------
  let entPd = null, entMedio = 'efectivo';
  function abrirEntrega(id) {
    entPd = ped(id); if (!entPd) return;
    const s = saldo(entPd), f = $('#formEntrega'); f.reset();
    $('#enInfo').innerHTML = `<b>${esc(entPd.cliente)}</b>: ${esc(entPd.detalle)}.<br>Total ${money(entPd.total)}, ya pagó ${money(cobradoDe(entPd))}.`;
    f.monto.value = s > 0 ? String(Math.round(s * 100) / 100).replace('.', ',') : '';
    entMedio = 'efectivo';
    segMedio('#enMedio', entMedio, 'data-enmedio');
    $('#dlgEntrega').showModal();
  }
  function guardarEntrega(e) {
    e.preventDefault();
    const m = $('#formEntrega').monto.value.trim() ? num($('#formEntrega').monto.value) : 0;
    if (!(m >= 0)) { toast('El monto no es un número.'); return; }
    cobrar(entPd, m, entMedio, 'Saldo pedido');
    entPd.estado = 'entregado';
    entPd.entregado = new Date().toISOString();
    D.save();
    $('#dlgEntrega').close();
    const s = saldo(entPd);
    toast(s > 0 ? `Entregado. ${entPd.cliente} todavía debe ${money(s)}.` : `Entregado y cobrado. ¡Bien!`);
    D.render();
  }

  // ---------- Alertas en Inicio ----------
  HOOKS.alertas.push((al) => {
    const hoy = hoyKey(), pend = lista().filter(abierto);
    const atras = pend.filter((p) => p.entrega < hoy), hoyL = pend.filter((p) => p.entrega === hoy);
    if (atras.length) al.push(['bad', `${atras.length} ${atras.length === 1 ? 'pedido atrasado' : 'pedidos atrasados'}: ${atras.slice(0, 3).map((p) => esc(p.cliente)).join(', ')}. <a href="#pedidos">Ver pedidos</a>`]);
    if (hoyL.length) al.push(['', `Hoy entregás ${hoyL.length} ${hoyL.length === 1 ? 'pedido' : 'pedidos'}. <a href="#pedidos">Ver pedidos</a>`]);
  });

  // ---------- Registro y eventos ----------
  Object.assign(RENDER, { pedidos: renderPedidos });
  Object.assign(TITULOS, { pedidos: 'Pedidos' });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.dataset.pd) { abrir(t.dataset.pd); return; }
    if (t.dataset.pdlisto) { const esLink = t.tagName === 'A'; marcarListo(t.dataset.pdlisto, esLink); if (!esLink) toast('Marcado como listo.'); return; }
    if (t.dataset.pdentregar) { abrirEntrega(t.dataset.pdentregar); return; }
    if (t.dataset.pdtipo) { tipo = t.dataset.pdtipo; segTipo(); return; }
    if (t.dataset.pdmedio) { medio = t.dataset.pdmedio; segMedio('#pdMedio', medio, 'data-pdmedio'); return; }
    if (t.dataset.enmedio) { entMedio = t.dataset.enmedio; segMedio('#enMedio', entMedio, 'data-enmedio'); return; }
    if (t.dataset.action === 'pd-nuevo') abrir();
    else if (t.dataset.action === 'pd-borrar') borrar();
    else if (t.dataset.action === 'pd-cancelado') cancelar();
  });
  $('#formPedido').addEventListener('submit', guardar);
  $('#formEntrega').addEventListener('submit', guardarEntrega);
  $('#pdBuscar').addEventListener('input', () => D.vista() === 'pedidos' && renderPedidos());
  $('#pdFiltro').addEventListener('change', renderPedidos);
  if (location.hash === '#pedidos') D.route();
})();
