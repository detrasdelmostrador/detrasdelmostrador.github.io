/* Detrás del Mostrador · Modo escáner
   Leé códigos de barras, SKU o QR con la cámara del celular o con una pistola lectora (USB o Bluetooth).
   Elegís qué hacer: vender, sumar stock, restar stock o ver el precio.
   Si el código no existe, lo cargás en el momento con nombre y precio. */
(() => {
  'use strict';
  const D = window.DDM;
  if (!D || !D.st) return;
  const { $, esc, money, uid, toast } = D;
  const st = D.st;

  const MODOS = {
    vender: ['🛒 Vender', 'Escaneá lo que lleva el cliente. Al final tocá “Cobrar”.'],
    entro: ['➕ Entró', 'Escaneá la mercadería que llega: se suma al stock.'],
    salio: ['➖ Salió', 'Escaneá lo que sale sin venderse (se rompió, venció, consumo): se resta del stock.'],
    ver: ['🔎 Precio', 'Escaneá para ver el precio y cuánto stock queda.'],
  };
  const MK = 'ddm-esc-modo';
  let modo = 'vender';
  try { modo = MODOS[localStorage.getItem(MK)] ? localStorage.getItem(MK) : 'vender'; } catch {}
  let carrito = [];
  let parar = null, leer = null, activo = false, ultimo = '', ultimoT = 0, pausa = false;

  const dlg = () => $('#dlgEsc');

  function pintarModo() {
    $('#escModo').innerHTML = Object.entries(MODOS).map(([k, [t]]) =>
      `<button type="button" role="radio" aria-checked="${k === modo}" data-escmodo="${k}">${t}</button>`).join('');
    $('#escHint').textContent = MODOS[modo][1];
    $('#escCarrito').hidden = modo !== 'vender' || !carrito.length;
    $('#escCobrar').hidden = modo !== 'vender' || !carrito.length;
  }

  function pintarCarrito() {
    const tot = carrito.reduce((a, x) => a + x.cant * x.precio, 0);
    $('#escItems').innerHTML = carrito.map((it, i) => {
      const p = st.prod(it.productoId);
      return `<li><span class="desc"><b>${st.cant(it.cant, p?.unidad)} × ${esc(p ? p.nombre : '')}</b><small>${money(it.precio)} c/u</small></span>
        <span class="amt">${money(it.cant * it.precio)}</span><button class="x" type="button" data-escdel="${i}" aria-label="Quitar">×</button></li>`;
    }).join('');
    $('#escTotal').innerHTML = `Total: <b>${money(tot)}</b>`;
    $('#escCobrar').textContent = `Cobrar ${money(tot)}`;
    pintarModo();
  }

  function tarjeta(p, msg) {
    const s = st.stockMap()[p.id] || 0;
    $('#escUlt').innerHTML = `<div class="esc-ult">
      <div><b>${esc(p.nombre)}</b><small>${msg ? esc(msg) + ' · ' : ''}Stock: ${st.cant(s, p.unidad)}${p.codigo ? ' · ' + esc(p.codigo) : ''}</small></div>
      <span class="esc-precio">${p.precio ? money(p.precio) : 'sin precio'}</span>
      ${modo === 'ver' ? `<div class="row-btns"><button class="btn sm" type="button" data-prod="${p.id}">Editar</button><button class="btn sm" type="button" data-escaj="${p.id}">Contar stock</button></div>` : ''}
    </div>`;
  }

  function hacer(p, yaConStock) {
    let q = st.numC($('#escCant').value);
    if (!(q > 0)) q = 1;
    $('#escCant').value = '1';
    if (modo === 'vender') {
      const ya = carrito.find((x) => x.productoId === p.id);
      if (ya) ya.cant = Math.round((ya.cant + q) * 1000) / 1000;
      else carrito.push({ productoId: p.id, cant: q, precio: p.precio || 0, costo: p.costo || 0 });
      pintarCarrito();
      tarjeta(p, p.precio ? 'Sumado' : 'Sumado. No tiene precio: cargalo en Stock');
    } else if (modo === 'entro' || modo === 'salio') {
      if (!yaConStock) {
        D.S.stock.push({ id: uid(), fecha: new Date().toISOString(), productoId: p.id, cant: modo === 'entro' ? q : -q, tipo: modo === 'entro' ? 'entrada' : 'salida', nota: 'Escáner' });
        D.save();
        D.render();
      }
      tarjeta(p, `${modo === 'entro' ? '+' : '−'}${st.cant(q, p.unidad)}`);
    } else tarjeta(p);
  }

  // Código nuevo: buscamos el nombre en Open Food Facts (base pública y gratuita de productos con código
  // de barras). Solo se manda el código del producto, nada del comercio. Si no hay internet o no está, no pasa nada.
  const sinTildes = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  async function completarDesdeBase(codigo) {
    if (!/^\d{8,14}$/.test(codigo) || !navigator.onLine) return;
    let nombre = '';
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=product_name,product_name_es,brands,quantity`, { signal: ctl.signal });
      clearTimeout(tm);
      const j = await r.json();
      const pr = j && j.status === 1 && j.product;
      if (pr) nombre = [pr.product_name_es || pr.product_name, (pr.brands || '').split(',')[0], pr.quantity].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    } catch (e) { return; }
    const f = $('#formProd');
    if (!nombre || !$('#dlgProd').open || f.codigo.value !== codigo || f.elements.vincular.value || f.nombre.value.trim()) return;
    f.nombre.value = nombre.slice(0, 80);
    // Si se parece a un producto de la lista sin código, lo dejamos elegido para que solo confirmes
    const pal = sinTildes(nombre).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
    let mejor = null, pts = 0;
    for (const o of f.elements.vincular.options) {
      if (!o.value) continue;
      const n = sinTildes(o.textContent);
      const p2 = pal.filter((w) => n.includes(w)).length;
      if (p2 > pts) { pts = p2; mejor = o.value; }
    }
    if (mejor && pts >= 2) { f.elements.vincular.value = mejor; f.elements.vincular.dispatchEvent(new Event('change')); toast('Lo encontramos en tu lista: revisá y guardá.'); }
    else toast(`Encontramos: ${nombre}. Poné el precio y guardá.`);
  }

  function procesar(txt) {
    const t = String(txt || '').trim();
    if (!t) return;
    const p = st.buscarProd(t);
    if (p) { hacer(p); return; }
    if (/^[\w.\-/]{3,}$/.test(t) && /\d/.test(t)) {
      // Código nuevo: lo cargamos en el momento
      pausa = true;
      toast('Código nuevo: poné el nombre y el precio.');
      st.alCrear((np) => {
        pausa = false;
        const conStock = D.S.stock.some((x) => x.productoId === np.id && x.tipo === 'inicial');
        hacer(np, conStock);
      });
      st.abrirProd(null, { codigo: t.replace(/\s/g, '') });
      $('#dlgProd').addEventListener('close', () => { pausa = false; }, { once: true });
      completarDesdeBase(t.replace(/\s/g, ''));
    } else toast('No encontramos ese producto. Probá con el código.');
  }

  async function loop() {
    const video = $('#escVideo');
    while (activo) {
      if (!pausa && document.visibilityState === 'visible' && !$('#dlgProd').open) {
        try {
          const c = await leer(video);
          const ahora = Date.now();
          if (c && (c !== ultimo || ahora - ultimoT > 2000)) {
            ultimo = c; ultimoT = ahora;
            st.bip();
            procesar(c);
            await new Promise((r) => setTimeout(r, 900));
          }
        } catch {}
      }
      await new Promise((r) => setTimeout(r, 140));
    }
  }

  async function prenderCamara() {
    const msg = $('#escCamMsg');
    msg.hidden = true;
    try {
      leer = leer || await st.crearLector();
      parar = await st.abrirCamara($('#escVideo'));
      activo = true;
      loop();
    } catch (e) {
      msg.textContent = e.message + ' También podés escribir el código abajo.';
      msg.hidden = false;
    }
  }

  function apagar() {
    activo = false;
    if (parar) { parar(); parar = null; }
  }

  function abrir(m, codigo) {
    if (m && MODOS[m]) modo = m;
    $('#escUlt').innerHTML = '';
    $('#escCodigo').value = '';
    $('#escCant').value = '1';
    pintarModo();
    pintarCarrito();
    if (!dlg().open) {
      dlg().showModal();
      if (matchMedia('(pointer: fine)').matches) setTimeout(() => $('#escCodigo').focus(), 50);
      prenderCamara();
    }
    if (codigo) procesar(codigo);
  }

  dlg().addEventListener('close', apagar);
  dlg().addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.dataset.action === 'esc') { abrir(t.dataset.modo); return; }
    if (!t.closest('#dlgEsc')) return;
    if (t.dataset.escmodo) {
      modo = t.dataset.escmodo;
      try { localStorage.setItem(MK, modo); } catch {}
      $('#escUlt').innerHTML = '';
      pintarModo();
    } else if (t.dataset.escdel !== undefined) {
      carrito.splice(Number(t.dataset.escdel), 1);
      pintarCarrito();
    } else if (t.dataset.escaj) {
      st.abrirAjuste(t.dataset.escaj);
    } else if (t.dataset.action === 'esc-ok') {
      procesar($('#escCodigo').value);
      $('#escCodigo').value = '';
    } else if (t.dataset.action === 'esc-cobrar') {
      const items = carrito;
      carrito = [];
      dlg().close();
      st.ventaConItems(items);
    }
  });

  $('#escCodigo').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    procesar(e.target.value);
    e.target.value = '';
  });

  // Pistola lectora: escribe muy rápido y termina con Enter. Si no estás escribiendo en un campo, abre el escáner solo.
  let buf = '', bufT = 0;
  document.addEventListener('keydown', (e) => {
    const tg = e.target;
    if (tg.closest && tg.closest('input, textarea, select, [contenteditable]')) return;
    const abiertos = [...document.querySelectorAll('dialog[open]')];
    if (abiertos.some((d) => d.id !== 'dlgEsc')) return;
    const ahora = Date.now();
    if (ahora - bufT > 80) buf = '';
    bufT = ahora;
    if (e.key === 'Enter') {
      if (buf.length >= 4) {
        e.preventDefault();
        const c = buf; buf = '';
        if (dlg().open) procesar(c); else abrir(modo, c);
      }
      buf = '';
    } else if (e.key.length === 1) {
      buf += e.key;
      if (buf.length > 1) e.stopImmediatePropagation();
    }
  }, true);
})();
