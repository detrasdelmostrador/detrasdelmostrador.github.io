/* Detrás del Mostrador · Módulo Turista
   Para comercios que atienden extranjeros: cobro en dólares, reales o euros con el cambio del día,
   y una carta de precios en español, portugués e inglés que el turista abre con un QR.
   Se engancha en app.js a través de window.DDM. Todo queda en el teléfono. */
(() => {
  'use strict';
  const D = window.DDM;
  if (!D) return;
  const { $, $$, esc, money, uid, toast, kpi, dayKey, hoyKey, parseMonto, HOOKS, RENDER, TITULOS } = D;

  const MON = { usd: { s: 'US$', n: 'Dólares' }, brl: { s: 'R$', n: 'Reales' }, eur: { s: '€', n: 'Euros' } };
  const num = (v) => { const n = parseMonto(v); return Number.isFinite(n) ? n : NaN; };
  const cfg = () => (D.S.cfg.cambio || (D.S.cfg.cambio = { usd: 0, brl: 0, eur: 0, fecha: '' }));
  const ext = (n, m) => `${MON[m].s} ${n.toLocaleString('es-AR', { minimumFractionDigits: n < 100 ? 2 : 0, maximumFractionDigits: n < 100 ? 2 : 0 })}`;
  const viejo = () => cfg().fecha && cfg().fecha < hoyKey();

  // ---------- Vista ----------
  function renderTuristas() {
    const c = cfg();
    const f = $('#formCambio');
    if (document.activeElement?.form !== f) {
      for (const m of Object.keys(MON)) f[m].value = c[m] ? String(c[m]).replace('.', ',') : '';
    }
    $('#tuCambioInfo').innerHTML = c.fecha
      ? (viejo() ? `<span class="down">Cargado el ${D.fromKey(c.fecha).toLocaleDateString('es-AR')}. Actualizalo con el de hoy.</span>` : 'Actualizado hoy.')
      : 'Cargá a cuánto tomás cada moneda (pesos por 1 dólar, 1 real, 1 euro).';

    const ini = dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const movs = D.S.movs.filter((m) => m.moneda && dayKey(m.fecha) >= ini);
    const tot = {}; let pesos = 0;
    for (const m of movs) { tot[m.moneda] = (tot[m.moneda] || 0) + m.montoMoneda; pesos += m.monto; }
    $('#tuKpis').innerHTML =
      kpi('Ventas a turistas este mes', money(pesos), `${movs.length} ${movs.length === 1 ? 'cobro' : 'cobros'} en otra moneda`, true) +
      Object.keys(MON).map((m) => kpi(`En ${MON[m].n.toLowerCase()}`, tot[m] ? ext(tot[m], m) : '—', c[m] ? `cambio ${money(c[m])}` : 'sin cambio cargado')).join('');
    calcular();
    pintarCarta();
  }

  function guardarCambio(e) {
    e.preventDefault();
    const f = $('#formCambio'), c = cfg();
    for (const m of Object.keys(MON)) { const n = num(f[m].value); c[m] = n > 0 ? n : 0; }
    c.fecha = hoyKey();
    D.save();
    toast('Cambio del día guardado.');
    renderTuristas();
  }

  // ---------- Cobrar en otra moneda ----------
  let tuMon = 'usd';
  function segMon() {
    $('#tuMon').innerHTML = Object.keys(MON).map((m) => `<button type="button" role="radio" aria-checked="${m === tuMon}" data-tumon="${m}">${MON[m].s}</button>`).join('');
  }
  function calcular() {
    const c = cfg(), f = $('#formCobroExt');
    const total = num(f.total.value), pago = num(f.pago.value), r = c[tuMon];
    const eq = total > 0 ? Object.keys(MON).filter((m) => c[m] > 0).map((m) => `<b>${ext(total / c[m], m)}</b>`).join(' · ') : '';
    let txt = eq ? `En otra moneda: ${eq}.` : 'Poné el total en pesos y te digo cuánto es en dólares, reales y euros.';
    if (total > 0 && pago > 0) {
      if (!r) txt += `<br><span class="down">Falta el cambio de ${MON[tuMon].n.toLowerCase()} arriba.</span>`;
      else {
        const dif = pago * r - total;
        txt += dif >= 0
          ? `<br>Te da ${ext(pago, tuMon)} = ${money(pago * r)}. <b>Vuelto: ${money(dif)}</b>${dif > 0 ? ` (o ${ext(dif / r, tuMon)})` : ''}.`
          : `<br><span class="down">Faltan ${money(-dif)} (${ext(-dif / r, tuMon)}).</span>`;
      }
    }
    $('#tuCalc').innerHTML = txt;
  }
  function guardarCobro(e) {
    e.preventDefault();
    const f = $('#formCobroExt'), total = num(f.total.value), pago = num(f.pago.value), r = cfg()[tuMon];
    if (!(total > 0)) { toast('Poné el total en pesos.'); return; }
    if (!(pago > 0)) { toast(`Poné cuántos ${MON[tuMon].n.toLowerCase()} te dio.`); return; }
    if (!r) { toast('Primero cargá el cambio del día.'); return; }
    if (pago * r < total - 0.5) { toast('No alcanza para el total.'); return; }
    const vuelto = pago * r - total;
    // medio "divisa": la caja en pesos no suma estos billetes y sí descuenta el vuelto que diste en pesos
    D.S.movs.push({ id: uid(), tipo: 'venta', medio: 'divisa', monto: total, fecha: new Date().toISOString(), clienteId: '',
      nota: `Turista: ${ext(pago, tuMon)} a ${money(r)}${f.nota.value.trim() ? ' · ' + f.nota.value.trim() : ''}`.slice(0, 80),
      moneda: tuMon, montoMoneda: pago, cambio: r, vueltoPesos: vuelto > 0.5 ? Math.round(vuelto) : 0 });
    D.save();
    toast(`Venta de ${money(total)} guardada${vuelto > 0.5 ? `. Vuelto ${money(vuelto)}` : ''}.`);
    f.reset();
    renderTuristas();
  }

  // ---------- Carta para turistas ----------
  const enCarta = () => D.S.productos.filter((p) => p.carta && p.precio > 0);
  function pintarCarta() {
    const q = ($('#tuBuscar').value || '').trim().toLowerCase();
    let ps = D.S.productos.filter((p) => p.precio > 0);
    if (q) ps = ps.filter((p) => p.nombre.toLowerCase().includes(q) || (p.categoria || '').toLowerCase().includes(q));
    ps.sort((a, b) => (b.carta ? 1 : 0) - (a.carta ? 1 : 0) || a.nombre.localeCompare(b.nombre, 'es'));
    const n = enCarta().length;
    $('#tuCartaN').textContent = n ? `${n} ${n === 1 ? 'producto' : 'productos'} en la carta.` : 'Marcá los productos que querés mostrar.';
    $('#tuCarta').innerHTML = ps.length ? ps.slice(0, 60).map((p) => `<li class="tu-item${p.carta ? ' on' : ''}">
        <label class="tu-chk"><input type="checkbox" data-tucarta="${p.id}"${p.carta ? ' checked' : ''}> <b>${esc(p.nombre)}</b> <span class="opt">${money(p.precio)}${p.unidad === 'kg' ? '/kg' : ''}</span></label>
        ${p.carta ? `<div class="grid2 tu-tr"><input data-tutr="en" data-id="${p.id}" value="${esc(p.nombreEn || '')}" placeholder="En inglés" aria-label="Nombre en inglés" maxlength="60" autocomplete="off">
        <input data-tutr="pt" data-id="${p.id}" value="${esc(p.nombrePt || '')}" placeholder="En portugués" aria-label="Nombre en portugués" maxlength="60" autocomplete="off"></div>` : ''}</li>`).join('')
      : '<li class="empty">Cargá productos con precio en Stock para armar la carta.</li>';
  }

  const b64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function linkCarta() {
    const c = cfg(), ps = enCarta();
    if (!ps.length) { toast('Marcá al menos un producto para la carta.'); return ''; }
    const data = { v: 1, n: D.S.cfg.nombre || '', d: hoyKey(), r: { usd: c.usd || 0, brl: c.brl || 0, eur: c.eur || 0 },
      i: ps.map((p) => [p.nombre, p.nombreEn || '', p.nombrePt || '', p.precio, p.unidad === 'kg' ? 'kg' : '', p.categoria || '']) };
    const raw = new TextEncoder().encode(JSON.stringify(data));
    let hash = 'j' + b64(raw);
    if (window.CompressionStream) {
      try {
        const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
        hash = 'z' + b64(z);
      } catch (e) { /* sin compresión */ }
    }
    return new URL('carta.html#' + hash, location.href).href;
  }

  let qrLib = null;
  function cargarQR() {
    if (qrLib) return qrLib;
    qrLib = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
      s.onload = () => ok(window.QRCode); s.onerror = () => { qrLib = null; mal(new Error('Para el QR hace falta internet la primera vez.')); };
      document.head.appendChild(s);
    });
    return qrLib;
  }
  async function mostrarQR() {
    if (!cfg().usd && !cfg().brl) toast('Ojo: sin cambio cargado, la carta muestra solo pesos.');
    const url = await linkCarta(); if (!url) return;
    $('#qrLink').href = url;
    $('#qrBox').innerHTML = '';
    $('#qrAviso').textContent = url.length > 2300 ? 'La carta es larga: si el QR no se lee bien, sacá algunos productos.' : 'Imprimilo y pegalo en el mostrador o la vidriera. Si cambian los precios o el cambio, imprimí uno nuevo.';
    $('#dlgQR').showModal();
    try {
      const QR = await cargarQR();
      new QR($('#qrBox'), { text: url, width: 260, height: 260, correctLevel: QR.CorrectLevel.L });
    } catch (e) { $('#qrBox').innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
  }
  async function compartirCarta() {
    const url = await linkCarta(); if (!url) return;
    const txt = `${D.S.cfg.nombre || 'Prices'} · Price list / Lista de preços`;
    if (navigator.share) { try { await navigator.share({ title: txt, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    window.open('https://wa.me/?text=' + encodeURIComponent(txt + '\n' + url), '_blank', 'noopener');
  }

  // ---------- Registro y eventos ----------
  Object.assign(RENDER, { turistas: renderTuristas });
  Object.assign(TITULOS, { turistas: 'Turistas' });
  HOOKS.alertas.push((al) => {
    if (cfg().fecha && viejo() && D.S.movs.some((m) => m.moneda)) al.push(['', 'Actualizá el cambio del día en <a href="#turistas">Turistas</a> antes de cobrar en dólares o reales.']);
  });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a, input[type="checkbox"]');
    if (!t) return;
    if (t.dataset.tumon) { tuMon = t.dataset.tumon; segMon(); calcular(); return; }
    if (t.dataset.tucarta) { const p = D.S.productos.find((x) => x.id === t.dataset.tucarta); if (p) { p.carta = t.checked; D.save(); pintarCarta(); } return; }
    if (t.dataset.action === 'tu-qr') mostrarQR();
    else if (t.dataset.action === 'tu-compartir') compartirCarta();
    else if (t.dataset.action === 'tu-ver') linkCarta().then((u) => u && window.open(u, '_blank', 'noopener'));
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.dataset || !t.dataset.tutr) return;
    const p = D.S.productos.find((x) => x.id === t.dataset.id); if (!p) return;
    p[t.dataset.tutr === 'en' ? 'nombreEn' : 'nombrePt'] = t.value.trim();
    D.save();
  });
  $('#formCambio').addEventListener('submit', guardarCambio);
  $('#formCobroExt').addEventListener('submit', guardarCobro);
  $('#formCobroExt').addEventListener('input', calcular);
  $('#tuBuscar').addEventListener('input', pintarCarta);
  segMon();
  if (location.hash === '#turistas') D.route();
})();
