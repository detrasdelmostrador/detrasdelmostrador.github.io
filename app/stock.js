/* Detrás del Mostrador · Stock, compras (pedidos y recepción) y proveedores
   Se engancha en app.js a través de window.DDM. Todo queda en el teléfono.
   La IA (opcional) usa la clave de Claude que el comercio carga en Ajustes. */
(() => {
  'use strict';
  const D = window.DDM;
  if (!D) return;
  const { $, $$, esc, money, uid, toast, kpi, vacio, dayKey, hoyKey, fromKey, addDays, fechaLarga, parseMonto, confirmar, descargar, HOOKS, RENDER, TITULOS } = D;

  // ---------- Utilidades ----------
  const nq = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 });
  const UNI = { u: '', kg: 'kg', lt: 'L', paq: 'paq.' };
  const cant = (n, u) => nq.format(Math.round(n * 1000) / 1000) + (UNI[u] ? ' ' + UNI[u] : '');
  const r2 = (n) => Math.round(n * 100) / 100;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const num = (v) => { const n = parseMonto(v); return Number.isFinite(n) ? n : NaN; };
  // Para cantidades: "0.250" es un cuarto kilo (no 250)
  const numC = (v) => { const n = D.parseCant(v); return Number.isFinite(n) ? n : NaN; };
  const prod = (id) => D.S.productos.find((p) => p.id === id);
  // Cantidad de un producto: acepta "500 g", "1,5 kg" y, si se vende por kilo, "250" sin coma se toma como gramos
  // (nadie lleva 250 kilos de tomate en el mostrador). Devuelve { q, aviso }.
  function cantDe(raw, p) {
    const s = String(raw ?? '').trim().toLowerCase();
    const g = s.match(/^([\d.,]+)\s*(g|gr|grs|gramos?)\.?$/), k = s.match(/^([\d.,]+)\s*(k|kg|kgs|kilos?)\.?$/);
    if (g) return { q: Math.round(numC(g[1])) / 1000, aviso: '' };
    if (k) return { q: Math.round(numC(k[1]) * 1000) / 1000, aviso: '' };
    let q = numC(s === '' ? '1' : s);
    if (p?.unidad === 'kg' && Number.isInteger(q) && q >= 50 && !/[.,]/.test(s)) {
      return { q: q / 1000, aviso: `Tomé ${nq.format(q)} g de ${p.nombre}. Para kilos usá coma, ej. 1,5.` };
    }
    return { q: Math.round(q * 1000) / 1000, aviso: '' };
  }
  const prov = (id) => D.S.proveedores.find((p) => p.id === id);
  const provNombre = (id) => prov(id)?.nombre || 'Sin proveedor';
  const fechaCorta = (d) => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  const inicioMes = () => dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const catMercaderia = () => (D.S.cfg.cats.includes('Mercadería') ? 'Mercadería' : D.S.cfg.cats[0] || 'Otros');
  const redondeo = (n) => (n >= 1000 ? Math.ceil(n / 50) * 50 : n >= 100 ? Math.ceil(n / 10) * 10 : Math.ceil(n));

  function waNum(tel) {
    let n = String(tel || '').replace(/\D/g, '');
    if (!n) return '';
    n = n.replace(/^0/, '');
    if (!n.startsWith('54')) n = '549' + (n.length === 12 ? n.replace(/^(\d{2,4})15/, '$1') : n);
    return n;
  }

  function stockMap() {
    const m = {};
    for (const x of D.S.stock) m[x.productoId] = (m[x.productoId] || 0) + x.cant;
    for (const v of D.S.movs) if (v.tipo === 'venta' && v.items) for (const it of v.items) m[it.productoId] = (m[it.productoId] || 0) - it.cant;
    for (const k in m) m[k] = Math.round(m[k] * 1000) / 1000; // gramos: evita "quedan 0,0000001 kg"
    return m;
  }
  function vendidos(desde, hasta = hoyKey()) {
    const m = {};
    for (const v of D.S.movs) {
      if (v.tipo !== 'venta' || !v.items) continue;
      const k = dayKey(v.fecha);
      if (k < desde || k > hasta) continue;
      for (const it of v.items) {
        const o = m[it.productoId] || (m[it.productoId] = { cant: 0, monto: 0, costo: 0 });
        o.cant += it.cant; o.monto += it.cant * it.precio; o.costo += it.cant * (it.costo || 0);
      }
    }
    return m;
  }
  const estado = (p, s) => (s <= 0 ? 'sin' : p.minimo && s <= p.minimo ? 'bajo' : '');

  function saldoProv(id) {
    let comprado = 0, pagado = 0;
    for (const c of D.S.compras) if (c.proveedorId === id && c.estado === 'recibido') comprado += c.total;
    for (const m of D.S.movs) if (m.tipo === 'gasto' && m.proveedorId === id) pagado += m.monto;
    return { comprado, pagado, saldo: D.cent(comprado - pagado) };
  }

  // Pedido sugerido: cubrir lo que se vende hasta la próxima visita del proveedor, más el mínimo.
  function sugerido(provId) {
    const sm = stockMap();
    const v = vendidos(dayKey(addDays(new Date(), -27)));
    return D.S.productos.filter((p) => provId === undefined || (p.proveedorId || '') === provId).map((p) => {
      const s = sm[p.id] || 0;
      const diario = (v[p.id]?.cant || 0) / 28;
      const cada = Math.max(1, Number(prov(p.proveedorId)?.cada) || 7);
      const objetivo = Math.max((p.minimo || 0) * 2, diario * (cada + 2) + (p.minimo || 0));
      const necesita = s <= (p.minimo || 0) || (diario > 0 && s < diario * cada);
      const pedir = necesita ? Math.max(0, Math.ceil(objetivo - s)) : 0;
      return { p, s, diario, pedir };
    }).filter((x) => x.pedir > 0);
  }

  function infoDlg(titulo, html) {
    $('#inT').textContent = titulo;
    $('#inBody').innerHTML = html;
    $('#dlgInfo').showModal();
  }

  function llenarListas() {
    $('#dlProds').innerHTML = D.S.productos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((p) => `<option value="${esc(p.nombre)}">${esc(p.codigo || '')}</option>`).join('');
    $('#dlCats').innerHTML = [...new Set(D.S.productos.map((p) => p.categoria).filter(Boolean))].sort()
      .map((c) => `<option value="${esc(c)}"></option>`).join('');
  }
  const opcionesProv = (sel, extra = '') => '<option value="">Sin proveedor</option>' +
    D.S.proveedores.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      .map((p) => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${esc(p.nombre)}</option>`).join('') + extra +
    '<option value="__nuevo">+ Proveedor nuevo…</option>';

  function buscarProd(txt) {
    const t = String(txt || '').trim();
    if (!t) return null;
    const ps = D.S.productos;
    const code = t.replace(/\s/g, '');
    let p = ps.find((x) => x.codigo && (x.codigo === code || x.codigo === '0' + code || '0' + x.codigo === code)) || ps.find((x) => x.nombre === t) || ps.find((x) => norm(x.nombre) === norm(t));
    if (p) return p;
    const q = norm(t);
    const l = ps.filter((x) => norm(x.nombre).includes(q));
    return l.length === 1 ? l[0] : null;
  }

  // ---------- Lector de códigos: cámara del celular o pistola lectora ----------
  // Usa el lector que trae el celular (Chrome en Android). Si no tiene, carga uno propio (ZXing, gratis, queda guardado).
  const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code', 'data_matrix'];
  let zxingP = null;
  const cargarZXing = () => zxingP || (zxingP = new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'vendor/zxing.min.js?v=1';
    sc.onload = () => res(window.ZXing);
    sc.onerror = () => { zxingP = null; rej(new Error('No se pudo cargar el lector. Conectate a internet una vez y probá de nuevo.')); };
    document.head.appendChild(sc);
  }));
  async function crearLector() {
    if ('BarcodeDetector' in window) {
      try {
        const sop = await window.BarcodeDetector.getSupportedFormats();
        const f = FORMATOS.filter((x) => sop.includes(x));
        if (f.length) {
          const det = new window.BarcodeDetector({ formats: f });
          return async (v) => { const r = await det.detect(v); return r[0]?.rawValue || null; };
        }
      } catch {}
    }
    const Z = await cargarZXing();
    const hints = new Map();
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const rd = new Z.MultiFormatReader();
    rd.setHints(hints);
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    return async (v) => {
      const w = v.videoWidth, h = v.videoHeight;
      if (!w) return null;
      const k = Math.min(1, 900 / w);
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      ctx.drawImage(v, 0, 0, cv.width, cv.height);
      try { return rd.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))).getText(); }
      catch { return null; }
    };
  }
  async function abrirCamara(video) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador no deja usar la cámara. Escribí el código o usá una pistola lectora.');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }); }
    catch { throw new Error('No se pudo abrir la cámara. Tocá el candado de arriba (al lado de la dirección) y permití la cámara.'); }
    video.srcObject = stream;
    try { await video.play(); } catch {}
    return () => { stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  }
  function bip() {
    navigator.vibrate?.(60);
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 1500; g.gain.value = 0.07;
      o.connect(g).connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.09);
      o.onended = () => ac.close();
    } catch {}
  }

  // Lectura de un solo código (para llenar un campo)
  async function escanear() {
    const video = $('#scVideo'), dlg = $('#dlgScan');
    let leer, parar;
    try { leer = await crearLector(); } catch (e) { toast(e.message); return null; }
    dlg.showModal();
    try { parar = await abrirCamara(video); } catch (e) { dlg.close(); toast(e.message); return null; }
    return new Promise((res) => {
      let listo = false;
      const fin = (v) => {
        if (listo) return; listo = true;
        parar();
        if (dlg.open) dlg.close();
        res(v);
      };
      dlg.addEventListener('close', () => fin(null), { once: true });
      const tick = async () => {
        if (listo) return;
        try { const c = await leer(video); if (c) { bip(); return fin(c); } } catch {}
        setTimeout(tick, 150);
      };
      tick();
    });
  }


  // ---------- IA (Claude) ----------
  const IA_KEY = 'ddm-ia-key';
  const iaKey = () => { try { return localStorage.getItem(IA_KEY) || ''; } catch { return ''; } };
  const IA_MODEL = 'claude-opus-5-5';

  // Sesión de la cuenta en la nube, si hay: con eso la IA va por el servidor, sin clave propia
  async function sesionNube() {
    const N = window.DDMApi;
    if (!N || N.modo !== 'supabase' || !N.api) return null;
    try {
      const token = await N.api.token();
      return token ? { token, url: N.config.supabaseUrl + '/functions/v1/ia', anon: N.config.supabaseKey } : null;
    } catch { return null; }
  }

  async function ia({ system, content, schema, maxTokens = 12000 }) {
    const key = iaKey();
    // Sin clave propia: si el comercio tiene cuenta, la IA viene incluida en el abono (pasa por el servidor)
    const nube = !key ? await sesionNube() : null;
    if (!key && !nube) {
      infoDlg('Falta activar la IA', '<p>Para usar la IA, cargá tu clave de Claude en <b>Ajustes</b>. La sacás en <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>.</p><p class="opt">Sin IA podés cargar todo a mano igual.</p>');
      throw new Error('');
    }
    if (!navigator.onLine) throw new Error('Para usar la IA hace falta internet.');
    const body = {
      model: IA_MODEL, max_tokens: maxTokens, system,
      output_config: { effort: 'low' }, fallbacks: 'default',
      messages: [{ role: 'user', content }],
    };
    if (schema) body.output_config.format = { type: 'json_schema', schema };
    let r;
    try {
      r = nube
        ? await fetch(nube.url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + nube.token, apikey: nube.anon },
          body: JSON.stringify(body),
        })
        : await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21',
            'anthropic-beta': 'server-side-fallback-2026-07-01', 'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify(body),
        });
    } catch { throw new Error('No se pudo conectar con la IA. Revisá internet.'); }
    const j = await r.json().catch(() => ({}));
    // Los mensajes del servidor ya vienen en palabras simples (abono vencido, límite del día, etc.)
    if (!r.ok && nube && j?.error?.message && r.status !== 529) throw new Error(j.error.message);
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) throw new Error('La clave de IA no funciona. Revisala en Ajustes.');
      if (r.status === 429 || r.status === 529) throw new Error('La IA está ocupada. Probá de nuevo en un rato.');
      if (r.status === 402 || /credit|billing/i.test(j?.error?.message || '')) throw new Error('Tu cuenta de Claude no tiene saldo. Cargale en console.anthropic.com.');
      throw new Error('La IA respondió con un error: ' + (j?.error?.message || r.status));
    }
    if (j.stop_reason === 'refusal') throw new Error('La IA no pudo procesar esto.');
    const txt = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!schema) return txt;
    try { return JSON.parse(txt); } catch { throw new Error('La IA devolvió algo que no se pudo leer. Probá de nuevo.'); }
  }

  // Foto o PDF -> bloque para la IA (las fotos se achican para que sea rápido y barato)
  async function archivoABloque(file) {
    const b64 = (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
    if (file.type === 'application/pdf') {
      if (file.size > 20e6) throw new Error('El PDF es muy grande.');
      return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64(await file.arrayBuffer()) } };
    }
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { throw new Error('No se pudo abrir la foto.'); }
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', 0.85).split(',')[1];
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } };
  }

  function elegirArchivo() {
    return new Promise((res) => {
      const inp = $('#iaFile');
      inp.value = '';
      inp.onchange = () => res(inp.files[0] || null);
      inp.click();
    });
  }

  function cargando(btn, on, txt = 'Leyendo…') {
    if (!btn) return;
    if (on) { btn.dataset.txt = btn.textContent; btn.textContent = txt; btn.disabled = true; btn.classList.add('busy'); }
    else { btn.textContent = btn.dataset.txt || btn.textContent; btn.disabled = false; btn.classList.remove('busy'); }
  }

  const SCH_FACTURA = {
    type: 'object', additionalProperties: false,
    required: ['proveedor', 'cuit', 'comprobante', 'fecha', 'items'],
    properties: {
      proveedor: { type: 'string' }, cuit: { type: 'string' }, comprobante: { type: 'string' },
      fecha: { type: 'string', description: 'AAAA-MM-DD, o vacío si no se ve' },
      items: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          required: ['descripcion', 'codigo', 'cantidad', 'costo_unitario', 'producto_existente'],
          properties: {
            descripcion: { type: 'string' }, codigo: { type: 'string' },
            cantidad: { type: 'number' }, costo_unitario: { type: 'number' },
            producto_existente: { type: 'string', description: 'Nombre exacto de la lista de productos del comercio si es el mismo producto, si no vacío' },
          },
        },
      },
    },
  };

  async function leerFactura(btn) {
    const file = await elegirArchivo();
    if (!file) return null;
    cargando(btn, true);
    try {
      const bloque = await archivoABloque(file);
      const nombres = D.S.productos.slice(0, 400).map((p) => p.nombre).join('\n');
      const provs = D.S.proveedores.map((p) => p.nombre).join(', ');
      return await ia({
        system: 'Leés facturas, remitos y tickets de proveedores de comercios de barrio de Argentina. Extraé cada renglón de producto, sin inventar renglones. ' +
          'costo_unitario es el precio final por unidad con IVA y descuentos ya aplicados. Si el renglón viene por bulto (ej. "caja x 12"), pasá la cantidad a unidades sueltas y el costo por unidad suelta, y aclará el bulto en la descripción. ' +
          'Escribí los números como número (1.234,50 es 1234.5). Si un dato no aparece, dejá el texto vacío. ' +
          'En producto_existente poné el nombre exacto de la lista del comercio solo si es claramente el mismo producto (misma marca y tamaño).',
        content: [bloque, { type: 'text', text: `Proveedores que ya tiene el comercio: ${provs || 'ninguno'}.\n\nProductos del comercio:\n${nombres || '(todavía no cargó productos)'}` }],
        schema: SCH_FACTURA,
      });
    } catch (e) {
      if (e.message) infoDlg('No se pudo leer', `<p>${esc(e.message)}</p>`);
      return null;
    } finally { cargando(btn, false); }
  }

  // ---------- Vista: Stock ----------
  function itemProd({ p, s }) {
    const e = estado(p, s);
    const mg = p.precio && p.costo ? Math.round(((p.precio - p.costo) / p.precio) * 100) : null;
    const det = [p.precio ? money(p.precio) : 'sin precio', mg != null ? `gana ${mg}%` : null, p.categoria, p.codigo].filter(Boolean).map(esc).join(' · ');
    return `<li><button class="prod" type="button" data-prod="${p.id}">
      <span class="desc"><b>${esc(p.nombre)}</b><small>${det}</small></span>
      <span class="qty ${e}">${cant(s, p.unidad)}${e ? `<em>${e === 'sin' ? 'sin stock' : 'reponer'}</em>` : ''}</span></button></li>`;
  }

  const TIPO_MOV = { inicial: 'Stock inicial', recepcion: 'Recepción', venta: 'Venta', conteo: 'Conteo', merma: 'Pérdida', entrada: 'Entrada', salida: 'Salida' };
  function movsStock(limite = 15, pid = null) {
    const l = [];
    for (const x of D.S.stock) if (!pid || x.productoId === pid) l.push(x);
    for (const v of D.S.movs) if (v.tipo === 'venta' && v.items) for (const it of v.items) if (!pid || it.productoId === pid) l.push({ fecha: v.fecha, productoId: it.productoId, cant: -it.cant, tipo: 'venta' });
    return l.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, limite);
  }
  function itemMovStock(x, conProd = true) {
    const p = prod(x.productoId);
    const ref = x.tipo === 'recepcion' ? D.S.compras.find((c) => c.id === x.ref) : null;
    const det = [fechaCorta(x.fecha), TIPO_MOV[x.tipo] || x.tipo, ref ? provNombre(ref.proveedorId) : null, x.nota].filter(Boolean).map(esc).join(' · ');
    return `<li class="smov"><span class="desc"><b>${conProd ? esc(p ? p.nombre : '(producto borrado)') : esc(TIPO_MOV[x.tipo] || x.tipo)}</b><small>${det}</small></span>
      <span class="amt${x.cant < 0 ? ' neg' : ' pos'}">${x.cant > 0 ? '+' : '−'}${cant(Math.abs(x.cant), p?.unidad)}</span></li>`;
  }

  function renderStock() {
    const sm = stockMap(), ps = D.S.productos;
    let valor = 0, venta = 0, bajo = 0, sin = 0;
    for (const p of ps) {
      const s = sm[p.id] || 0;
      valor += Math.max(0, s) * (p.costo || 0);
      venta += Math.max(0, s) * (p.precio || 0);
      const e = estado(p, s);
      if (e === 'sin') sin++; else if (e === 'bajo') bajo++;
    }
    $('#stKpis').innerHTML =
      kpi('Plata en mercadería', money(valor), 'a precio de costo', true) +
      kpi('Si vendés todo', money(venta), valor && venta ? `Ganancia bruta ${money(venta - valor)}` : '') +
      kpi('Para reponer', String(bajo), 'debajo del mínimo') +
      kpi('Sin stock', String(sin), `de ${ps.length} productos`);

    const sel = $('#stFiltro'), cur = sel.value;
    const cats = [...new Set(ps.map((p) => p.categoria).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Todos</option><option value="reponer">Para reponer</option><option value="sin">Sin stock</option>' +
      cats.map((c) => `<option value="c:${esc(c)}">${esc(c)}</option>`).join('');
    sel.value = [...sel.options].some((o) => o.value === cur) ? cur : '';

    const q = norm($('#stBuscar').value), qc = $('#stBuscar').value.replace(/\s/g, '');
    let l = ps.map((p) => ({ p, s: sm[p.id] || 0 }));
    if (q) l = l.filter((x) => norm(x.p.nombre).includes(q) || (qc && (x.p.codigo || '').includes(qc)));
    const f = sel.value;
    if (f === 'reponer') l = l.filter((x) => estado(x.p, x.s)); else if (f === 'sin') l = l.filter((x) => x.s <= 0);
    else if (f.startsWith('c:')) l = l.filter((x) => x.p.categoria === f.slice(2));
    const rank = (x) => ({ sin: 0, bajo: 1 }[estado(x.p, x.s)] ?? 2);
    l.sort((a, b) => rank(a) - rank(b) || a.p.nombre.localeCompare(b.p.nombre, 'es'));
    $('#stLista').innerHTML = l.length ? l.map(itemProd).join('')
      : vacio(ps.length ? 'Ningún producto coincide.' : 'Todavía no cargaste productos. Sumalos de a uno, pegá una lista o cargá una factura con IA en Compras.', !ps.length && !D.S.movs.length);

    const ms = movsStock(12);
    $('#stMovs').innerHTML = ms.length ? ms.map((x) => itemMovStock(x)).join('') : vacio('Todavía no hay movimientos de stock.');
  }

  function bajarStockCSV() {
    const sm = stockMap();
    const rows = [['Producto', 'Código', 'Categoría', 'Unidad', 'Stock', 'Mínimo', 'Costo', 'Precio', 'Ganancia %', 'Valor a costo', 'Proveedor']];
    D.S.productos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).forEach((p) => {
      const s = sm[p.id] || 0;
      rows.push([p.nombre, p.codigo || '', p.categoria || '', p.unidad || 'u', s, p.minimo || 0, p.costo || 0, p.precio || 0,
        p.precio && p.costo ? Math.round(((p.precio - p.costo) / p.precio) * 100) : '', Math.round(Math.max(0, s) * (p.costo || 0)), provNombre(p.proveedorId)]
        .map((c) => (typeof c === 'number' ? String(c).replace('.', ',') : String(c))));
    });
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    descargar(csv, `stock_${hoyKey()}.csv`, 'text/csv;charset=utf-8');
    toast('Planilla de stock descargada.');
  }

  // ---------- Producto ----------
  let editProd = null, prodVolver = null;
  function abrirProd(id, preset = {}) {
    editProd = id ? prod(id) : null;
    const f = $('#formProd'); f.reset();
    llenarListas();
    const p = editProd || {};
    $('#prT').textContent = editProd ? 'Editar producto' : 'Nuevo producto';
    f.nombre.value = p.nombre || preset.nombre || '';
    f.codigo.value = p.codigo || preset.codigo || '';
    f.categoria.value = p.categoria || '';
    f.costo.value = p.costo ? String(p.costo).replace('.', ',') : '';
    f.precio.value = p.precio ? String(p.precio).replace('.', ',') : '';
    f.minimo.value = p.minimo || '';
    f.unidad.value = p.unidad || 'u';
    f.proveedor.innerHTML = opcionesProv(p.proveedorId || '').replace('<option value="__nuevo">+ Proveedor nuevo…</option>', '');
    $('.pr-stock').hidden = !!editProd;
    const s = editProd ? stockMap()[p.id] || 0 : 0;
    $('#prStockTxt').hidden = !editProd;
    if (editProd) $('#prStockTxt').innerHTML = `Stock actual: <b>${cant(s, p.unidad)}</b>. Para cambiarlo usá “Ajustar stock”.`;
    $('#prBorrar').hidden = $('#prAjustar').hidden = !editProd;
    // Código nuevo escaneado: ofrecer engancharlo a un producto de la lista que todavía no tiene código
    const sinCod = !editProd && preset.codigo ? D.S.productos.filter((x) => !x.codigo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) : [];
    $('#prVincular').hidden = !sinCod.length;
    f.elements.vincular.innerHTML = '<option value="">No, es un producto nuevo</option>' + sinCod.map((x) => `<option value="${x.id}">${esc(x.nombre)}</option>`).join('');
    margen();
    $('#dlgProd').showModal();
  }
  function margen() {
    const f = $('#formProd'), c = num(f.costo.value), p = num(f.precio.value);
    let t = '';
    if (c > 0 && p > 0) {
      const g = p - c;
      t = g > 0 ? `Ganás ${money(g)} por unidad (${Math.round((g / p) * 100)}% del precio, ${Math.round((g / c) * 100)}% sobre el costo).` : `Ojo: lo vendés ${g < 0 ? 'por debajo del' : 'al'} costo.`;
    } else if (c > 0) t = `Con 35% de ganancia, el precio sería ${money(redondeo(c / 0.65))}.`;
    $('#prMargen').textContent = t;
  }
  function guardarProd(e) {
    e.preventDefault();
    const f = $('#formProd');
    const codigo = f.codigo.value.replace(/\s/g, '');
    const vinc = !editProd && f.elements.vincular.value ? prod(f.elements.vincular.value) : null;
    if (vinc) {
      // Le guardamos el código escaneado al producto de la lista (y el precio/costo si los pusiste)
      if (D.S.productos.find((x) => x.codigo === codigo && x !== vinc)) { toast('Ese código ya es de otro producto.'); return; }
      vinc.codigo = codigo;
      const c2 = num(f.costo.value), p2 = num(f.precio.value);
      if (c2 > 0) vinc.costo = c2;
      if (p2 > 0) vinc.precio = p2;
      D.save();
      const volver = prodVolver; prodVolver = null;
      $('#dlgProd').close();
      toast(`Código guardado en ${vinc.nombre}.`);
      llenarListas();
      if (volver) volver(vinc);
      D.render();
      return;
    }
    const nombre = f.nombre.value.trim();
    if (!nombre) return;
    const dup = codigo && D.S.productos.find((x) => x.codigo === codigo && x !== editProd);
    if (dup) { toast(`Ese código ya es de ${dup.nombre}.`); return; }
    const p = editProd || { id: uid(), creado: new Date().toISOString() };
    const costo = num(f.costo.value), precio = num(f.precio.value), minimo = num(f.minimo.value);
    Object.assign(p, {
      nombre, codigo, categoria: f.categoria.value.trim(), unidad: f.unidad.value,
      costo: costo > 0 ? costo : 0, precio: precio > 0 ? precio : 0, minimo: minimo > 0 ? minimo : 0, proveedorId: f.proveedor.value || '',
    });
    if (!editProd) {
      D.S.productos.push(p);
      const st = numC(f.stock.value);
      if (st > 0) D.S.stock.push({ id: uid(), fecha: new Date().toISOString(), productoId: p.id, cant: st, tipo: 'inicial' });
    }
    D.save();
    const volver = prodVolver; prodVolver = null;
    $('#dlgProd').close();
    toast(editProd ? 'Producto actualizado.' : `${nombre} agregado.`);
    llenarListas();
    if (volver) volver(p);
    D.render();
  }

  // ---------- Ajuste de stock ----------
  let ajProd = null, ajTipo = 'conteo';
  const AJ = { conteo: ['Conté y hay', 'Cuántos hay ahora'], merma: ['Se perdió', 'Cuántos se perdieron, vencieron o rompieron'], entrada: ['Entró', 'Cuántos entraron sin factura'] };
  function abrirAjuste(id) {
    ajProd = prod(id); if (!ajProd) return;
    ajTipo = 'conteo';
    const f = $('#formAjuste'); f.reset();
    $('#ajsInfo').innerHTML = `<b>${esc(ajProd.nombre)}</b>: el sistema dice que hay ${cant(stockMap()[ajProd.id] || 0, ajProd.unidad)}.`;
    segAj();
    $('#dlgAjuste').showModal();
    setTimeout(() => f.cant.focus(), 30);
  }
  function segAj() {
    $('#ajsTipo').innerHTML = Object.entries(AJ).map(([k, [t]]) => `<button type="button" role="radio" aria-checked="${k === ajTipo}" data-ajtipo="${k}">${t}</button>`).join('');
    $('#ajsLbl').textContent = AJ[ajTipo][1];
  }
  function guardarAjuste(e) {
    e.preventDefault();
    const f = $('#formAjuste'), n = numC(f.cant.value);
    if (!(n >= 0) || (ajTipo !== 'conteo' && !(n > 0))) { toast('Poné una cantidad válida.'); return; }
    const actual = stockMap()[ajProd.id] || 0;
    const delta = ajTipo === 'conteo' ? n - actual : ajTipo === 'merma' ? -n : n;
    if (Math.abs(delta) < 1e-9) { $('#dlgAjuste').close(); toast('El stock ya estaba bien.'); return; }
    D.S.stock.push({ id: uid(), fecha: new Date().toISOString(), productoId: ajProd.id, cant: Math.round(delta * 1000) / 1000, tipo: ajTipo, nota: f.nota.value.trim() });
    D.save();
    $('#dlgAjuste').close();
    if ($('#dlgProd').open) $('#dlgProd').close();
    toast(ajTipo === 'conteo' ? `Listo: ${cant(n, ajProd.unidad)} de ${ajProd.nombre}.` : 'Stock ajustado.');
    D.render();
  }

  // ---------- Vista: Compras ----------
  const totalCompra = (c) => c.items.reduce((a, it) => a + it.cant * it.costo, 0);
  function renderCompras() {
    const d = inicioMes();
    const rec = D.S.compras.filter((c) => c.estado === 'recibido' && dayKey(c.fechaRecepcion || c.fecha) >= d);
    const pend = D.S.compras.filter((c) => c.estado === 'pedido');
    const deuda = D.S.proveedores.reduce((a, p) => a + Math.max(0, saldoProv(p.id).saldo), 0);
    const sm = stockMap();
    const reponer = D.S.productos.filter((p) => estado(p, sm[p.id] || 0)).length;
    $('#coKpis').innerHTML =
      kpi('Compraste este mes', money(rec.reduce((a, c) => a + c.total, 0)), `${rec.length} ${rec.length === 1 ? 'recepción' : 'recepciones'}`, true) +
      kpi('Pedidos por llegar', String(pend.length), pend.length ? money(pend.reduce((a, c) => a + c.total, 0)) : '') +
      kpi('Le debés a proveedores', money(deuda), '') +
      kpi('Para reponer', String(reponer), 'productos');

    // sugerido por proveedor
    const sug = sugerido();
    const grupos = {};
    for (const x of sug) (grupos[x.p.proveedorId || ''] ||= []).push(x);
    const gs = Object.entries(grupos).sort((a, b) => b[1].length - a[1].length);
    $('#coSug').innerHTML = gs.length ? gs.map(([pid, xs]) => `<li><button class="cli" type="button" data-sugped="${pid}">
      <span><b>${esc(pid ? provNombre(pid) : 'Sin proveedor asignado')}</b><small>${xs.slice(0, 4).map((x) => esc(x.p.nombre)).join(', ')}${xs.length > 4 ? ` y ${xs.length - 4} más` : ''}</small></span>
      <span class="amt">${xs.length} ${xs.length === 1 ? 'producto' : 'productos'} ›</span></button></li>`).join('')
      : vacio(D.S.productos.length ? 'No hace falta pedir nada por ahora. Tenés stock para la próxima visita de cada proveedor.' : 'Cuando cargues productos y ventas, acá te sugerimos qué pedir.');

    const f = $('#coFiltro').value;
    const l = D.S.compras.filter((c) => !f || c.estado === f).sort((a, b) => (b.fechaRecepcion || b.fecha).localeCompare(a.fechaRecepcion || a.fecha));
    $('#coLista').innerHTML = l.length ? l.map(itemCompra).join('') : vacio(D.S.compras.length ? 'No hay compras de ese tipo.' : 'Todavía no registraste compras. Cuando llegue mercadería, tocá “Recibir mercadería”.');
  }
  function itemCompra(c) {
    const pagoTxt = c.estado === 'recibido' ? (c.pago === 'cuenta' ? 'a cuenta' : c.pago === 'transferencia' ? 'pagada por transferencia' : 'pagada en efectivo') : 'por llegar';
    const det = [fechaCorta(c.fechaRecepcion || c.fecha), `${c.items.length} ${c.items.length === 1 ? 'producto' : 'productos'}`, c.comprobante, pagoTxt].filter(Boolean).map(esc).join(' · ');
    return `<li><button class="mov" type="button" data-compra="${c.id}">
      <span class="tag ${c.estado}">${c.estado === 'pedido' ? 'Pedido' : 'Recibido'}</span>
      <span class="desc"><b>${esc(provNombre(c.proveedorId))}</b><small>${det}</small></span>
      <span class="amt">${money(c.total)}</span></button></li>`;
  }

  // ---------- Compra: pedido o recepción ----------
  let coEdit = null, coEst = 'recibido', coPago = 'cuenta', coSoloVer = false;
  const PAGOS = { cuenta: 'Queda a cuenta', efectivo: 'Efectivo', transferencia: 'Transferencia' };

  function abrirCompra({ id, est = 'recibido', provId = '', items = null, datos = null } = {}) {
    coEdit = id ? D.S.compras.find((c) => c.id === id) : null;
    coSoloVer = coEdit?.estado === 'recibido';
    coEst = coEdit ? (coEdit.estado === 'pedido' && est === 'recibir' ? 'recibido' : coEdit.estado) : est;
    coPago = coEdit?.pago || 'cuenta';
    llenarListas();
    $('#coProv').innerHTML = opcionesProv(coEdit?.proveedorId ?? provId);
    // Un pedido que se recibe hoy entra con fecha de hoy (no la del día que se pidió)
    $('#coFecha').value = coEdit && coEdit.estado === 'pedido' ? hoyKey() : dayKey(coEdit ? coEdit.fechaRecepcion || coEdit.fecha : new Date());
    $('#coComp').value = coEdit?.comprobante || '';
    $('#coNota').value = coEdit?.nota || '';
    $('#coErr').textContent = '';
    $('#coLineas').innerHTML = '';
    const its = coEdit ? coEdit.items : items || [];
    its.forEach((it) => agregarLinea(it));
    if (!its.length && !coSoloVer) agregarLinea();
    if (datos) aplicarFactura(datos);
    segCompra();
    $('#formCompra').querySelectorAll('input, select').forEach((el) => { if (el.type !== 'checkbox') el.disabled = coSoloVer; });
    $('#dlgCompra').showModal();
  }

  function segCompra() {
    const ver = coSoloVer;
    $('#coT').textContent = ver ? 'Mercadería recibida' : coEst === 'pedido' ? (coEdit ? 'Pedido' : 'Nuevo pedido') : 'Recibir mercadería';
    $('#coEstado').hidden = ver;
    $('#coEstado').innerHTML = [['recibido', coEdit ? 'Ya llegó: recibir' : 'Llegó la mercadería'], ['pedido', coEdit ? 'Sigue pedido' : 'Es un pedido']]
      .map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === coEst}" data-coest="${k}">${t}</button>`).join('');
    $('#coIA').hidden = ver;
    $('.f-pago').hidden = coEst !== 'recibido';
    $('#coPago').innerHTML = Object.entries(PAGOS).map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === coPago}" data-copago="${k}"${ver ? ' disabled' : ''}>${t}</button>`).join('');
    $('#coPreciosL').hidden = coEst !== 'recibido' || ver;
    $('#coOk').hidden = ver;
    $('#coOk').textContent = coEst === 'recibido' ? 'Recibir y sumar al stock' : 'Guardar pedido';
    $('#coBorrar').hidden = !coEdit;
    $('#coBorrar').textContent = ver ? 'Anular recepción' : 'Borrar pedido';
    $('#coSugBtn').hidden = ver;
    $$('#formCompra .row-btns .btn').forEach((b) => { b.hidden = ver; });
    $$('#coLineas .lx').forEach((b) => { b.hidden = ver; });
    actualizarCompra();
  }

  function agregarLinea(it = {}) {
    const p = it.productoId ? prod(it.productoId) : null;
    const div = document.createElement('div');
    div.className = 'linea';
    div.innerHTML = `<span class="lp"><input class="l-prod" list="dlProds" aria-label="Producto" placeholder="Producto…" autocomplete="off" value="${esc(p ? p.nombre : it.nombre || '')}"><small class="l-info"></small></span>
      <input class="l-cant" inputmode="decimal" aria-label="Cantidad" autocomplete="off" value="${it.cant ? String(it.cant).replace('.', ',') : ''}" placeholder="0">
      <input class="l-costo" inputmode="decimal" aria-label="Costo por unidad" autocomplete="off" value="${it.costo ? String(r2(it.costo)).replace('.', ',') : ''}" placeholder="$">
      <span class="l-sub">$ 0</span>
      <button class="x lx" type="button" aria-label="Quitar">×</button>`;
    if (it.codigo) div.dataset.codigo = it.codigo;
    $('#coLineas').append(div);
    lineaInfo(div);
    return div;
  }
  function lineaInfo(div) {
    const txt = div.querySelector('.l-prod').value.trim();
    const p = buscarProd(txt);
    const info = div.querySelector('.l-info');
    if (!txt) info.textContent = '';
    else if (p) {
      const s = stockMap()[p.id] || 0;
      const c = num(div.querySelector('.l-costo').value);
      const sube = p.costo && c > p.costo * 1.005 ? ` · costo +${Math.round((c / p.costo - 1) * 100)}%` : '';
      info.textContent = `Hay ${cant(s, p.unidad)}${p.costo ? ` · último costo ${money(p.costo)}` : ''}${sube}`;
      info.className = 'l-info' + (sube ? ' sube' : '');
    } else { info.textContent = 'Producto nuevo: se agrega al guardar'; info.className = 'l-info nuevo'; }
  }
  function leerLineas() {
    return $$('#coLineas .linea').map((div) => {
      const nombre = div.querySelector('.l-prod').value.trim();
      const p = buscarProd(nombre);
      return { div, nombre: p ? p.nombre : nombre, productoId: p?.id || '', codigo: div.dataset.codigo || '', cant: numC(div.querySelector('.l-cant').value), costo: num(div.querySelector('.l-costo').value) };
    }).filter((l) => l.nombre);
  }
  function actualizarCompra() {
    let tot = 0;
    $$('#coLineas .linea').forEach((div) => {
      const c = numC(div.querySelector('.l-cant').value), u = num(div.querySelector('.l-costo').value);
      const sub = c > 0 && u > 0 ? c * u : 0;
      tot += sub;
      div.querySelector('.l-sub').textContent = money(sub);
    });
    $('#coTotal').textContent = money(tot);
    const pv = prov($('#coProv').value);
    const ls = leerLineas().filter((l) => l.cant > 0);
    const wa = pv && waNum(pv.tel) && coEst === 'pedido' && ls.length;
    $('#coWa').hidden = !wa;
    if (wa) {
      const msg = `Hola ${pv.nombre}, te paso el pedido de ${D.S.cfg.nombre || 'mi comercio'}:\n` + ls.map((l) => `• ${nq.format(l.cant)} × ${l.nombre}`).join('\n') + '\n¡Gracias!';
      $('#coWa').href = `https://wa.me/${waNum(pv.tel)}?text=${encodeURIComponent(msg)}`;
    }
  }

  function sumarSugerido() {
    const pid = $('#coProv').value;
    if (pid === '__nuevo') return;
    const ya = new Set(leerLineas().map((l) => l.productoId));
    const xs = sugerido(pid).filter((x) => !ya.has(x.p.id));
    if (!xs.length) { toast(pid ? 'No hay nada sugerido para este proveedor.' : 'No hay nada sugerido.'); return; }
    $$('#coLineas .linea').forEach((div) => { if (!div.querySelector('.l-prod').value.trim()) div.remove(); });
    xs.forEach((x) => agregarLinea({ productoId: x.p.id, cant: x.pedir, costo: x.p.costo }));
    actualizarCompra();
    toast(`Sumamos ${xs.length} ${xs.length === 1 ? 'producto' : 'productos'} sugeridos.`);
  }

  function aplicarFactura(d) {
    if (!d) return;
    // proveedor
    const cuit = (d.cuit || '').replace(/\D/g, '');
    let pv = D.S.proveedores.find((p) => cuit && (p.cuit || '').replace(/\D/g, '') === cuit) ||
      D.S.proveedores.find((p) => d.proveedor && (norm(p.nombre) === norm(d.proveedor) || norm(d.proveedor).includes(norm(p.nombre)) || norm(p.nombre).includes(norm(d.proveedor))));
    if (pv) $('#coProv').value = pv.id;
    else if (d.proveedor) {
      $('#coProv').innerHTML = opcionesProv('', `<option value="__crear" data-cuit="${esc(d.cuit || '')}">+ Crear “${esc(d.proveedor)}”</option>`);
      $('#coProv').value = '__crear';
      $('#coProv').dataset.crear = d.proveedor;
      $('#coProv').dataset.cuit = d.cuit || '';
    }
    if (d.comprobante) $('#coComp').value = d.comprobante;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '')) $('#coFecha').value = d.fecha;
    // renglones
    $$('#coLineas .linea').forEach((div) => { if (!div.querySelector('.l-prod').value.trim()) div.remove(); });
    let nuevos = 0;
    for (const it of d.items || []) {
      let p = it.producto_existente ? D.S.productos.find((x) => x.nombre === it.producto_existente) : null;
      if (!p && it.codigo) p = D.S.productos.find((x) => x.codigo && x.codigo === it.codigo.replace(/\s/g, ''));
      if (!p) p = D.S.productos.find((x) => norm(x.nombre) === norm(it.descripcion));
      if (!p) nuevos++;
      agregarLinea({ productoId: p?.id, nombre: p ? '' : it.descripcion, cant: it.cantidad, costo: it.costo_unitario, codigo: p ? '' : (it.codigo || '').replace(/\s/g, '') });
    }
    actualizarCompra();
    toast(`La IA leyó ${(d.items || []).length} renglones${nuevos ? `, ${nuevos} son productos nuevos` : ''}. Revisalos antes de guardar.`);
  }

  async function guardarCompra(e) {
    e.preventDefault();
    if (coSoloVer) return;
    const err = (t) => { $('#coErr').textContent = t; };
    const ls = leerLineas();
    if (!ls.length) return err('Agregá al menos un producto.');
    const mal = ls.find((l) => !(l.cant > 0));
    if (mal) return err(`Poné la cantidad de ${mal.nombre}.`);
    if (coEst === 'recibido') { const sc = ls.find((l) => !(l.costo >= 0) || Number.isNaN(l.costo)); if (sc) return err(`Poné el costo de ${sc.nombre}.`); }
    let provId = $('#coProv').value;
    if (provId === '__nuevo') return err('Elegí el proveedor o crealo.');
    if (provId === '__crear') {
      const pv = { id: uid(), nombre: $('#coProv').dataset.crear, cuit: $('#coProv').dataset.cuit || '', tel: '', rubro: '', cada: 7, nota: '' };
      D.S.proveedores.push(pv); provId = pv.id;
    }
    // productos nuevos
    for (const l of ls) {
      if (l.productoId) continue;
      const p = { id: uid(), nombre: l.nombre, codigo: l.codigo, categoria: '', unidad: 'u', costo: l.costo > 0 ? l.costo : 0, precio: 0, minimo: 0, proveedorId: provId, creado: new Date().toISOString() };
      if (p.costo) p.precio = redondeo(p.costo / 0.65);
      D.S.productos.push(p); l.productoId = p.id; l.nuevo = true;
    }
    const c = coEdit || { id: uid(), creado: new Date().toISOString() };
    const fd = fromKey($('#coFecha').value || hoyKey());
    const ahora = new Date();
    if ($('#coFecha').value === hoyKey()) fd.setHours(ahora.getHours(), ahora.getMinutes()); else fd.setHours(12);
    Object.assign(c, {
      proveedorId: provId, comprobante: $('#coComp').value.trim(), nota: $('#coNota').value.trim(),
      items: ls.map((l) => ({ productoId: l.productoId, cant: l.cant, costo: l.costo > 0 ? l.costo : 0 })),
    });
    c.total = totalCompra(c);
    if (!coEdit) { c.fecha = fd.toISOString(); D.S.compras.push(c); }
    let cambios = [];
    if (coEst === 'recibido') cambios = recibir(c, fd.toISOString(), $('#coPrecios').checked);
    else c.estado = 'pedido';
    D.save();
    $('#dlgCompra').close();
    llenarListas();
    D.render();
    const nuevos = ls.filter((l) => l.nuevo).length;
    if (coEst === 'recibido') {
      const lineas = [];
      if (cambios.length) lineas.push(`<p>Subieron ${cambios.length} ${cambios.length === 1 ? 'precio' : 'precios'}. Cambiá las etiquetas:</p><ul class="list">` +
        cambios.map((x) => `<li class="smov"><span class="desc"><b>${esc(x.p.nombre)}</b><small>costo ${money(x.ca)} → ${money(x.cn)}</small></span><span class="amt">${money(x.pa)} → <b>${money(x.pn)}</b></span></li>`).join('') + '</ul>');
      if (nuevos) lineas.push(`<p>Se agregaron ${nuevos} productos nuevos al stock con 35% de ganancia sugerida. Revisá sus precios en Stock.</p>`);
      if (lineas.length) infoDlg('Mercadería recibida', lineas.join(''));
      else toast(`Recibido: ${ls.length} productos sumados al stock.`);
    } else toast('Pedido guardado. Cuando llegue, abrilo y tocá “Ya llegó”.');
  }

  function recibir(c, fecha, subirPrecios) {
    c.estado = 'recibido';
    c.fechaRecepcion = fecha;
    c.pago = coPago;
    const cambios = [];
    for (const it of c.items) {
      const p = prod(it.productoId);
      if (!p) continue;
      const ca = p.costo || 0;
      if (subirPrecios && p.precio && ca && it.costo > ca * 1.005) {
        const mg = Math.max(0, (p.precio - ca) / p.precio);
        const pn = redondeo(it.costo / (1 - Math.min(mg, 0.9)));
        if (pn > p.precio) { cambios.push({ p, ca, cn: it.costo, pa: p.precio, pn }); p.precio = pn; }
      }
      if (it.costo > 0) p.costo = it.costo;
      if (!p.proveedorId) p.proveedorId = c.proveedorId;
      D.S.stock.push({ id: uid(), fecha, productoId: p.id, cant: it.cant, tipo: 'recepcion', ref: c.id });
    }
    if (coPago !== 'cuenta' && c.total > 0) {
      D.S.movs.push({
        id: uid(), tipo: 'gasto', medio: coPago, monto: c.total, fecha, categoria: catMercaderia(), clienteId: '',
        nota: `Compra a ${provNombre(c.proveedorId)}${c.comprobante ? ` (${c.comprobante})` : ''}`, proveedorId: c.proveedorId, compraId: c.id,
      });
    }
    return cambios;
  }

  async function borrarCompra() {
    if (!coEdit) return;
    const rec = coEdit.estado === 'recibido';
    const ok = await confirmar(rec ? 'Se anula la recepción: se resta la mercadería del stock y se borra el pago que se anotó con ella. Los precios no vuelven atrás.' : 'Se borra este pedido.');
    if (!ok) return;
    const id = coEdit.id;
    D.S.stock = D.S.stock.filter((x) => x.ref !== id);
    D.S.movs = D.S.movs.filter((m) => m.compraId !== id);
    D.S.compras = D.S.compras.filter((c) => c.id !== id);
    D.save();
    $('#dlgCompra').close();
    if ($('#dlgFichaProv').open) abrirFichaProv($('#dlgFichaProv').dataset.id);
    D.render();
    toast(rec ? 'Recepción anulada.' : 'Pedido borrado.');
  }

  // ---------- Vista: Proveedores ----------
  function renderProveedores() {
    const datos = D.S.proveedores.map((p) => ({ p, s: saldoProv(p.id) }));
    const deuda = datos.reduce((a, x) => a + Math.max(0, x.s.saldo), 0);
    const d = inicioMes();
    const mes = D.S.compras.filter((c) => c.estado === 'recibido' && dayKey(c.fechaRecepcion || c.fecha) >= d);
    const pagosMes = D.S.movs.filter((m) => m.tipo === 'gasto' && m.proveedorId && dayKey(m.fecha) >= d).reduce((a, m) => a + m.monto, 0);
    $('#pvKpis').innerHTML =
      kpi('Le debés en total', money(deuda), `a ${datos.filter((x) => x.s.saldo > 0).length} de ${datos.length} proveedores`, true) +
      kpi('Compraste este mes', money(mes.reduce((a, c) => a + c.total, 0))) +
      kpi('Pagaste este mes', money(pagosMes)) +
      kpi('Pedidos por llegar', String(D.S.compras.filter((c) => c.estado === 'pedido').length));
    const q = norm($('#pvBuscar').value);
    const l = datos.filter((x) => !q || norm(x.p.nombre).includes(q) || norm(x.p.rubro).includes(q))
      .sort((a, b) => b.s.saldo - a.s.saldo || a.p.nombre.localeCompare(b.p.nombre, 'es'));
    $('#pvLista').innerHTML = l.length ? l.map(({ p, s }) => `<li><button class="cli" type="button" data-fprov="${p.id}">
      <span><b>${esc(p.nombre)}</b><small>${[p.rubro, p.tel, p.cada ? `viene cada ${p.cada} días` : ''].filter(Boolean).map(esc).join(' · ') || 'Sin datos'}</small></span>
      <span class="amt${s.saldo > 0 ? '' : ' ok'}">${s.saldo > 0 ? money(s.saldo) : s.saldo < 0 ? `a favor ${money(-s.saldo)}` : 'Al día'}</span></button></li>`).join('')
      : vacio(D.S.proveedores.length ? 'Nadie coincide con la búsqueda.' : 'Todavía no cargaste proveedores. Se agregan solos cuando cargás una factura con IA.', !D.S.movs.length);
  }

  let editProv = null, provVolver = null;
  function abrirProv(id) {
    editProv = id ? prov(id) : null;
    const f = $('#formProv'); f.reset();
    $('#pvT').textContent = editProv ? 'Editar proveedor' : 'Nuevo proveedor';
    if (editProv) for (const k of ['nombre', 'tel', 'cuit', 'rubro', 'cada', 'nota']) f[k].value = editProv[k] || '';
    $('#pvBorrar').hidden = !editProv;
    $('#dlgProv').showModal();
  }
  function guardarProv(e) {
    e.preventDefault();
    const f = $('#formProv'), nombre = f.nombre.value.trim();
    if (!nombre) return;
    const p = editProv || { id: uid() };
    Object.assign(p, { nombre, tel: f.tel.value.trim(), cuit: f.cuit.value.trim(), rubro: f.rubro.value.trim(), cada: Math.max(0, parseInt(f.cada.value, 10) || 0) || 7, nota: f.nota.value.trim() });
    if (!editProv) D.S.proveedores.push(p);
    D.save();
    $('#dlgProv').close();
    toast(editProv ? 'Proveedor actualizado.' : `${nombre} agregado.`);
    if (provVolver) { const cb = provVolver; provVolver = null; cb(p); }
    if ($('#dlgFichaProv').open) abrirFichaProv(p.id);
    D.render();
  }

  function abrirFichaProv(id) {
    const p = prov(id); if (!p) return;
    const s = saldoProv(id);
    const sm = stockMap();
    const prods = D.S.productos.filter((x) => x.proveedorId === id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const compras = D.S.compras.filter((c) => c.proveedorId === id).sort((a, b) => (b.fechaRecepcion || b.fecha).localeCompare(a.fechaRecepcion || a.fecha));
    const pagos = D.S.movs.filter((m) => m.tipo === 'gasto' && m.proveedorId === id).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const wa = waNum(p.tel);
    const sug = sugerido(id);
    $('#fichaProv').innerHTML = `
      <div class="fhead"><div><p class="kicker">Proveedor</p><h2 id="fpT">${esc(p.nombre)}</h2>
        <p class="opt">${[p.rubro, p.tel, p.cuit ? 'CUIT ' + p.cuit : '', p.cada ? `viene cada ${p.cada} días` : ''].filter(Boolean).map(esc).join(' · ')}</p>
        ${p.nota ? `<p class="opt">${esc(p.nota)}</p>` : ''}</div>
        <button class="x" type="button" data-close aria-label="Cerrar">×</button></div>
      <div><p class="kicker">${s.saldo > 0 ? 'Le debés' : 'Saldo'}</p><div class="saldo ${s.saldo > 0 ? 'down' : 'up'}">${s.saldo > 0 ? money(s.saldo) : s.saldo < 0 ? `A favor ${money(-s.saldo)}` : 'Al día'}</div>
        <p class="opt">Le compraste ${money(s.comprado)} y le pagaste ${money(s.pagado)}.</p></div>
      <div class="fbtns">
        ${s.saldo > 0 ? `<button class="btn main" type="button" data-pagoprov="${id}">Registrar pago</button>` : ''}
        <button class="btn${s.saldo > 0 ? '' : ' main'}" type="button" data-recprov="${id}">Recibir mercadería</button>
        <button class="btn" type="button" data-pedprov="${id}">Armar pedido${sug.length ? ` (${sug.length} sugeridos)` : ''}</button>
        ${wa ? `<a class="btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <button class="btn" type="button" data-editprov="${id}">Editar</button>
      </div>
      <div><h3 class="ctitle">Compras</h3><ul class="list">${compras.length ? compras.slice(0, 12).map(itemCompra).join('') : vacio('Todavía no hay compras.')}</ul></div>
      ${pagos.length ? `<div><h3 class="ctitle">Pagos</h3><ul class="list">${pagos.slice(0, 8).map((m) => `<li class="smov"><span class="desc"><b>${esc(m.nota || 'Pago')}</b><small>${fechaCorta(m.fecha)} · ${esc(D.MEDIOS[m.medio] || m.medio)}</small></span><span class="amt">${money(m.monto)}</span></li>`).join('')}</ul></div>` : ''}
      <div><h3 class="ctitle">Productos que te vende (${prods.length})</h3><ul class="list">${prods.length ? prods.map((x) => itemProd({ p: x, s: sm[x.id] || 0 })).join('') : vacio('Asigná este proveedor en cada producto, o se asigna solo al recibir mercadería.')}</ul></div>`;
    $('#dlgFichaProv').dataset.id = id;
    if (!$('#dlgFichaProv').open) $('#dlgFichaProv').showModal();
  }

  let ppProv = null, ppMedio = 'efectivo';
  function abrirPagoProv(id) {
    ppProv = prov(id); if (!ppProv) return;
    const s = saldoProv(id).saldo;
    const f = $('#formPagoProv'); f.reset();
    $('#ppInfo').innerHTML = `${esc(ppProv.nombre)}${s > 0 ? `: le debés ${money(s)}.` : ''}`;
    f.monto.value = s > 0 ? String(Math.round(s)) : '';
    ppMedio = 'efectivo';
    segPP();
    $('#dlgPagoProv').showModal();
  }
  function segPP() {
    $('#ppMedio').innerHTML = ['efectivo', 'transferencia'].map((k) => `<button type="button" role="radio" aria-checked="${k === ppMedio}" data-ppmedio="${k}">${D.MEDIOS[k]}</button>`).join('');
  }
  function guardarPagoProv(e) {
    e.preventDefault();
    const f = $('#formPagoProv'), monto = num(f.monto.value);
    if (!(monto > 0)) { toast('Poné un monto mayor a cero.'); return; }
    D.S.movs.push({ id: uid(), tipo: 'gasto', medio: ppMedio, monto, fecha: new Date().toISOString(), categoria: catMercaderia(), clienteId: '', nota: f.nota.value.trim() || `Pago a ${ppProv.nombre}`, proveedorId: ppProv.id });
    D.save();
    $('#dlgPagoProv').close();
    toast(`Pago de ${money(monto)} a ${ppProv.nombre} guardado. También figura en la caja.`);
    if ($('#dlgFichaProv').open) abrirFichaProv(ppProv.id);
    D.render();
  }

  async function borrarProv() {
    if (!editProv) return;
    const s = saldoProv(editProv.id).saldo;
    if (!(await confirmar(`Se borra ${editProv.nombre}${s > 0 ? `, a quien le debés ${money(s)}` : ''}. Sus compras y productos quedan, sin proveedor.`))) return;
    const id = editProv.id;
    D.S.proveedores = D.S.proveedores.filter((p) => p.id !== id);
    D.S.productos.forEach((p) => { if (p.proveedorId === id) p.proveedorId = ''; });
    D.save();
    $('#dlgProv').close();
    if ($('#dlgFichaProv').open) $('#dlgFichaProv').close();
    D.render();
    toast('Proveedor borrado.');
  }

  // ---------- Ventas con productos ----------
  let vItems = [];
  function pintarVItems() {
    const sm = stockMap();
    $('#vItems').innerHTML = vItems.map((it, i) => {
      const p = prod(it.productoId);
      const queda = (sm[it.productoId] || 0) - it.cant + (it.yaContado || 0);
      const kg = p?.unidad === 'kg';
      return `<li><span class="desc"><b>${kg ? cant(it.cant, 'kg') + ' de' : nq.format(it.cant) + ' ×'} ${esc(p ? p.nombre : '(borrado)')}</b><small>${money(it.precio)} ${kg ? 'el kg' : 'c/u'}${queda < 0 ? ' · <span class="down">no alcanza el stock</span>' : ` · quedan ${cant(queda, p?.unidad)}`}</small></span>
        <span class="amt">${money(it.cant * it.precio)}</span><button class="x" type="button" data-vdel="${i}" aria-label="Quitar">×</button></li>`;
    }).join('');
  }
  function sumarItem(txt, n) {
    const p = buscarProd(txt);
    if (!p) {
      if (txt.trim()) toast('No encontramos ese producto. Cargalo en Stock.');
      return false;
    }
    // Venta por kilo: "0,5" son 500 g; "$2000" calcula los kilos con el precio del producto.
    let q;
    const raw = String(n ?? '').trim();
    if (raw.startsWith('$')) {
      if (!(p.precio > 0)) { toast(`${p.nombre} no tiene precio: poné la cantidad.`); return false; }
      q = Math.round((num(raw.slice(1)) / p.precio) * 1000) / 1000;
    } else { const r = cantDe(raw, p); q = r.q; if (r.aviso) toast(r.aviso); }
    if (!(q > 0)) q = 1;
    const ya = vItems.find((x) => x.productoId === p.id);
    if (ya) ya.cant = Math.round((ya.cant + q) * 1000) / 1000;
    else vItems.push({ productoId: p.id, cant: q, precio: p.precio || 0, costo: p.costo || 0 });
    $('#vBuscar').value = ''; $('#vCant').value = '1';
    pintarVItems();
    const tot = vItems.reduce((a, x) => a + x.cant * x.precio, 0);
    if (tot > 0) $('#inMonto').value = String(Math.round(tot * 100) / 100).replace('.', ',');
    if (!p.precio) toast(`${p.nombre} no tiene precio cargado. Poné el monto a mano.`);
    return true;
  }
  HOOKS.movAbrir.push((edit) => {
    llenarListas();
    vItems = edit?.items ? edit.items.map((x) => ({ ...x, yaContado: x.cant })) : [];
    $('#vBuscar').value = ''; $('#vCant').value = '1';
    pintarVItems();
  });
  HOOKS.movSegs.push((tipo) => { $('.f-items').hidden = tipo !== 'venta' || (!D.S.productos.length && !vItems.length); });
  HOOKS.movGuardar.push((extra, tipo) => {
    if ($('#vBuscar').value.trim()) sumarItem($('#vBuscar').value, $('#vCant').value);
    if (tipo === 'venta' && vItems.length) {
      extra.items = vItems.map(({ productoId, cant: c, precio, costo }) => ({ productoId, cant: c, precio, costo }));
      extra.notaItems = vItems.map((x) => `${nq.format(x.cant)} ${prod(x.productoId)?.nombre || ''}`).join(', ').slice(0, 80);
    } else extra.items = undefined;
  });

  // ---------- Alertas en Inicio ----------
  HOOKS.alertas.push((al) => {
    if (!D.S.productos.length) return;
    const sm = stockMap();
    const sin = D.S.productos.filter((p) => (sm[p.id] || 0) <= 0);
    const bajo = D.S.productos.filter((p) => estado(p, sm[p.id] || 0) === 'bajo');
    if (sin.length) al.push(['bad', `Sin stock: ${sin.slice(0, 3).map((p) => esc(p.nombre)).join(', ')}${sin.length > 3 ? ` y ${sin.length - 3} más` : ''}. <a href="#compras">Ver pedido sugerido</a>`]);
    if (bajo.length) al.push(['', `${bajo.length} ${bajo.length === 1 ? 'producto está' : 'productos están'} por debajo del mínimo. <a href="#compras">Armá el pedido</a>`]);
    const hoyD = new Date().getDay();
    const pend = D.S.compras.filter((c) => c.estado === 'pedido');
    if (pend.length) al.push(['', `Tenés ${pend.length} ${pend.length === 1 ? 'pedido' : 'pedidos'} por llegar. Cuando llegue, registralo en <a href="#compras">Compras</a>.`]);
    void hoyD;
  });

  // ---------- Reportes: productos ----------
  HOOKS.after.reportes = [() => {
    const [d, h] = D.rangoPeriodo($('#periodo').value);
    const v = vendidos(d, h);
    const e = Object.entries(v).sort((a, b) => b[1].monto - a[1].monto).slice(0, 8);
    $('#repProdCard').hidden = !e.length;
    if (!e.length) return;
    const max = e[0][1].monto;
    $('#repProd').innerHTML = e.map(([id, o]) => {
      const p = prod(id);
      const gan = o.costo ? o.monto - o.costo : null;
      return `<div class="hbar"><span>${esc(p ? p.nombre : '(borrado)')}</span><span class="track"><span class="fill" style="width:${(o.monto / max) * 100}%;display:block"></span></span><span class="num">${money(o.monto)}<small>${nq.format(Math.round(o.cant * 10) / 10)} u.${gan != null ? ` · ganás ${money(gan)}` : ''}</small></span></div>`;
    }).join('') + '<p class="opt small">Solo cuenta las ventas donde cargaste los productos.</p>';
  }, () => {
    // Pérdidas: lo que se tiró, venció o rompió, a precio de costo
    const [d, h] = D.rangoPeriodo($('#periodo').value);
    const m = {};
    for (const x of D.S.stock) {
      if (x.tipo !== 'merma') continue;
      const k = dayKey(x.fecha);
      if (k < d || k > h) continue;
      const o = m[x.productoId] || (m[x.productoId] = { cant: 0, plata: 0 });
      const p = prod(x.productoId);
      o.cant += -x.cant; o.plata += -x.cant * (p?.costo || 0);
    }
    const e = Object.entries(m).sort((a, b) => b[1].plata - a[1].plata || b[1].cant - a[1].cant);
    const card = $('#repMermaCard');
    card.hidden = !e.length;
    if (!e.length) return;
    const tot = e.reduce((a, [, o]) => a + o.plata, 0);
    const vd = D.totales(D.movsRango(d, h));
    const max = e[0][1].plata || 1;
    $('#repMerma').innerHTML = `<p class="hint">Perdiste <b>${money(tot)}</b> a precio de costo${vd.ventas ? ` (${Math.round((tot / vd.ventas) * 1000) / 10}% de lo que vendiste)` : ''}.</p>` +
      e.slice(0, 8).map(([id, o]) => { const p = prod(id); return `<div class="hbar"><span>${esc(p ? p.nombre : '(borrado)')}</span><span class="track"><span class="fill" style="width:${(o.plata / max) * 100}%;display:block"></span></span><span class="num">${money(o.plata)}<small>${cant(o.cant, p?.unidad)}</small></span></div>`; }).join('');
  }];

  // ---------- Merma del día ----------
  function abrirMerma() {
    if (!D.S.productos.length) { toast('Primero cargá productos en Stock.'); return; }
    llenarListas();
    const f = $('#formMerma'); f.reset();
    mermaHoy();
    $('#dlgMerma').showModal();
    setTimeout(() => f.prod.focus(), 30);
  }
  function guardarMerma(e) {
    e.preventDefault();
    const f = $('#formMerma'), p = buscarProd(f.prod.value);
    if (!p) { toast('No encontramos ese producto.'); return; }
    const n = f.cant.value.trim() ? cantDe(f.cant.value, p).q : NaN;
    if (!(n > 0)) { toast('Poné cuánto se perdió.'); return; }
    D.S.stock.push({ id: uid(), fecha: new Date().toISOString(), productoId: p.id, cant: -Math.round(n * 1000) / 1000, tipo: 'merma', nota: f.nota.value });
    D.save();
    toast(`Anotado: ${cant(n, p.unidad)} de ${p.nombre}${p.costo ? `, ${money(n * p.costo)} perdidos` : ''}.`);
    f.prod.value = ''; f.cant.value = ''; f.prod.focus();
    mermaHoy();
    D.render();
  }
  // Lo que se tiró hoy, para que el verdulero o el carnicero vea la cuenta antes de cerrar
  function mermaHoy() {
    const hoy = hoyKey(), m = {};
    for (const x of D.S.stock) {
      if (x.tipo !== 'merma' || dayKey(x.fecha) !== hoy) continue;
      m[x.productoId] = (m[x.productoId] || 0) - x.cant;
    }
    const e = Object.entries(m);
    const box = $('#mmHoy');
    if (!box) return;
    if (!e.length) { box.innerHTML = ''; return; }
    let tot = 0, sinCosto = 0;
    const l = e.map(([id, c]) => { const p = prod(id); if (p?.costo) tot += c * p.costo; else sinCosto++; return `${cant(c, p?.unidad)} de ${esc(p ? p.nombre : '(borrado)')}`; });
    box.innerHTML = `<b>Hoy se tiró:</b> ${l.join(', ')}.${tot ? ` Son <b>${money(tot)}</b> a precio de costo.` : ''}${sinCosto ? ` ${sinCosto === 1 ? 'Un producto no tiene' : sinCosto + ' productos no tienen'} costo cargado.` : ''}`;
  }

  // ---------- Lista de precios por WhatsApp ----------
  function listaPreciosWA(f = $('#stFiltro').value) {
    let ps = D.S.productos.filter((p) => p.precio > 0);
    if (f.startsWith('c:')) ps = ps.filter((p) => p.categoria === f.slice(2));
    else if (f === 'kg') ps = ps.filter((p) => p.unidad === 'kg');
    if (!ps.length) { toast('No hay productos con precio para mandar.'); return; }
    ps.sort((a, b) => (a.categoria || '').localeCompare(b.categoria || '', 'es') || a.nombre.localeCompare(b.nombre, 'es'));
    const hoy = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' });
    let txt = `*${D.S.cfg.nombre || 'Precios'}* · precios del ${hoy}\n`, cat = null;
    for (const p of ps) {
      if ((p.categoria || '') !== cat) { cat = p.categoria || ''; if (cat) txt += `\n*${cat}*\n`; }
      txt += `${p.nombre}: ${money(p.precio)}${p.unidad === 'kg' ? ' el kg' : p.unidad === 'lt' ? ' el litro' : ''}\n`;
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(txt.slice(0, 3500)), '_blank', 'noopener');
  }

  // ---------- Precios del día ----------
  // Para verdulerías y carnicerías: los precios cambian casi todos los días. Una pantalla para cambiarlos
  // de corrido y mandar la lista por WhatsApp a los clientes.
  let pzCambios = {};
  function abrirPreciosDia() {
    if (!D.S.productos.length) { toast('Primero cargá productos en Stock.'); return; }
    pzCambios = {};
    const sel = $('#pzFiltro');
    const cats = [...new Set(D.S.productos.map((p) => p.categoria).filter(Boolean))].sort();
    const hayKg = D.S.productos.some((p) => p.unidad === 'kg');
    sel.innerHTML = (hayKg ? '<option value="kg">Los que vendés por kilo</option>' : '') + '<option value="">Todos</option>' +
      cats.map((c) => `<option value="c:${esc(c)}">${esc(c)}</option>`).join('');
    sel.value = hayKg ? 'kg' : '';
    $('#pzBuscar').value = '';
    pintarPreciosDia();
    $('#dlgPreciosDia').showModal();
  }
  function pzLista() {
    const f = $('#pzFiltro').value, q = norm($('#pzBuscar').value);
    let ps = D.S.productos.slice();
    if (f === 'kg') ps = ps.filter((p) => p.unidad === 'kg');
    else if (f.startsWith('c:')) ps = ps.filter((p) => p.categoria === f.slice(2));
    if (q) ps = ps.filter((p) => norm(p.nombre).includes(q));
    return ps.sort((a, b) => (a.categoria || '').localeCompare(b.categoria || '', 'es') || a.nombre.localeCompare(b.nombre, 'es'));
  }
  function pintarPreciosDia() {
    const ps = pzLista();
    $('#pzLista').innerHTML = ps.length ? ps.map((p) => {
      const v = pzCambios[p.id] ?? (p.precio ? String(p.precio).replace('.', ',') : '');
      const por = p.unidad === 'kg' ? 'el kg' : p.unidad === 'lt' ? 'el litro' : 'c/u';
      const det = [p.precio ? `antes ${money(p.precio)} ${por}` : 'sin precio', p.costo ? `costo ${money(p.costo)}` : '', p.precioFecha ? `cambiado el ${fechaCorta(p.precioFecha)}` : ''].filter(Boolean).join(' · ');
      return `<li><span class="desc"><b>${esc(p.nombre)}</b><small>${det}</small></span>
        <input inputmode="decimal" autocomplete="off" data-pzid="${p.id}" value="${esc(v)}" placeholder="$" aria-label="Precio de ${esc(p.nombre)} ${por}"${pzCambios[p.id] !== undefined ? ' class="cambio"' : ''}></li>`;
    }).join('') : '<li class="empty">No hay productos con ese filtro.</li>';
    pzInfo();
  }
  function pzInfo() {
    const n = Object.keys(pzCambios).length;
    $('#pzInfo').textContent = n ? `${n} ${n === 1 ? 'precio cambiado' : 'precios cambiados'} sin guardar.` : 'Tocá un precio, escribí el nuevo y pasá al siguiente.';
  }
  function guardarPreciosDia() {
    let n = 0;
    const bajo = [];
    for (const [id, v] of Object.entries(pzCambios)) {
      const p = prod(id), x = num(v);
      if (!p || !(x > 0) || x === p.precio) continue;
      p.precio = r2(x); p.precioFecha = new Date().toISOString(); n++;
      if (p.costo && x < p.costo) bajo.push(p.nombre);
    }
    pzCambios = {};
    if (n) { D.save(); D.render(); }
    toast(n ? `Guardaste ${n} ${n === 1 ? 'precio' : 'precios'}.${bajo.length ? ` Ojo: ${bajo.slice(0, 2).join(', ')} ${bajo.length === 1 ? 'quedó' : 'quedaron'} por debajo del costo.` : ''}` : 'No cambiaste ningún precio.');
    return n;
  }

  // ---------- Cargar lista de productos ----------
  let liItems = [];
  function parseLocal(txt) {
    return txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const parts = l.split(/\t|;|\s\|\s/).map((x) => x.trim());
      let nombre = parts[0], nums = parts.slice(1).map(num).filter((n) => Number.isFinite(n));
      if (parts.length === 1) { // "Coca 1,5 L 2800 12": números al final
        const m = l.match(/^(.*?)((?:\s+\$?\d[\d.,]*){1,2})$/);
        if (m) { nombre = m[1].trim(); nums = m[2].trim().split(/\s+/).map((x) => num(x.replace('$', ''))); }
      }
      return { nombre, codigo: '', categoria: '', unidad: 'u', precio: nums[0] || 0, costo: 0, stock: nums[1] || 0, minimo: 0 };
    }).filter((x) => x.nombre);
  }
  const SCH_LISTA = {
    type: 'object', additionalProperties: false, required: ['productos'],
    properties: {
      productos: {
        type: 'array', items: {
          type: 'object', additionalProperties: false,
          required: ['nombre', 'codigo', 'categoria', 'unidad', 'precio', 'costo', 'stock', 'minimo'],
          properties: {
            nombre: { type: 'string' }, codigo: { type: 'string' }, categoria: { type: 'string' },
            unidad: { type: 'string', enum: ['u', 'kg', 'lt', 'paq'] },
            precio: { type: 'number' }, costo: { type: 'number' }, stock: { type: 'number' }, minimo: { type: 'number' },
          },
        },
      },
    },
  };
  const SYS_LISTA = 'Ordenás listas de productos de comercios de barrio de Argentina (almacenes, kioscos, verdulerías). Devolvé un producto por renglón, con nombre claro (marca, variedad y tamaño), categoría corta (Almacén, Bebidas, Lácteos, Limpieza, Golosinas, Fiambrería, Verdulería, Panadería, Perfumería, Cigarrillos u otra que corresponda), unidad de venta, precio de venta, costo, stock y stock mínimo. Si un dato no está, poné 0 o vacío; no inventes precios. Números como número (1.234,50 es 1234.5).';

  function pintarLista() {
    const existentes = new Set(D.S.productos.map((p) => norm(p.nombre)));
    $('#liPrev').innerHTML = liItems.length ? liItems.map((x, i) => `<li class="smov"><label class="chk"><input type="checkbox" data-lisel="${i}" ${x.on !== false ? 'checked' : ''}>
      <span class="desc"><b>${esc(x.nombre)}</b><small>${[x.categoria, x.precio ? 'precio ' + money(x.precio) : 'sin precio', x.costo ? 'costo ' + money(x.costo) : '', x.stock ? 'stock ' + nq.format(x.stock) : '', existentes.has(norm(x.nombre)) ? 'ya existe: se actualiza' : 'nuevo'].filter(Boolean).map(esc).join(' · ')}</small></span></label></li>`).join('')
      : '';
    const n = liItems.filter((x) => x.on !== false).length;
    $('#liOk').disabled = !n;
    $('#liOk').textContent = n ? `Agregar ${n} ${n === 1 ? 'producto' : 'productos'}` : 'Agregar';
  }
  function guardarLista(e) {
    e.preventDefault();
    let nuevos = 0, act = 0;
    for (const x of liItems.filter((x) => x.on !== false)) {
      let p = D.S.productos.find((y) => norm(y.nombre) === norm(x.nombre)) || (x.codigo && D.S.productos.find((y) => y.codigo === x.codigo));
      if (p) {
        if (x.precio > 0) p.precio = x.precio;
        if (x.costo > 0) p.costo = x.costo;
        if (x.categoria && !p.categoria) p.categoria = x.categoria;
        act++;
      } else {
        p = { id: uid(), nombre: x.nombre, codigo: (x.codigo || '').replace(/\s/g, ''), categoria: x.categoria || '', unidad: ['u', 'kg', 'lt', 'paq'].includes(x.unidad) ? x.unidad : 'u', precio: x.precio > 0 ? x.precio : 0, costo: x.costo > 0 ? x.costo : 0, minimo: x.minimo > 0 ? x.minimo : 0, proveedorId: '', creado: new Date().toISOString() };
        D.S.productos.push(p);
        if (x.stock > 0) D.S.stock.push({ id: uid(), fecha: new Date().toISOString(), productoId: p.id, cant: x.stock, tipo: 'inicial' });
        nuevos++;
      }
    }
    D.save();
    $('#dlgLista').close();
    llenarListas();
    D.render();
    toast(`${nuevos} productos nuevos${act ? ` y ${act} actualizados` : ''}.`);
  }

  // ---------- Preguntar a la IA ----------
  const PREGUNTAS = ['¿Qué tengo que pedir esta semana?', '¿Qué productos me dejan más ganancia?', '¿Qué casi no se vende?', '¿Cuánta plata tengo parada en mercadería?', '¿Cómo vengo este mes?'];
  function contextoNegocio() {
    const sm = stockMap(), h = hoyKey();
    const v30 = vendidos(dayKey(addDays(new Date(), -29)));
    const t30 = D.totales(D.movsRango(dayKey(addDays(new Date(), -29)), h));
    const tm = D.totales(D.movsRango(inicioMes(), h));
    return {
      comercio: D.S.cfg.nombre || 'Comercio', hoy: h,
      ventas_30_dias: Math.round(t30.ventas), gastos_30_dias: Math.round(t30.gastos), ventas_este_mes: Math.round(tm.ventas), gastos_este_mes: Math.round(tm.gastos),
      gastos_por_categoria_30_dias: t30.cats,
      productos: D.S.productos.slice(0, 400).map((p) => ({
        nombre: p.nombre, categoria: p.categoria, unidad: p.unidad, stock: Math.round((sm[p.id] || 0) * 100) / 100, minimo: p.minimo,
        costo: p.costo, precio: p.precio, vendido_30_dias: Math.round((v30[p.id]?.cant || 0) * 100) / 100, proveedor: p.proveedorId ? provNombre(p.proveedorId) : '',
      })),
      proveedores: D.S.proveedores.map((p) => ({ nombre: p.nombre, rubro: p.rubro, viene_cada_dias: p.cada, le_debe: Math.round(saldoProv(p.id).saldo) })),
      pedidos_por_llegar: D.S.compras.filter((c) => c.estado === 'pedido').map((c) => ({ proveedor: provNombre(c.proveedorId), total: Math.round(c.total), items: c.items.length })),
      nota: 'vendido_30_dias solo cuenta ventas donde se cargaron productos.',
    };
  }
  const mdLite = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#+\s*(.+)$/gm, '<b>$1</b>').replace(/^\s*[-•*]\s+/gm, '• ').replace(/\n/g, '<br>');
  async function preguntar(e) {
    e?.preventDefault();
    const q = $('#pqTexto').value.trim();
    if (!q) return;
    const out = $('#pqOut'), btn = $('#pqOk');
    out.hidden = false; out.innerHTML = '<p class="opt">Pensando…</p>';
    cargando(btn, true, 'Pensando…');
    try {
      const txt = await ia({
        system: 'Sos el asesor de un comercio de barrio en Mendoza, Argentina. Respondé en español rioplatense, simple y directo, como un amigo que sabe de números. Usá los datos que te paso y nombrá productos y montos concretos. Máximo 180 palabras. Si los datos no alcanzan para responder bien, decilo y sugerí qué cargar en la app. No uses tablas.',
        content: [{ type: 'text', text: `Datos del negocio (JSON):\n${JSON.stringify(contextoNegocio())}\n\nPregunta: ${q}` }],
        maxTokens: 6000,
      });
      out.innerHTML = mdLite(txt.trim());
    } catch (err) {
      out.innerHTML = err.message ? `<p class="down">${esc(err.message)}</p>` : '';
      if (!err.message) out.hidden = true;
    } finally { cargando(btn, false); }
  }

  // ---------- Qué mirar primero (IA) ----------
  // Las 3 cosas que más plata mueven este mes. Se guarda la última respuesta para no gastar IA cada vez que se abre Reportes.
  const PLAN_KEY = 'ddm-ia-plan';
  const SCH_PLAN = {
    type: 'object', additionalProperties: false, required: ['prioridades'],
    properties: {
      prioridades: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          required: ['titulo', 'que_hacer', 'por_que', 'plata_en_juego'],
          properties: {
            titulo: { type: 'string', description: 'Máximo 8 palabras' },
            que_hacer: { type: 'string', description: 'Una acción concreta para esta semana, con productos y montos' },
            por_que: { type: 'string', description: 'El dato que lo justifica, en una oración' },
            plata_en_juego: { type: 'number', description: 'Pesos por mes que se ganan o se dejan de perder. 0 si no se puede estimar' },
          },
        },
      },
    },
  };

  function contextoPlan() {
    const h = hoyKey(), d30 = dayKey(addDays(new Date(), -29));
    const ant = D.totales(D.movsRango(dayKey(addDays(new Date(), -59)), dayKey(addDays(new Date(), -30))));
    const t30 = D.totales(D.movsRango(d30, h));
    // Fiado: solo totales, sin nombres de clientes
    const sal = {};
    for (const m of D.S.movs.slice().sort((a, b) => a.fecha.localeCompare(b.fecha))) {
      if (!m.clienteId) continue;
      const o = sal[m.clienteId] || (sal[m.clienteId] = { saldo: 0, desde: null });
      if (m.tipo === 'venta' && m.medio === 'fiado') { if (o.saldo <= 0) o.desde = m.fecha; o.saldo += m.monto; }
      else if (m.tipo === 'cobro') { o.saldo -= m.monto; if (o.saldo <= 0) o.desde = null; }
    }
    const deudas = Object.values(sal).filter((o) => o.saldo > 0);
    const viejas = deudas.filter((o) => o.desde && (Date.now() - new Date(o.desde)) / 864e5 >= 30);
    let merma = 0;
    for (const x of D.S.stock) if (x.tipo === 'merma' && dayKey(x.fecha) >= d30) merma += -x.cant * (prod(x.productoId)?.costo || 0);
    const v30 = vendidos(d30);
    const bajoCosto = D.S.productos.filter((p) => p.costo > 0 && p.precio > 0 && p.precio <= p.costo).map((p) => p.nombre);
    const ganancia = Object.entries(v30).filter(([, o]) => o.costo > 0)
      .map(([id, o]) => ({ nombre: prod(id)?.nombre || '(borrado)', vendido: Math.round(o.monto), ganancia: Math.round(o.monto - o.costo), margen_pct: Math.round(((o.monto - o.costo) / o.monto) * 100) }))
      .sort((a, b) => b.vendido - a.vendido).slice(0, 40);
    return {
      ...contextoNegocio(),
      ventas_30_dias_anteriores: Math.round(ant.ventas),
      cantidad_ventas_30_dias: t30.nVentas, ticket_promedio: Math.round(t30.ticket),
      cobros_por_medio_30_dias: Object.fromEntries(Object.entries(t30.medios).map(([k, v]) => [k, Math.round(v)])),
      retiros_del_duenio_30_dias: Math.round(t30.retiros),
      fiado: {
        total_en_la_calle: Math.round(deudas.reduce((a, o) => a + o.saldo, 0)), clientes_que_deben: deudas.length,
        deudas_de_mas_de_30_dias: Math.round(viejas.reduce((a, o) => a + o.saldo, 0)), clientes_con_deuda_vieja: viejas.length,
        fiado_30_dias: Math.round(t30.fiado), cobrado_30_dias: Math.round(t30.cobros),
      },
      merma_30_dias_a_costo: Math.round(merma),
      productos_vendidos_por_debajo_del_costo: bajoCosto,
      ganancia_por_producto_30_dias: ganancia,
      a_reponer: sugerido().slice(0, 30).map((x) => ({ nombre: x.p.nombre, stock: x.s, pedir: x.pedir })),
    };
  }

  function pintarPlan(r) {
    const out = $('#repIAout'), info = $('#repIAinfo'), btn = $('#repIAbtn');
    if (!r?.prioridades?.length) { out.hidden = true; return; }
    out.hidden = false;
    out.innerHTML = r.prioridades.slice(0, 3).map((x) => `<li><b>${esc(x.titulo)}</b>` +
      (x.plata_en_juego > 0 ? ` <span class="tag pedido">${money(x.plata_en_juego)} por mes</span>` : '') +
      `<p>${esc(x.que_hacer)}</p><p class="opt small">${esc(x.por_que)}</p></li>`).join('');
    info.textContent = `Armado el ${fechaLarga(r.fecha)} con los últimos 30 días.`;
    btn.textContent = 'Actualizar';
  }

  async function armarPlan() {
    const btn = $('#repIAbtn');
    if (!D.S.movs.some((m) => m.tipo === 'venta')) { toast('Primero cargá algunas ventas.'); return; }
    cargando(btn, true, 'Pensando…');
    try {
      const r = await ia({
        system: 'Sos el asesor de un comercio de barrio en Mendoza, Argentina. Con los datos del negocio, elegí las 3 acciones que más plata le hacen ganar o dejar de perder este mes, ordenadas de mayor a menor plata en juego. ' +
          'Cada acción tiene que ser concreta y hacerse esta semana: nombrá productos, montos y porcentajes reales de los datos. Escribí en español rioplatense, simple, como un amigo que sabe de números, sin palabras técnicas. ' +
          'Mirá sobre todo: productos con poco margen o por debajo del costo, fiado viejo, merma, productos que se venden mucho y están por quedarse sin stock, y caída de ventas. ' +
          'No inventes datos. Si falta información para algo importante (por ejemplo, productos sin costo cargado), una de las acciones puede ser cargarla. Estimá plata_en_juego por mes de forma conservadora.',
        content: [{ type: 'text', text: `Datos del negocio (JSON):\n${JSON.stringify(contextoPlan())}` }],
        schema: SCH_PLAN, maxTokens: 8000,
      });
      r.fecha = new Date().toISOString();
      try { localStorage.setItem(PLAN_KEY, JSON.stringify(r)); } catch { /* sin almacenamiento */ }
      pintarPlan(r);
    } catch (err) {
      if (err.message) toast(err.message);
    } finally { cargando(btn, false); pintarPlan(JSON.parse(localStorage.getItem(PLAN_KEY) || 'null')); }
  }
  HOOKS.after.reportes.push(() => { try { pintarPlan(JSON.parse(localStorage.getItem(PLAN_KEY) || 'null')); } catch { /* nada guardado */ } });

  // ---------- Demo ----------
  HOOKS.demo.push((r) => {
    const S = D.S;
    const P = (n) => Math.round(n / 10) * 10;
    const provs = [
      ['Distribuidora Cuyo', 'Almacén y limpieza', '261 4251234', 7],
      ['Bebidas Andinas', 'Bebidas', '261 4987654', 7],
      ['Lácteos del Valle', 'Lácteos y fiambres', '261 5123456', 3],
      ['Golosinas Mendoza', 'Kiosco', '', 14],
    ].map(([nombre, rubro, tel, cada], i) => ({ id: uid() + 'pv' + i, nombre, rubro, tel, cada, cuit: '', nota: '' }));
    // nombre, categoría, unidad, costo, proveedor, mínimo, popularidad
    const L = [
      ['Yerba Playadito 1 kg', 'Almacén', 'u', 3900, 0, 6, 5], ['Azúcar Ledesma 1 kg', 'Almacén', 'u', 1050, 0, 8, 4], ['Fideos Matarazzo 500 g', 'Almacén', 'u', 1250, 0, 10, 4],
      ['Arroz Gallo 1 kg', 'Almacén', 'u', 1600, 0, 6, 3], ['Aceite Cocinero 900 ml', 'Almacén', 'u', 2600, 0, 4, 3], ['Harina Pureza 1 kg', 'Almacén', 'u', 900, 0, 6, 2],
      ['Puré de tomate Arcor', 'Almacén', 'u', 700, 0, 8, 3], ['Lavandina Ayudín 1 L', 'Limpieza', 'u', 950, 0, 4, 2], ['Detergente Magistral 500 ml', 'Limpieza', 'u', 2100, 0, 3, 2],
      ['Papel higiénico Higienol x4', 'Limpieza', 'u', 2300, 0, 4, 2],
      ['Coca-Cola 1,5 L', 'Bebidas', 'u', 1900, 1, 12, 6], ['Agua Villavicencio 2 L', 'Bebidas', 'u', 1100, 1, 8, 4], ['Cerveza Andes 1 L', 'Bebidas', 'u', 2400, 1, 12, 5],
      ['Fernet Branca 750 ml', 'Bebidas', 'u', 11500, 1, 2, 2], ['Jugo Baggio 1 L', 'Bebidas', 'u', 950, 1, 6, 2],
      ['Leche La Serenísima 1 L', 'Lácteos', 'u', 1150, 2, 12, 6], ['Yogur Ser 1 kg', 'Lácteos', 'u', 2200, 2, 4, 2], ['Queso cremoso', 'Fiambrería', 'kg', 7800, 2, 2, 3],
      ['Jamón cocido', 'Fiambrería', 'kg', 9800, 2, 1.5, 3], ['Manteca La Serenísima 200 g', 'Lácteos', 'u', 2400, 2, 4, 2],
      ['Alfajor Jorgito', 'Golosinas', 'u', 450, 3, 24, 5], ['Chicles Beldent', 'Golosinas', 'u', 380, 3, 20, 3], ['Galletitas Oreo 118 g', 'Golosinas', 'u', 1150, 3, 10, 3],
      ['Pan francés', 'Panadería', 'kg', 1800, -1, 3, 6],
    ];
    const prods = L.map(([nombre, categoria, unidad, costo, pi, minimo, pop], i) => ({
      id: uid() + 'pr' + i, nombre, categoria, unidad, costo, precio: P(costo / (0.6 + r() * 0.12)), minimo,
      proveedorId: pi >= 0 ? provs[pi].id : '', codigo: unidad === 'u' ? '779' + String(1000000000 + Math.floor(r() * 8999999999)).slice(0, 10) : '', pop,
    }));
    const peso = prods.flatMap((p) => Array(p.pop).fill(p));
    // productos en parte de las ventas del último mes
    const desde = dayKey(addDays(new Date(), -30));
    const vendido = {};
    for (const m of S.movs) {
      if (m.tipo !== 'venta' || dayKey(m.fecha) < desde || r() > 0.5) continue;
      const n = 1 + Math.floor(r() * 3), items = [];
      for (let i = 0; i < n; i++) {
        const p = peso[Math.floor(r() * peso.length)];
        if (items.some((x) => x.productoId === p.id)) continue;
        const c = p.unidad === 'kg' ? [0.25, 0.5, 1][Math.floor(r() * 3)] : 1 + Math.floor(r() * r() * 3);
        items.push({ productoId: p.id, cant: c, precio: p.precio, costo: p.costo });
        vendido[p.id] = (vendido[p.id] || 0) + c;
      }
      m.items = items;
      m.monto = Math.round(items.reduce((a, x) => a + x.cant * x.precio, 0));
      m.nota = items.map((x) => `${nq.format(x.cant)} ${prods.find((p) => p.id === x.productoId).nombre}`).join(', ').slice(0, 80);
    }
    // compras recibidas y un pedido
    const compras = [], stock = [], movs = [];
    const recibido = {};
    provs.forEach((pv, i) => {
      const suyos = prods.filter((p) => p.proveedorId === pv.id);
      [20, 9].forEach((dias, k) => {
        const f = addDays(new Date(), -dias - i); f.setHours(10, 15);
        const items = suyos.filter(() => r() < 0.8).map((p) => ({ productoId: p.id, cant: p.unidad === 'kg' ? 3 : Math.max(6, Math.round(p.minimo * 1.5)), costo: Math.round(p.costo * (k ? 1 : 0.94)) }));
        if (!items.length) return;
        const c = { id: uid() + 'co' + i + k, proveedorId: pv.id, fecha: f.toISOString(), fechaRecepcion: f.toISOString(), estado: 'recibido', comprobante: `R-0001-${String(4500 + i * 37 + k * 11)}`, nota: '', items, pago: k === 0 || i === 3 ? 'transferencia' : 'cuenta' };
        c.total = Math.round(items.reduce((a, x) => a + x.cant * x.costo, 0));
        compras.push(c);
        items.forEach((x) => { stock.push({ id: uid() + 'sr', fecha: c.fechaRecepcion, productoId: x.productoId, cant: x.cant, tipo: 'recepcion', ref: c.id }); recibido[x.productoId] = (recibido[x.productoId] || 0) + x.cant; });
        if (c.pago !== 'cuenta') movs.push({ id: uid() + 'cp', tipo: 'gasto', medio: c.pago, monto: c.total, fecha: c.fechaRecepcion, categoria: 'Mercadería', clienteId: '', nota: `Compra a ${pv.nombre} (${c.comprobante})`, proveedorId: pv.id, compraId: c.id });
      });
    });
    // un pago parcial a Bebidas Andinas
    const fp = addDays(new Date(), -4); fp.setHours(11, 0);
    movs.push({ id: uid() + 'pp', tipo: 'gasto', medio: 'efectivo', monto: 60000, fecha: fp.toISOString(), categoria: 'Mercadería', clienteId: '', nota: 'Pago a cuenta', proveedorId: provs[1].id });
    // stock inicial para que unos queden en cero y otros bajos
    const f0 = addDays(new Date(), -31); f0.setHours(8, 0);
    prods.forEach((p, i) => {
      const objetivo = i % 9 === 3 ? 0 : i % 5 === 1 ? Math.max(0, p.minimo - 1) : p.minimo + Math.round(p.minimo * (0.5 + r() * 2));
      const ini = Math.round(((vendido[p.id] || 0) + objetivo - (recibido[p.id] || 0)) * 100) / 100;
      if (ini > 0) stock.push({ id: uid() + 'si', fecha: f0.toISOString(), productoId: p.id, cant: ini, tipo: 'inicial' });
      delete p.pop;
    });
    const pedProv = provs[2];
    const fped = new Date(); fped.setHours(9, 30);
    const pitems = prods.filter((p) => p.proveedorId === pedProv.id).slice(0, 3).map((p) => ({ productoId: p.id, cant: p.unidad === 'kg' ? 2 : 12, costo: p.costo }));
    compras.push({ id: uid() + 'ped', proveedorId: pedProv.id, fecha: fped.toISOString(), estado: 'pedido', comprobante: '', nota: '', items: pitems, total: Math.round(pitems.reduce((a, x) => a + x.cant * x.costo, 0)) });
    // las compras de mercadería sueltas del ejemplo viejo se reemplazan por estas
    S.movs = S.movs.filter((m) => !(m.tipo === 'gasto' && m.categoria === 'Mercadería')).concat(movs);
    Object.assign(S, { productos: prods, proveedores: provs, compras, stock });
  });

  // ---------- Registro de vistas ----------
  Object.assign(RENDER, { stock: renderStock, compras: renderCompras, proveedores: renderProveedores });
  Object.assign(TITULOS, { stock: 'Stock', compras: 'Compras', proveedores: 'Proveedores' });

  // ---------- Eventos ----------
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button, a, input[type="checkbox"]');
    if (!t) return;
    if (t.closest('#dlgMas') && (t.matches('[data-action]') || t.matches('a'))) $('#dlgMas').close();
    if (t.dataset.prod) { abrirProd(t.dataset.prod); return; }
    if (t.dataset.compra) { abrirCompra({ id: t.dataset.compra }); return; }
    if (t.dataset.fprov) { abrirFichaProv(t.dataset.fprov); return; }
    if (t.dataset.editprov) { abrirProv(t.dataset.editprov); return; }
    if (t.dataset.pagoprov) { abrirPagoProv(t.dataset.pagoprov); return; }
    if (t.dataset.recprov) { abrirCompra({ est: 'recibido', provId: t.dataset.recprov }); return; }
    if (t.dataset.pedprov !== undefined) { const id = t.dataset.pedprov; abrirCompra({ est: 'pedido', provId: id, items: sugerido(id).map((x) => ({ productoId: x.p.id, cant: x.pedir, costo: x.p.costo })) }); return; }
    if (t.dataset.sugped !== undefined) { const id = t.dataset.sugped; abrirCompra({ est: 'pedido', provId: id, items: sugerido(id).map((x) => ({ productoId: x.p.id, cant: x.pedir, costo: x.p.costo })) }); return; }
    if (t.dataset.ajtipo) { ajTipo = t.dataset.ajtipo; segAj(); return; }
    if (t.dataset.coest) { coEst = t.dataset.coest; segCompra(); return; }
    if (t.dataset.copago) { coPago = t.dataset.copago; segCompra(); return; }
    if (t.dataset.ppmedio) { ppMedio = t.dataset.ppmedio; segPP(); return; }
    if (t.dataset.vdel !== undefined) { vItems.splice(Number(t.dataset.vdel), 1); pintarVItems(); const tot = vItems.reduce((a, x) => a + x.cant * x.precio, 0); if (tot > 0) $('#inMonto').value = String(Math.round(tot * 100) / 100).replace('.', ','); return; }
    if (t.dataset.lisel !== undefined) { liItems[Number(t.dataset.lisel)].on = t.checked; const n = liItems.filter((x) => x.on !== false).length; $('#liOk').disabled = !n; $('#liOk').textContent = n ? `Agregar ${n} ${n === 1 ? 'producto' : 'productos'}` : 'Agregar'; return; }
    if (t.classList.contains('lx')) { t.closest('.linea').remove(); actualizarCompra(); return; }
    if (t.classList.contains('chip')) { $('#pqTexto').value = t.textContent; preguntar(); return; }
    const a = t.dataset.action;
    if (!a) return;
    switch (a) {
      case 'mas': $('#dlgMas').showModal(); break;
      case 'prod-nuevo': abrirProd(); break;
      case 'st-csv': bajarStockCSV(); break;
      case 'st-merma': abrirMerma(); break;
      case 'ia-plan': armarPlan(); break;
      case 'st-precios': listaPreciosWA(); break;
      case 'st-precios-dia': abrirPreciosDia(); break;
      case 'pz-wa': { guardarPreciosDia(); const f = $('#pzFiltro').value; $('#dlgPreciosDia').close(); listaPreciosWA(f); break; }
      case 'st-scan': { const c = await escanear(); if (c) { const p = buscarProd(c); if (p) abrirProd(p.id); else { toast('Código nuevo: cargá el producto.'); abrirProd(null, { codigo: c }); } } break; }
      case 'pr-scan': { const c = await escanear(); if (c) $('#formProd').codigo.value = c; break; }
      case 'v-scan': { const c = await escanear(); if (c) sumarItem(c, 1); break; }
      case 'v-add': sumarItem($('#vBuscar').value, $('#vCant').value); break;
      case 'recepcion': abrirCompra({ est: 'recibido' }); break;
      case 'pedido': abrirCompra({ est: 'pedido' }); break;
      case 'co-linea': { const d = agregarLinea(); d.querySelector('.l-prod').focus(); break; }
      case 'co-sug': sumarSugerido(); break;
      case 'co-scan': {
        const c = await escanear();
        if (!c) break;
        const p = buscarProd(c);
        const vacia = $$('#coLineas .linea').find((d) => !d.querySelector('.l-prod').value.trim());
        if (vacia) vacia.remove();
        const d = agregarLinea(p ? { productoId: p.id, costo: p.costo } : { nombre: '', codigo: c });
        if (!p) { d.querySelector('.l-prod').placeholder = 'Nombre del producto nuevo'; d.querySelector('.l-prod').focus(); toast('Código nuevo: escribí el nombre.'); }
        else d.querySelector('.l-cant').focus();
        actualizarCompra();
        break;
      }
      case 'ia-factura': { const d = await leerFactura(t); if (d) aplicarFactura(d); break; }
      case 'ia-factura-nueva': {
        const d = await leerFactura(t);
        if (d) abrirCompra({ est: 'recibido', datos: d });
        break;
      }
      case 'prov-nuevo': abrirProv(); break;
      case 'lista': {
        liItems = []; $('#liTexto').value = '';
        const SU = window.DDM_SURTIDOS || {}, sel = $('#liRubro');
        sel.innerHTML = '<option value="">Elegí tu rubro…</option>' + Object.entries(SU).map(([k, v]) => `<option value="${k}">${esc(v.nombre)}</option>`).join('');
        // Si la cuenta tiene rubro, lo dejamos elegido
        let rubro = '';
        try { rubro = (JSON.parse(localStorage.getItem('ddm-nube-comercio')) || {}).rubro || ''; } catch {}
        const mapa = { 'Almacén': 'almacen', 'Kiosco': 'kiosco', 'Verdulería': 'verduleria', 'Carnicería': 'carniceria', 'Panadería': 'panaderia' };
        if (mapa[rubro]) sel.value = mapa[rubro];
        $('.surtido-box').hidden = !Object.keys(SU).length;
        pintarLista(); $('#dlgLista').showModal(); break;
      }
      case 'li-surtido': {
        const su = (window.DDM_SURTIDOS || {})[$('#liRubro').value];
        if (!su) { toast('Elegí tu rubro primero.'); break; }
        liItems = su.items.map((x) => ({ nombre: x.nombre, codigo: '', categoria: x.categoria, unidad: x.unidad, precio: 0, costo: 0, stock: 0, minimo: 0 }));
        pintarLista();
        toast(`${liItems.length} productos. Destildá los que no vendés y tocá Agregar.`);
        break;
      }
      case 'li-leer': liItems = parseLocal($('#liTexto').value); pintarLista(); if (!liItems.length) toast('Escribí o pegá al menos un producto.'); break;
      case 'li-ia': case 'li-foto': {
        let content;
        if (a === 'li-foto') {
          const file = await elegirArchivo(); if (!file) break;
          try { content = [await archivoABloque(file), { type: 'text', text: 'Pasá esta lista de precios o de productos a la lista ordenada.' }]; } catch (err) { toast(err.message); break; }
        } else {
          const txt = $('#liTexto').value.trim(); if (!txt) { toast('Primero pegá la lista.'); break; }
          content = [{ type: 'text', text: txt }];
        }
        cargando(t, true, 'Ordenando…');
        try { const res = await ia({ system: SYS_LISTA, content, schema: SCH_LISTA }); liItems = res.productos || []; pintarLista(); }
        catch (err) { if (err.message) toast(err.message); }
        finally { cargando(t, false); }
        break;
      }
      case 'preguntar':
        $('#pqChips').innerHTML = PREGUNTAS.map((q) => `<button type="button" class="chip">${esc(q)}</button>`).join('');
        $('#pqOut').hidden = true; $('#pqTexto').value = '';
        $('#dlgPreg').showModal();
        break;
    }
  });

  $('#formProd').addEventListener('submit', guardarProd);
  $('#formProd').addEventListener('input', (e) => { if (e.target.name === 'costo' || e.target.name === 'precio') margen(); });
  $('#prBorrar').addEventListener('click', async () => {
    if (!editProd) return;
    if (!(await confirmar(`Se borra ${editProd.nombre} y su historial de stock. Las ventas quedan en la caja.`))) return;
    const id = editProd.id;
    D.S.productos = D.S.productos.filter((p) => p.id !== id);
    D.S.stock = D.S.stock.filter((x) => x.productoId !== id);
    D.save(); $('#dlgProd').close(); llenarListas(); D.render(); toast('Producto borrado.');
  });
  $('#prAjustar').addEventListener('click', () => { if (editProd) abrirAjuste(editProd.id); });
  $('#formAjuste').addEventListener('submit', guardarAjuste);
  $('#formMerma').addEventListener('submit', guardarMerma);
  $('#formPreciosDia').addEventListener('submit', (e) => { e.preventDefault(); guardarPreciosDia(); $('#dlgPreciosDia').close(); });
  $('#pzLista').addEventListener('input', (e) => {
    const id = e.target.dataset.pzid;
    if (!id) return;
    const p = prod(id), x = num(e.target.value);
    if (p && x === p.precio) delete pzCambios[id]; else pzCambios[id] = e.target.value;
    e.target.classList.toggle('cambio', pzCambios[id] !== undefined);
    pzInfo();
  });
  $('#pzLista').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset.pzid) return;
    e.preventDefault();
    const ins = [...$('#pzLista').querySelectorAll('input')], i = ins.indexOf(e.target);
    if (ins[i + 1]) { ins[i + 1].focus(); ins[i + 1].select(); } else e.target.blur();
  });
  $('#pzFiltro').addEventListener('change', pintarPreciosDia);
  $('#pzBuscar').addEventListener('input', pintarPreciosDia);
  $('#formCompra').addEventListener('submit', guardarCompra);
  $('#formCompra').addEventListener('input', (e) => {
    const div = e.target.closest('.linea');
    if (div && e.target.classList.contains('l-prod')) {
      const p = buscarProd(e.target.value);
      const cos = div.querySelector('.l-costo');
      if (p && !cos.value && p.costo) cos.value = String(p.costo).replace('.', ',');
    }
    if (div) lineaInfo(div);
    actualizarCompra();
  });
  $('#coProv').addEventListener('change', (e) => {
    if (e.target.value === '__nuevo') {
      e.target.value = '';
      provVolver = (p) => { $('#coProv').innerHTML = opcionesProv(p.id); actualizarCompra(); };
      abrirProv();
    }
    actualizarCompra();
  });
  $('#formCompra').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.linea input')) {
      e.preventDefault();
      const div = e.target.closest('.linea');
      const next = e.target.nextElementSibling?.matches?.('input') ? e.target.nextElementSibling : e.target.closest('.lp') ? div.querySelector('.l-cant') : null;
      if (next) next.focus(); else agregarLinea().querySelector('.l-prod').focus();
    }
  });
  $('#coBorrar').addEventListener('click', borrarCompra);
  $('#formProv').addEventListener('submit', guardarProv);
  $('#pvBorrar').addEventListener('click', borrarProv);
  $('#formPagoProv').addEventListener('submit', guardarPagoProv);
  $('#formLista').addEventListener('submit', guardarLista);
  $('#formPreg').addEventListener('submit', preguntar);
  $('#vBuscar').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sumarItem($('#vBuscar').value, $('#vCant').value); } });
  $('#vBuscar').addEventListener('change', (e) => { if (D.S.productos.some((p) => p.nombre === e.target.value)) { $('#vCant').focus(); $('#vCant').select(); } });
  $('#vCant').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sumarItem($('#vBuscar').value, $('#vCant').value); $('#vBuscar').focus(); } });
  $('#stBuscar').addEventListener('input', renderStock);
  $('#stFiltro').addEventListener('change', renderStock);
  $('#formProd').elements.vincular.addEventListener('change', (e) => {
    const x = e.target.value ? prod(e.target.value) : null;
    const f = $('#formProd');
    if (x) { f.nombre.value = x.nombre; f.categoria.value = x.categoria || ''; f.unidad.value = x.unidad || 'u'; }
    else f.nombre.value = '';
  });
  $('#coFiltro').addEventListener('change', renderCompras);
  $('#pvBuscar').addEventListener('input', renderProveedores);
  // Si se cierra el producto sin guardar, se olvida lo que iba a hacer el escáner después
  $('#dlgProd').addEventListener('close', () => { prodVolver = null; });
  ['#dlgCompra', '#dlgFichaProv', '#dlgLista', '#dlgPreg', '#dlgProd', '#dlgProv', '#dlgPagoProv', '#dlgAjuste', '#dlgInfo', '#dlgMas', '#dlgScan']
    .forEach((s) => $(s).addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }));

  // Clave de IA en Ajustes
  const inKey = $('#iaKey');
  inKey.value = iaKey();
  $('#formAjustes').addEventListener('submit', () => {
    try { const v = inKey.value.trim(); if (v) localStorage.setItem(IA_KEY, v); else localStorage.removeItem(IA_KEY); } catch {}
  });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-action="ajustes"]')) inKey.value = iaKey(); });

  // Para el modo escáner (escaner.js)
  D.st = {
    buscarProd, stockMap, abrirProd, abrirAjuste, prod, cant, num, numC, crearLector, abrirCamara, bip,
    alCrear: (cb) => { prodVolver = cb; },
    ventaConItems(items) {
      D.abrirMov({ tipo: 'venta' });
      vItems = items.map((x) => ({ productoId: x.productoId, cant: x.cant, precio: x.precio || 0, costo: x.costo || 0 }));
      pintarVItems();
      $('.f-items').hidden = false;
      const tot = vItems.reduce((a, x) => a + x.cant * x.precio, 0);
      if (tot > 0) $('#inMonto').value = String(Math.round(tot * 100) / 100).replace('.', ',');
    },
  };
})();
