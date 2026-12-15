/* Detrás del Mostrador · Ayuda en cada herramienta, guía para arrancar y app simple
   AYUDA es la única fuente de los textos: la usa la app (botón "?") y la guía imprimible (/guia/). */
(() => {
  'use strict';
  const AYUDA = {
    arranque: {
      t: 'Guía para arrancar',
      que: 'En 5 pasos dejás la app lista para usar todos los días. Tarda unos 15 minutos.',
      pasos: [
        'Poné el nombre de tu comercio: tocá ⚙️ Ajustes (en el celular, en “Más”), escribí el nombre y tocá Guardar.',
        'Cargá tus productos: andá a Stock, tocá 📷 Escanear, elegí “➕ Entró” y pasá cada producto por la cámara. Si es nuevo, poné nombre y precio y listo.',
        'Hacé tu primera venta: tocá + Venta, poné el monto (o escaneá los productos) y elegí cómo te pagan.',
        'Al terminar el día, cerrá la caja: en Caja tocá “Cerrar caja” y poné cuánta plata contaste.',
        'Instalá la app en el celular: tocá “Instalar” y te queda con su ícono, como cualquier app.',
      ],
      ojo: ['Si te trabás, tocá el botón “?” que está arriba en cada pantalla: ahí está explicado cómo se usa.'],
    },
    inicio: {
      t: 'Inicio',
      que: 'El resumen del día: cuánto vendiste, cuánto gastaste y lo que tenés que mirar hoy.',
      pasos: [
        'Para anotar una venta tocá + Venta. Para un gasto, + Gasto.',
        'Para vender con el lector de códigos tocá 📷 Escanear.',
        'En “Para mirar hoy” aparecen avisos: productos sin stock, clientes que deben, pedidos por llegar.',
        'Tocá cualquier movimiento de la lista para corregirlo o borrarlo.',
      ],
      ojo: ['Los números se actualizan solos cada vez que cargás algo.'],
    },
    caja: {
      t: 'Caja',
      que: 'Todo lo que entra y sale de plata, día por día, y el cierre de caja.',
      pasos: [
        'Al abrir el local tocá “Abrir caja” y poné con cuánto efectivo arrancás.',
        'Durante el día anotá cada venta (+ Venta), cada gasto (+ Gasto) y si sacás plata para vos (Retiro).',
        'Al cerrar tocá “Cerrar caja” y poné el efectivo que contaste. La app te dice si te sobra o te falta.',
        'Con las flechas ‹ › mirás otros días.',
      ],
      ojo: ['Si te falta plata en el cierre, revisá si olvidaste anotar un gasto o un retiro.'],
    },
    stock: {
      t: 'Stock',
      que: 'Tus productos, sus precios y cuántos te quedan.',
      pasos: [
        'Para cargar productos rápido tocá 📷 Escanear y elegí “➕ Entró”. Pasá cada producto por la cámara.',
        'Si el código es nuevo, la app te pide nombre y precio en el momento.',
        'Para cargar uno a mano tocá + Producto.',
        'Si algo se rompió o venció, tocá “Anotar merma”.',
        'Tocá un producto para cambiar su precio o contar cuántos hay de verdad.',
      ],
      ojo: ['El stock baja solo cuando vendés productos con el escáner o eligiéndolos en la venta.', 'Con una pistola lectora (USB o Bluetooth) no hace falta tocar nada: pasá el código y se abre el escáner.'],
    },
    escaner: {
      t: 'Escáner',
      que: 'Leé el código de barras, SKU o QR de un producto con la cámara del celular o con una pistola lectora.',
      pasos: [
        'Elegí arriba qué querés hacer: 🛒 Vender, ➕ Entró (suma stock), ➖ Salió (resta stock) o 🔎 Precio.',
        'Apuntá la cámara al código, a unos 15 cm, con buena luz. Suena un bip cuando lo lee.',
        'Para llevar más de uno, cambiá la cantidad antes de escanear.',
        'En Vender, cuando terminás tocá “Cobrar”: se abre la venta con todo cargado. Elegí cómo te paga y Guardar.',
        'Si el código no existe, poné nombre y precio y queda guardado para la próxima.',
      ],
      ojo: ['La primera vez el celular pide permiso para usar la cámara: tocá “Permitir”.', 'Si la cámara no anda, escribí el código en el casillero de abajo, o usá la pistola lectora.'],
    },
    compras: {
      t: 'Compras',
      que: 'Lo que le pedís a tus proveedores y la mercadería que te llega.',
      pasos: [
        'Cuando llega mercadería tocá “+ Recibir mercadería”, elegí el proveedor y cargá los productos (podés escanearlos).',
        'Al guardar, el stock se suma solo y queda anotado cuánto le debés al proveedor.',
        'En “Pedido sugerido” la app te dice qué te conviene pedir según lo que vendés.',
        'Tocá “+ Pedido” para armar un pedido y mandarlo por WhatsApp.',
      ],
      ojo: [],
    },
    proveedores: {
      t: 'Proveedores',
      que: 'Tus proveedores y cuánto les debés.',
      pasos: [
        'Tocá “+ Proveedor” y poné nombre, teléfono y cada cuántos días pasa.',
        'Cuando le pagás, abrí el proveedor y tocá “Registrar pago”.',
        'El saldo se calcula solo con lo que recibiste en Compras y lo que pagaste.',
      ],
      ojo: [],
    },
    clientes: {
      t: 'Clientes y fiado',
      que: 'Los clientes que te deben (fiado o cuenta corriente).',
      pasos: [
        'Tocá “+ Cliente” y poné nombre y WhatsApp.',
        'Para fiar: en + Venta elegí el medio “Fiado” y el cliente.',
        'Cuando te paga, abrí el cliente y tocá “Registrar pago”.',
        'Con el botón de WhatsApp le mandás el saldo con un mensaje amable.',
      ],
      ojo: ['Arriba ves cuánto te deben en total y quién debe hace más tiempo.'],
    },
    reportes: {
      t: 'Reportes',
      que: 'Cómo viene el negocio: ventas, gastos, ganancia y lo que más vendés.',
      pasos: [
        'Elegí el período arriba (7 días, 30 días, este mes o el anterior).',
        'Mirá “Lectura del período”: ahí la app te explica en palabras qué pasó.',
        'Tocá “Bajar planilla” para tener todo en Excel o mandárselo al contador.',
      ],
      ojo: [],
    },
    pedidos: {
      t: 'Pedidos y reservas',
      que: 'Pedidos de clientes para retirar otro día, con seña.',
      pasos: [
        'Tocá “+ Pedido”, poné el cliente, qué lleva, el día de entrega y la seña.',
        'La seña entra a la caja en el momento.',
        'Si ponés lo que te cuesta (materiales, envío), la app te dice cuánto ganás con cada pedido.',
        'Cuando está hecho, tocá “Avisar que está listo” (le manda un WhatsApp) o “Marcar listo”.',
        'Cuando lo retira, tocá entregar: se cobra el resto.',
      ],
      ojo: ['Si el cliente no viene más, abrí el pedido y tocá “Se canceló”. La seña queda en la caja.'],
    },
    turistas: {
      t: 'Turistas',
      que: 'Cobrar en dólares, reales o euros y mostrar tu carta en otros idiomas.',
      pasos: [
        'Cada mañana cargá el cambio del día (1 dólar, 1 real, 1 euro).',
        'En “Cobrar en otra moneda” poné el total en pesos y la app te dice cuánto es en la otra moneda y el vuelto.',
        'Marcá los productos de la carta y mostrales el QR: la ven en su idioma.',
      ],
      ojo: [],
    },
    turnos: {
      t: 'Turnos',
      que: 'La agenda de turnos para peluquería, estética y servicios.',
      pasos: [
        'Cargá tus servicios y precios a la derecha.',
        'Para dar un turno poné cliente, WhatsApp, servicio, día y hora.',
        'El día antes mandale el recordatorio por WhatsApp con un toque.',
        'Cuando terminás, marcalo como hecho y se cobra en la caja.',
      ],
      ojo: [],
    },
    venta: {
      t: 'Anotar una venta o gasto',
      que: 'Cada vez que entra o sale plata.',
      pasos: [
        'Arriba elegí qué es: Venta, Gasto, Retiro, etc.',
        'Poné el monto. Si querés que baje el stock, sumá los productos (o tocá “Escanear”).',
        'Elegí cómo te pagaron: efectivo, transferencia, tarjeta o fiado.',
        'Tocá Guardar.',
      ],
      ojo: ['Si te equivocaste, tocá el movimiento en la lista y corregilo.'],
    },
    producto: {
      t: 'Producto',
      que: 'Los datos de un producto.',
      pasos: [
        'Nombre: como lo buscás vos (ej. “Yerba Playadito 1 kg”).',
        'Código: tocá ▥ para leerlo con la cámara, o pasá la pistola.',
        'Costo (lo que pagás) y precio de venta: la app te dice cuánto ganás.',
        'Stock mínimo: cuando quedan menos, te avisa en Inicio.',
      ],
      ojo: [],
    },
    ajuste: {
      t: 'Ajustar stock',
      que: 'Corregir cuánto hay de un producto.',
      pasos: [
        '“Conté y hay”: poné cuántos contaste de verdad.',
        '“Se perdió”: lo que venció o se rompió.',
        '“Entró”: mercadería que llegó sin factura.',
      ],
      ojo: [],
    },
    merma: {
      t: 'Anotar merma',
      que: 'Lo que se pierde: vencido, roto o tirado.',
      pasos: ['Elegí el producto, poné cuánto se perdió (1,5 o 300 g) y tocá Anotar.', 'Abajo ves lo que se tiró hoy y cuánta plata es.', 'En Reportes ves cuánta plata se pierde por mes.'],
      ojo: [],
    },
    precios: {
      t: 'Precios del día',
      que: 'Cambiar de corrido los precios que se movieron y mandarle la lista a tus clientes.',
      pasos: [
        'En Stock tocá “Precios del día”. Arranca con lo que vendés por kilo.',
        'Escribí el precio nuevo y apretá Enter para pasar al siguiente.',
        'Tocá “Guardar y mandar por WhatsApp” para compartir la lista.',
      ],
      ojo: ['Si un precio queda por debajo del costo, la app te avisa.'],
    },
    cierre: {
      t: 'Abrir o cerrar la caja',
      que: 'Controlar que la plata del cajón coincida con lo anotado.',
      pasos: ['Al abrir: poné el efectivo con que arrancás.', 'Al cerrar: contá los billetes y poné el total. La app te dice si sobra o falta.'],
      ojo: [],
    },
  };
  window.DDM_AYUDA = AYUDA;

  const D = window.DDM;
  if (!D) return;
  const { $, $$, esc, toast } = D;

  // ---------- Ventana de ayuda ----------
  function htmlAyuda(k) {
    const a = AYUDA[k];
    return `<p class="ay-que">${esc(a.que)}</p>
      <ol class="ay-pasos">${a.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
      ${a.ojo.length ? `<div class="ay-ojo">${a.ojo.map((o) => `<p>💡 ${esc(o)}</p>`).join('')}</div>` : ''}`;
  }
  function abrirAyuda(k) {
    if (!AYUDA[k]) return;
    $('#ayT').textContent = AYUDA[k].t;
    $('#ayBody').innerHTML = htmlAyuda(k);
    $('#ayArranque').hidden = k === 'arranque';
    $('#dlgAyuda').showModal();
  }

  // Botón "?" en cada pantalla y en las ventanas principales
  $$('.view').forEach((v) => {
    const k = v.id.replace('v-', '');
    if (!AYUDA[k]) return;
    const head = v.querySelector('.vhead');
    let q = head.querySelector('.quick');
    if (!q) { q = document.createElement('div'); q.className = 'quick'; head.appendChild(q); }
    q.insertAdjacentHTML('beforeend', `<button class="btn ayuda-btn" type="button" data-ayuda="${k}" aria-label="Ayuda: cómo usar ${esc(AYUDA[k].t)}">? Ayuda</button>`);
  });
  const DLG = { dlgMov: 'venta', dlgProd: 'producto', dlgAjuste: 'ajuste', dlgMerma: 'merma', dlgPreciosDia: 'precios', dlgCierre: 'cierre', dlgCompra: 'compras', dlgPedido: 'pedidos' };
  for (const [id, k] of Object.entries(DLG)) {
    const h = $(`#${id} h2`);
    if (h) h.insertAdjacentHTML('afterend', `<button class="ayuda-mini" type="button" data-ayuda="${k}" aria-label="Ayuda">?</button>`);
    $(`#${id}`)?.classList.add('con-ayuda');
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-ayuda], [data-action="guia-ok"], [data-action="guia-ver"]');
    if (!t) return;
    if (t.dataset.ayuda) { abrirAyuda(t.dataset.ayuda); return; }
    if (t.dataset.action === 'guia-ver') { if ($('#dlgAyuda').open) $('#dlgAyuda').close(); abrirAyuda('arranque'); return; }
    if (t.dataset.action === 'guia-ok') { try { localStorage.setItem('ddm-guia-ok', '1'); } catch {} D.render(); }
  });
  $('#dlgAyuda').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  // ---------- Guía para arrancar en Inicio ----------
  const pasosHechos = () => {
    const S = D.S;
    return [
      !!(S.cfg.nombre && S.cfg.nombre !== 'Mi comercio'),
      S.productos.length > 0,
      S.movs.some((m) => m.tipo === 'venta'),
      Object.values(S.cajas || {}).some((c) => c && c.contado != null && c.contado !== ''),
      matchMedia('(display-mode: standalone)').matches,
    ];
  };
  const ACC = [
    '<button class="btn sm" type="button" data-action="ajustes">Poner nombre</button>',
    '<button class="btn sm" type="button" data-action="esc" data-modo="entro">📷 Escanear</button>',
    '<button class="btn sm" type="button" data-action="nuevo" data-tipo="venta">+ Venta</button>',
    '<a class="btn sm" href="#caja">Ir a Caja</a>',
    '<button class="btn sm" type="button" data-action="instalar">Instalar</button>',
  ];
  const CORTO = ['Nombre del comercio', 'Cargá tus productos', 'Primera venta', 'Cerrá la caja', 'Instalá la app'];
  (D.HOOKS.after.inicio = D.HOOKS.after.inicio || []).push(() => {
    const box = $('#guiaBox');
    let ok = false;
    try { ok = localStorage.getItem('ddm-guia-ok') === '1'; } catch {}
    const h = pasosHechos();
    const n = h.filter(Boolean).length;
    if (ok || n === h.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<div class="crow"><h2 class="ctitle">Para arrancar · ${n} de ${h.length}</h2><button class="link" type="button" data-action="guia-ok">Ocultar</button></div>
      <ol class="guia-pasos">${CORTO.map((c, i) => `<li class="${h[i] ? 'hecho' : ''}"><span>${h[i] ? '✓' : i + 1}</span><b>${c}</b>${h[i] ? '' : ACC[i]}</li>`).join('')}</ol>
      <p class="crow"><button class="btn sm main" type="button" data-action="video">▶ Mirá el video (1 minuto)</button><button class="link" type="button" data-action="guia-ver">¿Cómo se hace cada paso?</button></p>`;
  });

  // ---------- App simple: herramientas extra que se prenden y apagan ----------
  // No borra nada: solo esconde lo que no usás. Se cambia en Ajustes.
  const MODS = {
    pedidos: '📦 Pedidos y reservas con seña',
    turistas: '🌎 Turistas: dólares, reales y carta',
    turnos: '✂️ Turnos: peluquería y estética',
    proveedores: '🚚 Proveedores y cuenta corriente',
  };
  const MKEY = 'ddm-herramientas';
  function mods() {
    let m = null;
    try { m = JSON.parse(localStorage.getItem(MKEY) || 'null'); } catch {}
    if (m) return m;
    // Primera vez: se ve lo que ya tiene datos, lo demás queda apagado.
    const S = D.S, c = S.cfg.cambio || {};
    // Quien vende por Instagram o WhatsApp arranca con Pedidos a la vista
    let rubro = '';
    try { rubro = (JSON.parse(localStorage.getItem('ddm-nube-comercio')) || {}).rubro || ''; } catch {}
    return {
      pedidos: !!(S.pedidos && S.pedidos.length) || /emprend/i.test(rubro),
      turistas: !!(c.usd || c.brl || c.eur),
      turnos: !!((S.turnos && S.turnos.length) || (S.servicios && S.servicios.length)),
      proveedores: S.proveedores.length > 0,
    };
  }
  // Hay IA si cargaste tu clave, o si tenés cuenta en la nube (viene incluida en el abono)
  const tieneIA = () => {
    if (window.DDMApi && window.DDMApi.modo === 'supabase') return true;
    try { return !!localStorage.getItem('ddm-ia-key'); } catch { return false; }
  };
  function aplicar() {
    const m = mods();
    for (const k of Object.keys(MODS)) {
      $$(`.tabs a[data-view="${k}"], #dlgMas a[href="#${k}"]`).forEach((a) => { a.hidden = !m[k]; });
      if (!m[k] && D.vista() === k) location.hash = '#inicio';
    }
    // La IA aparece con cuenta en la nube o con clave propia en Ajustes
    const ia = tieneIA();
    $$('[data-action="preguntar"], [data-action="ia-factura-nueva"], #repIA').forEach((b) => { b.hidden = !ia; });
  }
  const box = document.createElement('div');
  box.className = 'note-box';
  box.innerHTML = `<p><b>Herramientas que usás</b>. Prendé solo las que te sirven: la app queda más simple. Apagar no borra nada.</p>
    <div class="mods">${Object.entries(MODS).map(([k, t]) => `<label class="chk"><input type="checkbox" data-mod="${k}"> ${t}</label>`).join('')}</div>`;
  const ref = $('#formAjustes .note-box');
  ref.parentNode.insertBefore(box, ref);
  box.addEventListener('change', (e) => {
    const k = e.target.dataset.mod;
    if (!k) return;
    const m = mods();
    m[k] = e.target.checked;
    try { localStorage.setItem(MKEY, JSON.stringify(m)); } catch {}
    aplicar();
    toast(e.target.checked ? 'Listo, la vas a ver en el menú.' : 'Listo, la escondimos. Tus datos quedan guardados.');
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-action="ajustes"]')) return;
    const m = mods();
    $$('[data-mod]', box).forEach((c) => { c.checked = !!m[c.dataset.mod]; });
  });
  $('#formAjustes').addEventListener('submit', () => setTimeout(aplicar, 0));
  window.addEventListener('hashchange', aplicar);
  aplicar();
})();
