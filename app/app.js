/* Detrás del Mostrador · app de gestión
   Todo funciona en el navegador. Los datos se guardan en IndexedDB (almacen.js), sin el límite de
   5 MB de localStorage; localStorage queda como copia rápida mientras entre. */
(() => {
  'use strict';

  // ---------- Datos ----------
  const KEY = 'ddm-gestion-v1';
  const CATS = ['Mercadería', 'Alquiler', 'Luz y gas', 'Sueldos', 'Impuestos', 'Otros'];
  const TIPOS = {
    venta:   { label: 'Venta',   signo: 1,  medios: ['efectivo', 'transferencia', 'debito', 'credito', 'fiado'] },
    gasto:   { label: 'Gasto',   signo: -1, medios: ['efectivo', 'transferencia', 'debito', 'credito'] },
    cobro:   { label: 'Cobro',   signo: 1,  medios: ['efectivo', 'transferencia'] },
    retiro:  { label: 'Retiro',  signo: -1, medios: ['efectivo'] },
    ingreso: { label: 'Ingreso', signo: 1,  medios: ['efectivo'] },
  };
  const MEDIOS = { efectivo: 'Efectivo', transferencia: 'Transferencia', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado', divisa: 'Dólares, reales o euros' };

  const blank = () => ({ cfg: { nombre: '', cats: CATS.slice() }, movs: [], clientes: [], cajas: {}, productos: [], proveedores: [], compras: [], stock: [] });
  // ¿Hay algo cargado? (cualquier lista, no solo ventas)
  const tieneDatos = (x) => !!x && ['movs', 'clientes', 'productos', 'proveedores', 'compras', 'stock', 'pedidos', 'turnos', 'servicios']
    .some((k) => Array.isArray(x[k]) && x[k].length);
  // Puntos de enganche para los módulos (stock.js)
  const HOOKS = { alertas: [], demo: [], movAbrir: [], movSegs: [], movGuardar: [], after: {} };
  // ---------- Dónde se guardan los datos ----------
  const KTS = 'ddm-guardado-ts', KIDB = 'ddm-en-idb';
  const ALM = window.DDMAlmacen || null;
  let listo = !ALM;            // hasta leer IndexedDB no se guarda nada (para no pisar datos con un estado vacío)
  let almFallo = false, usoPct = null;
  let cargadoOk; const cargado = new Promise((r) => { cargadoOk = r; });
  const normalizar = (d) => { const b = blank(); return Object.assign(b, d, { cfg: Object.assign(b.cfg, d && d.cfg) }); };
  let S = load();

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* sin almacenamiento */ }
    if (!raw) return blank();
    try {
      const d = JSON.parse(raw);
      const b = blank();
      return Object.assign(b, d, { cfg: Object.assign(b.cfg, d && d.cfg) });
    } catch (e) {
      // Datos dañados: los guardamos aparte antes de arrancar en blanco, para poder recuperarlos.
      try { localStorage.setItem(KEY + '-danado-' + Date.now(), raw); } catch (e2) {}
      setTimeout(() => toast('No pudimos leer tus datos. Guardamos una copia aparte: escribinos antes de cargar nada.'), 800);
      return blank();
    }
  }
  const AVISO_NO_GUARDA = '¡Ojo! No se pudo guardar en este celular. No cierres la app: bajá una copia desde Ajustes y escribinos.';
  function save() {
    if (!listo) { if (!almFallo) cargado.then(() => { if (listo) save(); }); else toast(AVISO_NO_GUARDA); return; } // todavía abriendo los datos: se guarda apenas termine
    S._ts = Date.now();
    let json;
    try { json = JSON.stringify(S); } catch (e) { toast(AVISO_NO_GUARDA); return; }
    // 1) copia rápida en localStorage, si entra
    let enLS = false;
    try { localStorage.setItem(KEY, json); enLS = true; } catch (e) { /* lleno: queda solo en IndexedDB */ }
    try { if (enLS) localStorage.removeItem(KIDB); else { localStorage.removeItem(KEY); localStorage.setItem(KIDB, '1'); } } catch (e) {}
    // 2) copia principal en IndexedDB (sin límite práctico)
    if (ALM && !almFallo) {
      const ts = S._ts;
      ALM.set(KEY, json).then(() => { try { localStorage.setItem(KTS, String(ts)); } catch (e) {} })
        .catch(() => { almFallo = true; if (!enLS) toast(AVISO_NO_GUARDA); render(); });
    } else if (!enLS) toast(AVISO_NO_GUARDA);
    window.dispatchEvent(new Event('ddm-guardado'));
  }
  // Arranque: leer IndexedDB y quedarse con la copia más nueva (la primera vez, pasa los datos de localStorage a IndexedDB)
  function abrirDatos() {
    if (!ALM) { cargadoOk(); return; }
    let enIDB = false;
    try { enIDB = localStorage.getItem(KIDB) === '1'; } catch (e) { enIDB = true; }
    if (enIDB) document.documentElement.classList.add('abriendo-datos');
    ALM.get(KEY).then((json) => {
      let d = null;
      if (json) { try { d = JSON.parse(json); } catch (e) { try { ALM.set(KEY + '-danado-' + Date.now(), json); } catch (e2) {} } }
      if (d && (d._ts || 0) >= (S._ts || 0)) S = normalizar(d);
      listo = true;
      if (!d || (S._ts || 0) > (d._ts || 0)) { if (tieneDatos(S) || S.cfg.nombre) save(); } // migrar lo que estaba en localStorage
    }).catch(() => {
      almFallo = true;
      if (enIDB) {
        // Los datos están en IndexedDB y no abre: no arrancamos en blanco (se pisarían). Pedimos reabrir.
        document.documentElement.classList.add('datos-error');
        return;
      }
      listo = true;
    }).finally(() => {
      document.documentElement.classList.remove('abriendo-datos');
      cargadoOk();
      if (listo) render();
    });
    if (ALM.uso) ALM.uso().then((u) => { if (u && u.total) { usoPct = u.usado / u.total; render(); } });
  }
  function reemplazar(estado) { S = normalizar(estado); save(); render(); }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- Utilidades ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
  const money = (n) => (n < 0 ? '−$ ' : '$ ') + nf.format(Math.abs(Math.round(n)));
  const short = (n) => {
    const a = Math.abs(n);
    if (a >= 1e6) return '$' + (n / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'k';
    return '$' + Math.round(n);
  };
  const pct = (n) => (n > 0 ? '+' : '') + Math.round(n * 100) + '%';
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const hoyKey = () => dayKey(new Date());
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const fechaLarga = (d) => new Date(d).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  const hora = (d) => new Date(d).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const localInput = (d) => { d = new Date(d); return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  function parseMonto(v) {
    let s = String(v || '').replace(/[\s$]/g, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
    return Number(s);
  }

  // Cantidades (kilos, litros, unidades): "0.250" o "0,250" es un cuarto kilo, no 250.
  function parseCant(v) {
    const s = String(v || '').replace(/[\s$]/g, '');
    if (!s) return NaN;
    if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.'));
    if ((s.match(/\./g) || []).length > 1) return Number(s.replace(/\./g, ''));
    return Number(s);
  }
  // Redondeo a centavos para saldos (evita que una cuenta pagada quede debiendo $ 0)
  const cent = (n) => Math.round((Number(n) || 0) * 100) / 100;

  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------- Cálculos ----------
  const enRango = (m, desde, hasta) => { const k = dayKey(m.fecha); return k >= desde && k <= hasta; };
  const movsRango = (desde, hasta) => S.movs.filter((m) => enRango(m, desde, hasta));

  function totales(list) {
    const t = { ventas: 0, nVentas: 0, gastos: 0, cobros: 0, retiros: 0, ingresos: 0, fiado: 0, medios: {}, cats: {} };
    for (const m of list) {
      if (m.tipo === 'venta') {
        t.ventas += m.monto; t.nVentas++;
        t.medios[m.medio] = (t.medios[m.medio] || 0) + m.monto;
        if (m.medio === 'fiado') t.fiado += m.monto;
      } else if (m.tipo === 'gasto') {
        t.gastos += m.monto;
        const c = m.categoria || 'Otros';
        t.cats[c] = (t.cats[c] || 0) + m.monto;
      } else if (m.tipo === 'cobro') t.cobros += m.monto;
      else if (m.tipo === 'retiro') t.retiros += m.monto;
      else if (m.tipo === 'ingreso') t.ingresos += m.monto;
    }
    t.resultado = t.ventas - t.gastos;
    t.ticket = t.nVentas ? t.ventas / t.nVentas : 0;
    return t;
  }

  function efectivoDia(k) {
    const c = S.cajas[k] || {};
    let e = Number(c.inicial) || 0;
    for (const m of movsRango(k, k)) {
      // Venta a turista: entran dólares/reales (no pesos) y sale el vuelto en pesos
      if (m.medio === 'divisa') { e -= Number(m.vueltoPesos) || 0; continue; }
      if (m.medio !== 'efectivo') continue;
      e += TIPOS[m.tipo].signo * m.monto;
    }
    return e;
  }

  function saldoCliente(id) {
    let saldo = 0, desde = null;
    const ms = S.movs.filter((m) => m.clienteId === id).sort((a, b) => a.fecha.localeCompare(b.fecha));
    for (const m of ms) {
      if (m.tipo === 'venta' && m.medio === 'fiado') { if (saldo <= 0) desde = m.fecha; saldo = cent(saldo + m.monto); }
      else if (m.tipo === 'cobro') { saldo = cent(saldo - m.monto); if (saldo <= 0) desde = null; }
    }
    const dias = desde ? Math.floor((Date.now() - new Date(desde)) / 864e5) : 0;
    return { saldo, desde, dias, movs: ms };
  }
  const cliente = (id) => S.clientes.find((c) => c.id === id);

  // ---------- Navegación ----------
  let cajaDia = hoyKey();

  function route() {
    const VIEWS = Object.keys(RENDER);
    const v = vista();
    for (const id of VIEWS) $('#v-' + id).hidden = id !== v;
    $$('.tabs a').forEach((a) => (a.dataset.view === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    document.title = `${TITULOS[v]} · Mostrador`;
    render();
  }
  const TITULOS = { inicio: 'Inicio', caja: 'Caja', reportes: 'Reportes', clientes: 'Clientes' };
  const RENDER = {};
  const vista = () => (RENDER[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio');

  function render() {
    $('#shopName').textContent = S.cfg.nombre || 'Mi comercio';
    const v = vista();
    RENDER[v]();
    (HOOKS.after[v] || []).forEach((f) => f());
  }

  // ---------- Piezas comunes ----------
  const kpi = (k, v, d = '', dark = false) =>
    `<div class="kpi${dark ? ' dark' : ''}"><p class="k">${k}</p><div class="v">${v}</div>${d ? `<p class="d">${d}</p>` : ''}</div>`;

  function movItem(m, conFecha = false) {
    const t = TIPOS[m.tipo];
    const c = m.clienteId ? cliente(m.clienteId) : null;
    let titulo = m.nota || (m.tipo === 'gasto' ? m.categoria : c ? c.nombre : t.label);
    if (m.nota && c) titulo = `${c.nombre} · ${m.nota}`;
    const det = [conFecha ? new Date(m.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : null, hora(m.fecha), MEDIOS[m.medio], m.tipo === 'gasto' && m.nota ? m.categoria : null].filter(Boolean).join(' · ');
    return `<li><button class="mov" type="button" data-edit="${m.id}">
      <span class="tag ${m.tipo}">${t.label}</span>
      <span class="desc"><b>${esc(titulo)}</b><small>${esc(det)}</small></span>
      <span class="amt${t.signo < 0 ? ' neg' : ''}">${t.signo < 0 ? '−' : ''}${money(m.monto).replace('$ ', '$ ')}</span>
    </button></li>`;
  }

  const vacio = (txt, demo = false) =>
    `<li class="empty">${txt}${demo ? '<br><button class="btn" type="button" data-action="demo">Probar con datos de ejemplo</button>' : ''}</li>`;

  // ---------- Inicio ----------
  function renderInicio() {
    const hoy = hoyKey();
    $('#hoyFecha').textContent = fechaLarga(new Date());
    const tH = totales(movsRango(hoy, hoy));
    const semAnt = dayKey(addDays(new Date(), -7));
    const ahoraMs = Date.now() - 7 * 864e5; // misma hora, hace una semana
    const tS = totales(movsRango(semAnt, semAnt).filter((m) => new Date(m.fecha).getTime() <= ahoraMs));
    const deuda = S.clientes.reduce((a, c) => a + Math.max(0, saldoCliente(c.id).saldo), 0);
    const deudores = S.clientes.filter((c) => saldoCliente(c.id).saldo > 0).length;

    let dif = '';
    if (tS.ventas > 0) {
      const p = (tH.ventas - tS.ventas) / tS.ventas;
      dif = `<span class="${p >= 0 ? 'up' : 'down'}">${pct(p)}</span> vs. el ${DIAS_L[new Date().getDay()]} pasado a esta hora`;
    } else dif = `${tH.nVentas} ${tH.nVentas === 1 ? 'venta' : 'ventas'}`;

    $('#kpis').innerHTML =
      kpi('Vendiste hoy', money(tH.ventas), dif, true) +
      kpi('Gastaste hoy', money(tH.gastos), tH.ventas ? `Te queda ${money(tH.resultado)}` : '') +
      kpi('Efectivo en caja', money(efectivoDia(hoy)), S.cajas[hoy] ? (S.cajas[hoy].contado != null && S.cajas[hoy].contado !== '' ? 'Caja cerrada' : 'Caja abierta') : 'Sin abrir hoy') +
      kpi('Te deben (fiado)', money(deuda), `${deudores} ${deudores === 1 ? 'cliente' : 'clientes'}`);

    // barras 7 días
    const dias = [...Array(7)].map((_, i) => dayKey(addDays(new Date(), i - 6)));
    const vals = dias.map((k) => totales(movsRango(k, k)).ventas);
    const max = Math.max(...vals, 1);
    $('#bars7').innerHTML = dias.map((k, i) =>
      `<div class="bar${k === hoy ? ' hoy' : ''}" title="${fechaLarga(fromKey(k))}: ${money(vals[i])}">
        <b>${vals[i] ? short(vals[i]) : ''}</b><i style="height:${Math.max(1, (vals[i] / max) * 100)}%"></i><small>${DIAS[fromKey(k).getDay()]}</small></div>`).join('');

    // alertas
    const al = [];
    if (almFallo) al.push(['bad', 'Este navegador no deja guardar en su base de datos. Tus datos van a la memoria chica (unos 5 MB): bajá una copia seguido desde Ajustes y escribinos.']);
    if (usoPct != null && usoPct > 0.7) al.push(['bad', `El espacio del celular para la app está al ${Math.round(usoPct * 100)}%. Liberá espacio en el teléfono (fotos, videos) y bajá una copia desde Ajustes.`]);
    if (almFallo) { const largo = (() => { try { return (localStorage.getItem(KEY) || '').length; } catch (e) { return 0; } })(); if (largo > 3.5e6) al.push(['bad', `La memoria chica del navegador está al ${Math.round(largo / 5e4)}%. Bajá una copia ya desde Ajustes.`]); }
    if (S.cfg.demo) al.push(['bad', 'Estás viendo datos de ejemplo: no se guardan en la nube. Cuando quieras empezar con lo tuyo, andá a Ajustes y tocá “Borrar todo”.']);
    if (!S.cajas[hoy]) al.push(['', 'Todavía no abriste la caja de hoy. Anotá con cuánto efectivo arrancás.']);
    const viejos = S.clientes.map((c) => ({ c, s: saldoCliente(c.id) })).filter((x) => x.s.saldo > 0 && x.s.dias >= 30).sort((a, b) => b.s.dias - a.s.dias);
    if (viejos.length) al.push(['bad', `${viejos.length === 1 ? esc(viejos[0].c.nombre) + ' te debe' : viejos.length + ' clientes te deben'} hace más de 30 días. ${viejos.length === 1 ? money(viejos[0].s.saldo) + '.' : 'Mirá la lista en Clientes.'}`]);
    const pasados = S.clientes.filter((c) => c.limite && saldoCliente(c.id).saldo > c.limite);
    if (pasados.length) al.push(['bad', `${pasados.map((c) => esc(c.nombre)).join(', ')} ${pasados.length === 1 ? 'pasó' : 'pasaron'} su límite de fiado.`]);
    const mes = movsRango(dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), hoy);
    const tM = totales(mes);
    if (tM.ventas > 0 && tM.fiado / tM.ventas > 0.15) al.push(['bad', `Este mes el ${Math.round((tM.fiado / tM.ventas) * 100)}% de lo vendido fue fiado. Es mucha plata en la calle.`]);
    if (tM.ventas > 0 && tM.resultado > 0) al.push(['good', `En lo que va del mes vendiste ${money(tM.ventas)} y gastaste ${money(tM.gastos)}.`]);
    HOOKS.alertas.forEach((f) => f(al));
    if (!S.movs.length) al.push(['', 'Cargá tu primera venta con el botón “+ Venta”. Tarda menos de 10 segundos.']);
    $('#alerts').innerHTML = al.map(([c, t]) => `<li class="${c}">${t}</li>`).join('');

    const ult = S.movs.slice().sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 6);
    $('#ultimos').innerHTML = ult.length ? ult.map((m) => movItem(m, true)).join('') : vacio('Todavía no hay movimientos.', true);
  }

  // ---------- Caja ----------
  function renderCaja() {
    const k = cajaDia;
    $('#cajaDia').value = k;
    const list = movsRango(k, k).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const t = totales(list);
    const c = S.cajas[k] || {};
    const ini = Number(c.inicial) || 0;
    const efVentas = list.filter((m) => m.tipo === 'venta' && m.medio === 'efectivo').reduce((a, m) => a + m.monto, 0);
    const efCobros = list.filter((m) => m.tipo === 'cobro' && m.medio === 'efectivo').reduce((a, m) => a + m.monto, 0);
    const efGastos = list.filter((m) => m.tipo === 'gasto' && m.medio === 'efectivo').reduce((a, m) => a + m.monto, 0);
    const divisas = list.filter((m) => m.medio === 'divisa');
    const vueltos = divisas.reduce((a, m) => a + (Number(m.vueltoPesos) || 0), 0);
    const porMon = {};
    for (const m of divisas) if (m.moneda) porMon[m.moneda] = (porMon[m.moneda] || 0) + (Number(m.montoMoneda) || 0);
    const SIMB = { usd: 'US$', brl: 'R$', eur: '€' };
    const txtMon = Object.entries(porMon).map(([mo, v]) => `${SIMB[mo] || mo.toUpperCase()} ${v.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`).join(' · ');
    const esperado = efectivoDia(k);
    const cerrado = c.contado != null && c.contado !== '';
    const diff = cerrado ? Number(c.contado) - esperado : 0;

    $('#arqueo').innerHTML = `
      <h2>Arqueo de caja</h2>
      <p class="sub">${fechaLarga(fromKey(k))}</p>
      <div class="tr"><span>Efectivo al abrir</span><b>${money(ini)}</b></div>
      <div class="tr"><span>+ Ventas en efectivo</span><b>${money(efVentas)}</b></div>
      <div class="tr"><span>+ Cobros de fiado</span><b>${money(efCobros)}</b></div>
      ${t.ingresos ? `<div class="tr"><span>+ Ingresos</span><b>${money(t.ingresos)}</b></div>` : ''}
      <div class="tr"><span>− Gastos en efectivo</span><b>${money(efGastos)}</b></div>
      ${t.retiros ? `<div class="tr"><span>− Retiros</span><b>${money(t.retiros)}</b></div>` : ''}
      ${vueltos ? `<div class="tr"><span>− Vuelto en pesos a turistas</span><b>${money(vueltos)}</b></div>` : ''}
      <hr class="dash">
      <div class="tr big"><span>Debería haber</span><b>${money(esperado)}</b></div>
      ${txtMon ? `<div class="tr"><span>Además, en divisas</span><b>${txtMon}</b></div>` : ''}
      ${cerrado ? `<div class="tr"><span>Contaste</span><b>${money(Number(c.contado))}</b></div>
        <p class="estado ${Math.abs(diff) < 1 ? 'up' : 'down'}">${Math.abs(diff) < 1 ? 'La caja cierra justo.' : diff > 0 ? `Sobran ${money(diff)}.` : `Faltan ${money(-diff)}.`}</p>` : ''}
      <hr class="dash">
      <div class="tr"><span>Ventas del día (${t.nVentas})</span><b>${money(t.ventas)}</b></div>
      ${Object.entries(t.medios).filter(([m]) => m !== 'efectivo').map(([m, v]) => `<div class="tr"><span>&nbsp;· ${MEDIOS[m]}</span><b>${money(v)}</b></div>`).join('')}
      <div class="tr"><span>Gastos del día</span><b>${money(t.gastos)}</b></div>
      <button class="btn${!S.cajas[k] || !cerrado ? ' main' : ''}" type="button" data-action="cierre">${!S.cajas[k] ? 'Abrir caja' : cerrado ? 'Corregir arqueo' : 'Cerrar caja'}</button>`;

    const f = $('#filtroTipo').value;
    const fl = f ? list.filter((m) => m.tipo === f) : list;
    $('#movsDia').innerHTML = fl.length ? fl.map((m) => movItem(m)).join('') : vacio(list.length ? 'No hay movimientos de ese tipo.' : 'No hay movimientos este día.', !S.movs.length);
  }

  // ---------- Reportes ----------
  function rangoPeriodo(p) {
    const h = new Date();
    if (p === '7') return [dayKey(addDays(h, -6)), dayKey(h)];
    if (p === '30') return [dayKey(addDays(h, -29)), dayKey(h)];
    if (p === 'mesant') {
      const a = new Date(h.getFullYear(), h.getMonth() - 1, 1);
      return [dayKey(a), dayKey(new Date(h.getFullYear(), h.getMonth(), 0))];
    }
    return [dayKey(new Date(h.getFullYear(), h.getMonth(), 1)), dayKey(h)];
  }

  function renderReportes() {
    const [d, h] = rangoPeriodo($('#periodo').value);
    const list = movsRango(d, h);
    const t = totales(list);
    const nd = Math.round((fromKey(h) - fromKey(d)) / 864e5) + 1;
    const tP = totales(movsRango(dayKey(addDays(fromKey(d), -nd)), dayKey(addDays(fromKey(d), -1))));
    const vs = (a, b) => (b > 0 ? `<span class="${a >= b ? 'up' : 'down'}">${pct((a - b) / b)}</span> vs. período anterior` : '');

    $('#repKpis').innerHTML =
      kpi('Ventas', money(t.ventas), vs(t.ventas, tP.ventas), true) +
      kpi('Gastos', money(t.gastos), t.ventas ? `${Math.round((t.gastos / t.ventas) * 100)}% de lo vendido` : '') +
      kpi('Te quedó', money(t.resultado), t.ventas ? `Margen ${Math.round((t.resultado / t.ventas) * 100)}%` : '') +
      kpi('Ticket promedio', money(t.ticket), `${t.nVentas} ventas · ${money(t.ventas / nd)} por día`);

    // gráfico SVG ventas vs gastos por día
    const dias = [...Array(nd)].map((_, i) => dayKey(addDays(fromKey(d), i)));
    const porDia = dias.map((k) => { const x = totales(movsRango(k, k)); return [x.ventas, x.gastos]; });
    const max = Math.max(1, ...porDia.flat());
    const W = 760, H = 220, L = 44, B = 22, T = 8, iw = (W - L - 6) / nd, bw = Math.max(2, Math.min(14, iw * 0.36));
    const y = (v) => T + (H - T - B) * (1 - v / max);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ventas y gastos por día">`;
    for (let i = 0; i <= 3; i++) {
      const v = (max * i) / 3, yy = y(v);
      svg += `<line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" stroke="#d9cfb5" stroke-width="1"/><text x="${L - 6}" y="${yy + 3}" text-anchor="end">${short(v)}</text>`;
    }
    const step = nd > 16 ? Math.ceil(nd / 10) : 1;
    porDia.forEach(([v, g], i) => {
      const x = L + i * iw + iw / 2;
      svg += `<rect x="${x - bw - 1}" y="${y(v)}" width="${bw}" height="${H - B - y(v)}" fill="#12281f"><title>${fechaLarga(fromKey(dias[i]))}: ventas ${money(v)}</title></rect>`;
      svg += `<rect x="${x + 1}" y="${y(g)}" width="${bw}" height="${H - B - y(g)}" fill="#e8a317"><title>${fechaLarga(fromKey(dias[i]))}: gastos ${money(g)}</title></rect>`;
      if (i % step === 0) svg += `<text x="${x}" y="${H - 6}" text-anchor="middle">${fromKey(dias[i]).getDate()}/${fromKey(dias[i]).getMonth() + 1}</text>`;
    });
    $('#repChart').innerHTML = svg + '</svg>';

    const hbars = (obj, total, cls = '', etiquetas = null) => {
      const e = Object.entries(obj).sort((a, b) => b[1] - a[1]);
      if (!e.length) return '<p class="empty">Sin datos en este período.</p>';
      const m = e[0][1];
      return e.map(([k, v]) => `<div class="hbar"><span>${esc(etiquetas ? etiquetas[k] : k)}</span><span class="track"><span class="fill ${cls}" style="width:${(v / m) * 100}%;display:block"></span></span><span class="num">${money(v)}<small>${Math.round((v / total) * 100)}%</small></span></div>`).join('');
    };
    $('#repMedios').innerHTML = hbars(t.medios, t.ventas, '', MEDIOS);
    $('#repGastos').innerHTML = hbars(t.cats, t.gastos, 'g');

    // lectura en palabras
    const L2 = [];
    if (!t.nVentas) L2.push('No hay ventas cargadas en este período.');
    else {
      const porDiaSem = Array(7).fill(0), cuenta = Array(7).fill(0);
      dias.forEach((k, i) => { const w = fromKey(k).getDay(); porDiaSem[w] += porDia[i][0]; cuenta[w]++; });
      const prom = porDiaSem.map((v, i) => (cuenta[i] ? v / cuenta[i] : 0));
      const mejor = prom.indexOf(Math.max(...prom));
      const conVenta = prom.map((v, i) => [v, i]).filter(([v]) => v > 0);
      const peor = conVenta.length ? conVenta.sort((a, b) => a[0] - b[0])[0][1] : null;
      L2.push(`Tu mejor día es el <b>${DIAS_L[mejor]}</b>: vendés en promedio ${money(prom[mejor])}.` + (peor != null && peor !== mejor ? ` El más flojo es el ${DIAS_L[peor]} (${money(prom[peor])}).` : ''));
      if (tP.ventas > 0) {
        const p = (t.ventas - tP.ventas) / tP.ventas;
        L2.push(`Vendiste ${Math.abs(Math.round(p * 100))}% ${p >= 0 ? 'más' : 'menos'} que en los ${nd} días anteriores. Si en el medio subieron los precios, fijate si vendés más unidades o solo más caro.`);
      }
      const ef = (t.medios.efectivo || 0) / t.ventas;
      L2.push(`El ${Math.round(ef * 100)}% de lo que vendés entra en efectivo y el ${Math.round((1 - ef) * 100)}% por otros medios.`);
      if (t.fiado) L2.push(`Fiaste ${money(t.fiado)} y cobraste ${money(t.cobros)} de fiados. ${t.cobros >= t.fiado ? 'Bien: cobraste más de lo que fiaste.' : `La calle creció ${money(t.fiado - t.cobros)}.`}`);
      const cat = Object.entries(t.cats).sort((a, b) => b[1] - a[1])[0];
      if (cat) L2.push(`Tu gasto más grande es <b>${esc(cat[0])}</b>: ${money(cat[1])}, el ${Math.round((cat[1] / t.ventas) * 100)}% de lo vendido.`);
      if (t.retiros) L2.push(`Sacaste ${money(t.retiros)} de la caja para vos. Anotarlo te ayuda a saber cuánto deja el negocio de verdad.`);
    }
    $('#repLectura').innerHTML = L2.map((x) => `<li>${x}</li>`).join('');
  }

  function bajarCSV() {
    const [d, h] = rangoPeriodo($('#periodo').value);
    const rows = [['Fecha', 'Hora', 'Tipo', 'Medio', 'Monto', 'Categoría', 'Cliente', 'Nota']];
    movsRango(d, h).sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach((m) => {
      rows.push([dayKey(m.fecha).split('-').reverse().join('/'), hora(m.fecha), TIPOS[m.tipo].label, MEDIOS[m.medio], String(TIPOS[m.tipo].signo * m.monto).replace('.', ','), m.categoria || '', m.clienteId ? cliente(m.clienteId)?.nombre || '' : '', m.nota || '']);
    });
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    descargar(csv, `movimientos_${d}_a_${h}.csv`, 'text/csv;charset=utf-8');
    toast('Planilla descargada. Se abre con Excel o Google Sheets.');
  }

  function descargar(txt, nombre, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: tipo }));
    a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------- Clientes ----------
  function renderClientes() {
    const datos = S.clientes.map((c) => ({ c, s: saldoCliente(c.id) }));
    const deuda = datos.reduce((a, x) => a + Math.max(0, x.s.saldo), 0);
    const deudores = datos.filter((x) => x.s.saldo > 0);
    const viejos = deudores.filter((x) => x.s.dias >= 30);
    const [d, h] = rangoPeriodo('mes');
    const tM = totales(movsRango(d, h));
    $('#cliKpis').innerHTML =
      kpi('Te deben en total', money(deuda), `${deudores.length} de ${S.clientes.length} clientes`, true) +
      kpi('Deuda de +30 días', money(viejos.reduce((a, x) => a + x.s.saldo, 0)), `${viejos.length} ${viejos.length === 1 ? 'cliente' : 'clientes'}`) +
      kpi('Fiado este mes', money(tM.fiado)) +
      kpi('Cobrado este mes', money(tM.cobros));

    const q = $('#buscarCli').value.trim().toLowerCase();
    const o = $('#ordenCli').value;
    let l = datos.filter((x) => !q || x.c.nombre.toLowerCase().includes(q) || (x.c.tel || '').includes(q));
    if (o === 'nombre') l.sort((a, b) => a.c.nombre.localeCompare(b.c.nombre, 'es'));
    else if (o === 'viejo') l.sort((a, b) => b.s.dias - a.s.dias || b.s.saldo - a.s.saldo);
    else l.sort((a, b) => b.s.saldo - a.s.saldo || a.c.nombre.localeCompare(b.c.nombre, 'es'));

    $('#listaCli').innerHTML = l.length ? l.map(({ c, s }) => `<li><button class="cli" type="button" data-ficha="${c.id}">
      <span><b>${esc(c.nombre)}</b>${s.saldo > 0 && s.dias >= 30 ? `<span class="badge">${s.dias} días</span>` : ''}${c.limite && s.saldo > c.limite ? '<span class="badge">pasó el límite</span>' : ''}
      <small>${s.saldo > 0 ? `Debe desde el ${new Date(s.desde).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}` : 'Al día'}${c.tel ? ' · ' + esc(c.tel) : ''}</small></span>
      <span class="amt${s.saldo > 0 ? '' : ' ok'}">${s.saldo > 0 ? money(s.saldo) : 'Al día'}</span></button></li>`).join('')
      : vacio(S.clientes.length ? 'Nadie coincide con la búsqueda.' : 'Todavía no cargaste clientes. Sumá a los que te compran fiado.', !S.movs.length);
  }

  function waLink(c, saldo) {
    let n = (c.tel || '').replace(/\D/g, '');
    if (!n) return '';
    n = n.replace(/^0/, '');
    if (!n.startsWith('54')) n = '549' + (n.length === 12 ? n.replace(/^(\d{2,4})15/, '$1') : n);
    const msg = `Hola ${c.nombre.split(' ')[0]}, te escribo de ${S.cfg.nombre || 'el comercio'}. Te paso tu saldo de cuenta: ${money(saldo)}. Cuando puedas pasás. ¡Gracias!`;
    return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`;
  }

  function abrirFicha(id) {
    const c = cliente(id); if (!c) return;
    const s = saldoCliente(id);
    const wa = s.saldo > 0 ? waLink(c, s.saldo) : '';
    $('#ficha').innerHTML = `
      <div class="fhead"><div><p class="kicker">Cliente</p><h2 id="fichaT">${esc(c.nombre)}</h2>
        ${c.tel ? `<p class="opt">${esc(c.tel)}</p>` : ''}${c.nota ? `<p class="opt">${esc(c.nota)}</p>` : ''}</div>
        <button class="x" type="button" data-close aria-label="Cerrar">×</button></div>
      <div><p class="kicker">${s.saldo > 0 ? 'Debe' : 'Saldo'}</p><div class="saldo ${s.saldo > 0 ? 'down' : 'up'}">${s.saldo > 0 ? money(s.saldo) : 'Al día'}</div>
        ${s.saldo > 0 ? `<p class="opt">Desde hace ${s.dias} ${s.dias === 1 ? 'día' : 'días'}${c.limite ? ` · límite ${money(c.limite)}` : ''}</p>` : ''}</div>
      <div class="fbtns">
        <button class="btn main" type="button" data-action="nuevo" data-tipo="cobro" data-cli="${c.id}">Registrar pago</button>
        <button class="btn" type="button" data-action="nuevo" data-tipo="venta" data-medio="fiado" data-cli="${c.id}">Anotar fiado</button>
        ${wa ? `<a class="btn" href="${wa}" target="_blank" rel="noopener">Avisar por WhatsApp</a>` : ''}
        <button class="btn" type="button" data-editcli="${c.id}">Editar</button>
      </div>
      <div><h3 class="ctitle">Movimientos</h3>
      <ul class="list">${s.movs.length ? s.movs.slice().reverse().map((m) => movItem(m, true)).join('') : vacio('Sin movimientos todavía.')}</ul></div>`;
    $('#dlgFicha').dataset.id = id;
    if (!$('#dlgFicha').open) $('#dlgFicha').showModal();
  }

  // ---------- Formulario de movimiento ----------
  let edit = null, tipoSel = 'venta', medioSel = 'efectivo';

  function segs() {
    $('#segTipo').innerHTML = Object.entries(TIPOS).map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === tipoSel}" data-tipo-sel="${k}">${t.label}</button>`).join('');
    const medios = TIPOS[tipoSel].medios;
    if (!medios.includes(medioSel) && !(medioSel === 'divisa' && tipoSel === 'venta')) medioSel = medios[0];
    $('#segMedio').innerHTML = medios.map((m) => `<button type="button" role="radio" aria-checked="${m === medioSel}" data-medio-sel="${m}">${MEDIOS[m]}</button>`).join('');
    $('.f-medio').hidden = medios.length < 2;
    const necesitaCli = tipoSel === 'cobro' || (tipoSel === 'venta' && medioSel === 'fiado');
    $('.f-cliente').hidden = !necesitaCli;
    $('.f-cat').hidden = tipoSel !== 'gasto';
    $('#dlgMovT').textContent = (edit ? 'Editar ' : tipoSel === 'venta' ? 'Nueva ' : 'Nuevo ') + TIPOS[tipoSel].label.toLowerCase();
    HOOKS.movSegs.forEach((f) => f(tipoSel, edit));
    $('#inNota').placeholder = { venta: 'Ej: pan y leche', gasto: 'Ej: proveedor de bebidas', cobro: 'Ej: pagó una parte', retiro: 'Ej: para mí', ingreso: 'Ej: cambio que traje' }[tipoSel];
  }

  function abrirMov({ tipo = 'venta', medio, cli, id } = {}) {
    edit = id ? S.movs.find((m) => m.id === id) : null;
    tipoSel = edit ? edit.tipo : tipo;
    medioSel = edit ? edit.medio : medio || 'efectivo';
    $('#inCliente').innerHTML = '<option value="">Elegí un cliente…</option>' +
      S.clientes.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('') +
      '<option value="__nuevo">+ Cliente nuevo…</option>';
    $('#inCat').innerHTML = S.cfg.cats.map((c) => `<option>${esc(c)}</option>`).join('');
    $('#inMonto').value = edit ? String(edit.monto).replace('.', ',') : '';
    $('#inNota').value = edit ? edit.nota || '' : '';
    $('#inCliente').value = edit ? edit.clienteId || '' : cli || '';
    $('#inCat').value = edit?.categoria || S.cfg.cats[0];
    const base = edit ? new Date(edit.fecha) : vista() === 'caja' && cajaDia !== hoyKey() ? new Date(fromKey(cajaDia).setHours(12)) : new Date();
    $('#inFecha').value = localInput(base);
    $('#btnBorrar').hidden = !edit;
    $('#movErr').textContent = '';
    HOOKS.movAbrir.forEach((f) => f(edit));
    segs();
    $('#dlgMov').showModal();
    setTimeout(() => $('#inMonto').focus(), 30);
  }

  function guardarMov(e) {
    e.preventDefault();
    const monto = parseMonto($('#inMonto').value);
    const err = (t) => { $('#movErr').textContent = t; };
    if (!(monto > 0)) return err('Poné un monto mayor a cero.');
    const necesitaCli = !$('.f-cliente').hidden;
    const cid = necesitaCli ? $('#inCliente').value : '';
    if (necesitaCli && (!cid || cid === '__nuevo')) return err('Elegí el cliente.');
    const fecha = $('#inFecha').value ? new Date($('#inFecha').value) : new Date();
    const m = edit || { id: uid() };
    const extra = {};
    HOOKS.movGuardar.forEach((f) => f(extra, tipoSel));
    Object.assign(m, {
      tipo: tipoSel, medio: medioSel, monto, fecha: fecha.toISOString(),
      nota: $('#inNota').value.trim(), categoria: tipoSel === 'gasto' ? $('#inCat').value : '', clienteId: cid || '',
    }, extra);
    if (!m.items || !m.items.length) delete m.items;
    else if (!m.nota) m.nota = extra.notaItems || '';
    delete m.notaItems;
    if (!edit) S.movs.push(m);
    save();
    $('#dlgMov').close();
    const fem = m.tipo === 'venta';
    toast(`${TIPOS[m.tipo].label} de ${money(m.monto)} ${edit ? (fem ? 'actualizada' : 'actualizado') : (fem ? 'guardada' : 'guardado')}.`);
    render();
    if ($('#dlgFicha').open) abrirFicha($('#dlgFicha').dataset.id);
  }

  // ---------- Formulario de cliente ----------
  let editCli = null, volverAMov = false;
  function abrirCli(id, desdeMov = false) {
    editCli = id ? cliente(id) : null;
    volverAMov = desdeMov;
    const f = $('#formCli');
    f.reset();
    $('#dlgCliT').textContent = editCli ? 'Editar cliente' : 'Nuevo cliente';
    if (editCli) { f.nombre.value = editCli.nombre; f.tel.value = editCli.tel || ''; f.limite.value = editCli.limite || ''; f.nota.value = editCli.nota || ''; }
    $('#btnBorrarCli').hidden = !editCli;
    $('#dlgCli').showModal();
  }
  function guardarCli(e) {
    e.preventDefault();
    const f = $('#formCli');
    const nombre = f.nombre.value.trim();
    if (!nombre) return;
    const lim = parseMonto(f.limite.value);
    const c = editCli || { id: uid() };
    Object.assign(c, { nombre, tel: f.tel.value.trim(), limite: lim > 0 ? lim : 0, nota: f.nota.value.trim() });
    if (!editCli) S.clientes.push(c);
    save();
    $('#dlgCli').close();
    toast(editCli ? 'Cliente actualizado.' : `${nombre} agregado.`);
    if (volverAMov) {
      const opt = new Option(nombre, c.id); $('#inCliente').add(opt, $('#inCliente').options[1]);
      $('#inCliente').value = c.id;
    }
    render();
    if ($('#dlgFicha').open) abrirFicha($('#dlgFicha').dataset.id);
  }

  // ---------- Confirmación ----------
  function confirmar(msg) {
    return new Promise((res) => {
      const d = $('#dlgConfirm');
      $('#cfMsg').textContent = msg;
      d.returnValue = '';
      d.addEventListener('close', () => res(d.returnValue === 'si'), { once: true });
      d.showModal();
    });
  }

  // ---------- Ajustes, copia y demo ----------
  function abrirAjustes() {
    const f = $('#formAjustes');
    f.nombre.value = S.cfg.nombre || '';
    f.cats.value = S.cfg.cats.join(', ');
    $('#dlgAjustes').showModal();
  }

  function demo() {
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const nombres = ['Marta Giménez', 'Don Raúl', 'Celeste (la del 4)', 'Hugo Fernández', 'Rosa Paredes', 'Nico del taller', 'Familia Quiroga', 'Ana Lucero'];
    const clientes = nombres.map((n, i) => ({ id: uid() + i, nombre: n, tel: i % 3 === 0 ? '261 15' + String(4000000 + Math.floor(r() * 999999)) : '', limite: i === 1 ? 40000 : 0, nota: '' }));
    const movs = [];
    const hoy = new Date();
    const notas = ['', '', '', 'pan y leche', 'bebidas', 'fiambre', 'yerba y azúcar', 'carga SUBE', 'galletitas', 'artículos de limpieza'];
    const cajas = {};
    for (let d = 60; d >= 0; d--) {
      const dia = addDays(hoy, -d);
      const w = dia.getDay();
      const k = dayKey(dia);
      const factor = w === 0 ? 0.6 : w === 6 ? 1.35 : w === 5 ? 1.2 : 1;
      const n = Math.round((22 + r() * 16) * factor);
      cajas[k] = { inicial: 15000 };
      for (let i = 0; i < n; i++) {
        const h = 8 + Math.floor(r() * 13);
        if (d === 0 && h >= hoy.getHours()) continue;
        const f = new Date(dia); f.setHours(h, Math.floor(r() * 60), 0, 0);
        const medio = r() < 0.5 ? 'efectivo' : r() < 0.55 ? 'transferencia' : r() < 0.6 ? 'debito' : r() < 0.5 ? 'credito' : 'fiado';
        const monto = Math.round((900 + r() * r() * 22000) / 50) * 50;
        movs.push({ id: uid() + d + 'v' + i, tipo: 'venta', medio, monto, fecha: f.toISOString(), nota: pick(notas), categoria: '', clienteId: medio === 'fiado' ? pick(clientes).id : '' });
      }
      const gasto = (cat, monto, medio, nota) => { const f = new Date(dia); f.setHours(9 + Math.floor(r() * 8), Math.floor(r() * 60)); movs.push({ id: uid() + d + 'g' + cat, tipo: 'gasto', medio, monto, fecha: f.toISOString(), nota, categoria: cat, clienteId: '' }); };
      if (w === 2 || w === 5) gasto('Mercadería', Math.round((90000 + r() * 120000) / 100) * 100, r() < 0.5 ? 'transferencia' : 'efectivo', pick(['Distribuidora Cuyo', 'Proveedor de bebidas', 'Lácteos', 'Almacén mayorista']));
      if (dia.getDate() === 1) gasto('Alquiler', 380000, 'transferencia', 'Alquiler del local');
      if (dia.getDate() === 10) gasto('Luz y gas', 64000 + Math.round(r() * 20000), 'transferencia', 'Factura de luz');
      if (dia.getDate() === 15) gasto('Impuestos', 42000, 'transferencia', 'Monotributo');
      if (w === 6) { const f = new Date(dia); f.setHours(21, 5); movs.push({ id: uid() + d + 'r', tipo: 'retiro', medio: 'efectivo', monto: 60000, fecha: f.toISOString(), nota: 'Retiro semanal', categoria: '', clienteId: '' }); }
      if (r() < 0.35) {
        const c = pick(clientes.slice(2)); const f = new Date(dia); f.setHours(18, 30);
        movs.push({ id: uid() + d + 'c', tipo: 'cobro', medio: r() < 0.6 ? 'efectivo' : 'transferencia', monto: Math.round((5000 + r() * 20000) / 500) * 500, fecha: f.toISOString(), nota: 'pagó a cuenta', categoria: '', clienteId: c.id });
      }
      if (d > 0) {
        const ex = efectivoDiaCon(movs, cajas[k], k);
        cajas[k].contado = Math.round(ex + (r() < 0.7 ? 0 : (r() - 0.5) * 3000));
      }
    }
    S = Object.assign(blank(), { cfg: { nombre: S.cfg.nombre || 'Almacén La Esquina', cats: S.cfg.cats.length ? S.cfg.cats : CATS.slice() }, movs, clientes, cajas });
    HOOKS.demo.forEach((f) => f(r));
    S.cfg.demo = true; // los datos de ejemplo nunca se suben a la nube
    save();
    toast('Listo: cargamos dos meses de ejemplo.');
    render();
  }
  function efectivoDiaCon(movs, caja, k) {
    let e = Number(caja.inicial) || 0;
    for (const m of movs) if (dayKey(m.fecha) === k) { if (m.medio === 'divisa') e -= Number(m.vueltoPesos) || 0; else if (m.medio === 'efectivo') e += TIPOS[m.tipo].signo * m.monto; }
    return e;
  }

  // ---------- Eventos ----------
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.matches('[data-close]')) { t.closest('dialog').close(); return; }
    if (t.dataset.tipoSel) { tipoSel = t.dataset.tipoSel; segs(); return; }
    if (t.dataset.medioSel) { medioSel = t.dataset.medioSel; segs(); return; }
    if (t.dataset.edit) { abrirMov({ id: t.dataset.edit }); return; }
    if (t.dataset.ficha) { abrirFicha(t.dataset.ficha); return; }
    if (t.dataset.editcli) { abrirCli(t.dataset.editcli); return; }
    const a = t.dataset.action;
    if (!a) return;
    if (a === 'nuevo') abrirMov({ tipo: t.dataset.tipo, medio: t.dataset.medio, cli: t.dataset.cli });
    else if (a === 'cliente') abrirCli();
    else if (a === 'ajustes') abrirAjustes();
    else if (a === 'csv') bajarCSV();
    else if (a === 'dia') {
      const n = Number(t.dataset.d);
      cajaDia = n === 0 ? hoyKey() : dayKey(addDays(fromKey(cajaDia), n));
      renderCaja();
    } else if (a === 'cierre') {
      const f = $('#formCierre'), c = S.cajas[cajaDia] || {};
      f.inicial.value = c.inicial ?? '';
      f.contado.value = c.contado ?? '';
      $('#cierreT').textContent = S.cajas[cajaDia] ? 'Cerrar la caja' : 'Abrir la caja';
      $('#dlgCierre').showModal();
    } else if (a === 'backup') {
      descargar(JSON.stringify(S, null, 1), `copia-mostrador-${hoyKey()}.json`, 'application/json');
      toast('Copia descargada. Guardala en un lugar seguro.');
    } else if (a === 'demo') {
      if (tieneDatos(S) && !(await confirmar('Esto BORRA tus productos, clientes, proveedores y ventas y los reemplaza por datos de ejemplo. Bajá una copia antes si los querés guardar.'))) return;
      if ($('#dlgAjustes').open) $('#dlgAjustes').close();
      demo();
    } else if (a === 'video') {
      document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      $('#dlgVideo').showModal();
      const v = $('#viVideo'); try { v.currentTime = 0; v.play().catch(() => {}); } catch (err) {}
    } else if (a === 'reset') {
      if (!(await confirmar('Se borran todas las ventas, gastos y clientes de este dispositivo. No se puede deshacer.'))) return;
      S = blank(); save(); $('#dlgAjustes').close(); render(); toast('Se borró todo.');
    }
  });

  $('#formMov').addEventListener('submit', guardarMov);
  $('#formCli').addEventListener('submit', guardarCli);
  $('#inCliente').addEventListener('change', (e) => { if (e.target.value === '__nuevo') { e.target.value = ''; abrirCli(null, true); } });
  $('#btnBorrar').addEventListener('click', async () => {
    if (!edit || !(await confirmar(`Se borra este movimiento de ${money(edit.monto)}.`))) return;
    S.movs = S.movs.filter((m) => m !== edit); save(); $('#dlgMov').close(); render(); toast('Movimiento borrado.');
    if ($('#dlgFicha').open) abrirFicha($('#dlgFicha').dataset.id);
  });
  $('#btnBorrarCli').addEventListener('click', async () => {
    if (!editCli) return;
    const s = saldoCliente(editCli.id).saldo;
    if (!(await confirmar(`Se borra ${editCli.nombre}${s > 0 ? `, que todavía debe ${money(s)}` : ''}. Sus ventas quedan en la caja.`))) return;
    const id = editCli.id;
    S.clientes = S.clientes.filter((c) => c.id !== id);
    S.movs.forEach((m) => { if (m.clienteId === id) m.clienteId = ''; });
    save(); $('#dlgCli').close(); if ($('#dlgFicha').open) $('#dlgFicha').close(); render(); toast('Cliente borrado.');
  });
  $('#formCierre').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const ini = parseMonto(f.inicial.value), con = parseMonto(f.contado.value);
    S.cajas[cajaDia] = { inicial: ini >= 0 ? ini : 0, contado: con >= 0 ? con : '' };
    save(); $('#dlgCierre').close(); render();
    toast(con >= 0 ? 'Caja cerrada.' : 'Caja abierta.');
  });
  $('#formAjustes').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    S.cfg.nombre = f.nombre.value.trim();
    const cats = f.cats.value.split(',').map((x) => x.trim()).filter(Boolean);
    S.cfg.cats = cats.length ? [...new Set(cats)] : CATS.slice();
    save(); $('#dlgAjustes').close(); render(); toast('Ajustes guardados.');
  });
  $('#inRestore').addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    file.text().then(async (txt) => {
      let d;
      try { d = JSON.parse(txt); } catch { return toast('Ese archivo no es una copia válida.'); }
      if (!d || !Array.isArray(d.movs) || !Array.isArray(d.clientes)) return toast('Ese archivo no es una copia válida.');
      if (!(await confirmar(`Se reemplazan tus datos por la copia (${d.movs.length} movimientos, ${d.clientes.length} clientes).`))) return;
      const b = blank(); S = Object.assign(b, d, { cfg: Object.assign(b.cfg, d.cfg) }); save(); $('#dlgAjustes').close(); render(); toast('Copia cargada.');
    }).finally(() => { e.target.value = ''; });
  });
  $('#cajaDia').addEventListener('change', (e) => { if (e.target.value) { cajaDia = e.target.value; renderCaja(); } });
  $('#filtroTipo').addEventListener('change', renderCaja);
  $('#periodo').addEventListener('change', renderReportes);
  $('#buscarCli').addEventListener('input', renderClientes);
  $('#ordenCli').addEventListener('change', renderClientes);
  // Cerrar diálogos tocando afuera
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  // Atajos de teclado en escritorio: V = venta, G = gasto
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.target.matches('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'v' || e.key === 'V') { e.preventDefault(); abrirMov({ tipo: 'venta' }); }
    if (e.key === 'g' || e.key === 'G') { e.preventDefault(); abrirMov({ tipo: 'gasto' }); }
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) { S = load(); render(); }
    else if (e.key === KTS && ALM && listo) ALM.get(KEY).then((json) => { try { const d = JSON.parse(json); if (d && (d._ts || 0) > (S._ts || 0)) { S = normalizar(d); render(); } } catch (er) {} }).catch(() => {});
  });

    // ---------- App en el celular (instalable y sin internet) ----------
  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ua = navigator.userAgent;
  const esIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const esAndroid = /android/i.test(ua);
  let promptInstalar = null;

  function mostrarInstalar() {
    let noMas = false;
    try { noMas = localStorage.getItem('ddm-no-instalar') === '1'; } catch {}
    const movil = esIOS || esAndroid;
    $('#installBox').hidden = instalada() || noMas || !(promptInstalar || movil);
    $('#btnInstAj').hidden = instalada();
  }
  async function instalar() {
    if (promptInstalar) {
      promptInstalar.prompt();
      const r = await promptInstalar.userChoice.catch(() => null);
      promptInstalar = null;
      if (r && r.outcome === 'accepted') toast('¡Listo! Buscá el ícono Mostrador en tu pantalla.');
      mostrarInstalar();
      return;
    }
    $('#instIOS').hidden = !esIOS;
    $('#instAndroid').hidden = !(esAndroid && !esIOS);
    $('#instPC').hidden = esIOS || esAndroid;
    if ($('#dlgAjustes').open) $('#dlgAjustes').close();
    $('#dlgInstalar').showModal();
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalar = e; mostrarInstalar(); });
  window.addEventListener('appinstalled', () => { promptInstalar = null; mostrarInstalar(); });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action="instalar"], [data-action="noinstalar"]');
    if (!t) return;
    if (t.dataset.action === 'instalar') instalar();
    else { try { localStorage.setItem('ddm-no-instalar', '1'); } catch {} mostrarInstalar(); }
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  // Pedirle al teléfono que no borre los datos para liberar espacio
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (instalada()) document.documentElement.classList.add('standalone');
  mostrarInstalar();

  // Atajo del ícono: "Nueva venta"
  const q = new URLSearchParams(location.search).get('nuevo');
  if (q && TIPOS[q]) {
    history.replaceState(null, '', location.pathname + location.hash);
    setTimeout(() => abrirMov({ tipo: q }), 50);
  }

  Object.assign(RENDER, { inicio: renderInicio, caja: renderCaja, reportes: renderReportes, clientes: renderClientes });
  // Lo que usan los módulos
  window.DDM = {
    get S() { return S; }, save, render, reemplazar, cargado, listo: () => listo, route, toast, uid, $, $$, esc, money, short, pct, nf, dayKey, hoyKey, fromKey, addDays,
    fechaLarga, hora, localInput, parseMonto, parseCant, cent, tieneDatos, kpi, vacio, movsRango, totales, confirmar, descargar, abrirMov, vista,
    rangoPeriodo, waLink, HOOKS, RENDER, TITULOS, TIPOS, MEDIOS,
  };
  // Cuando hay una versión nueva de la app, recargar una vez
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    let recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (recargado || document.querySelector('dialog[open]')) return;
      recargado = true; location.reload();
    });
  }
  // Pedirle al navegador que no borre los datos del comercio cuando le falta espacio
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {}); } catch (err) {}
  $('#dlgVideo').addEventListener('close', () => { try { $('#viVideo').pause(); } catch (err) {} });
  abrirDatos();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', route);
  else setTimeout(route);
})();
