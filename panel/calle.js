/* Detrás del Mostrador · panel en la calle
   Fichas de comercios, fotos del negocio, diagnóstico, plan estratégico, servicios y precios.
   Todo se guarda en ESTE celular (IndexedDB) y anda sin internet. */
(() => {
  'use strict';
  const C = window.DDM_NUBE || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
  const money = (n) => '$ ' + nf.format(Math.round(n || 0));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  // Fechas en hora local (después de las 21 h, toISOString ya da el día siguiente)
  const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hoyISO = () => isoLocal(new Date());
  const fechaC = (iso) => iso ? new Date(iso.length === 10 ? iso + 'T12:00' : iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '';
  const SERV = C.servicios || [];
  const WA_YO = C.whatsapp || '';

  // ---------- Base local (IndexedDB) ----------
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok, mal) => {
    const r = indexedDB.open('ddm-calle', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('fichas', { keyPath: 'id' }); const f = d.createObjectStore('fotos', { keyPath: 'id' }); f.createIndex('ficha', 'fichaId'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
  }));
  const tx = async (st, modo, fn) => { const d = await db(); return new Promise((ok, mal) => { const t = d.transaction(st, modo); const res = fn(t.objectStore(st)); t.oncomplete = () => ok(res && res.result !== undefined ? res.result : res); t.onerror = () => mal(t.error); }); };
  const todas = () => tx('fichas', 'readonly', (s) => s.getAll());
  const guardarF = (f) => { f.actualizada = new Date().toISOString(); return tx('fichas', 'readwrite', (s) => s.put(f)); };
  const borrarF = async (id) => { const fs = await fotosDe(id); await tx('fotos', 'readwrite', (s) => fs.forEach((x) => s.delete(x.id))); return tx('fichas', 'readwrite', (s) => s.delete(id)); };
  const fotosDe = (id) => tx('fotos', 'readonly', (s) => s.index('ficha').getAll(id));
  const guardarFoto = (f) => tx('fotos', 'readwrite', (s) => s.put(f));
  const borrarFoto = (id) => tx('fotos', 'readwrite', (s) => s.delete(id));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- Embudo, diagnóstico y plan ----------
  const ETAPAS = [
    ['visitar', 'Para visitar'], ['visitado', 'Visitado'], ['propuesta', 'Propuesta enviada'],
    ['prueba', 'Piloto / prueba'], ['cliente', 'Cliente'], ['no', 'No por ahora'],
  ];
  const ETQ = Object.fromEntries(ETAPAS);
  // Cada pregunta: si la respuesta es la "mala", sugiere un servicio y acciones del plan
  const DIAG = [
    { k: 'caja', q: '¿Anota las ventas y gastos del día?', ops: ['Sí, todo', 'A veces', 'No'], mal: [1, 2], serv: 'Plan Barrio', acc: ['Instalar la app y cargar las ventas una semana', 'Cerrar caja todos los días y comparar con lo contado'] },
    { k: 'ganancia', q: '¿Sabe cuánto gana por mes?', ops: ['Sí', 'Más o menos', 'No'], mal: [1, 2], serv: 'Plan Barrio', acc: ['Armar el primer reporte del mes: ventas, gastos y ganancia', 'Separar la plata del negocio de la de la casa'] },
    { k: 'precios', q: '¿Actualiza los precios cuando le aumentan?', ops: ['Siempre', 'Tarde', 'No sabe cuánto subir'], mal: [1, 2], serv: 'Precios al Día', acc: ['Cargar costos de los 30 productos que más vende', 'Calcular precio con margen y revisar con cada factura'] },
    { k: 'compras', q: '¿Compara precios entre mayorista y preventistas?', ops: ['Sí', 'A veces', 'No'], mal: [1, 2], serv: 'Compras inteligentes', acc: ['Comparar 3 facturas: qué conviene comprar a quién', 'Armar el plan de compras semanal'] },
    { k: 'stock', q: '¿Sabe qué le falta y qué tiene de más?', ops: ['Sí', 'Más o menos', 'No'], mal: [1, 2], serv: 'Plan Barrio', acc: ['Cargar productos con stock mínimo', 'Pedir a proveedores según lo que falta, no a ojo'] },
    { k: 'fiado', q: '¿Cómo maneja el fiado?', ops: ['No fía', 'Lo anota y cobra', 'Se le pierde'], mal: [2], serv: 'Plan Barrio', acc: ['Pasar el cuaderno de fiado a la app', 'Mandar recordatorio por WhatsApp a quien debe más de 30 días'] },
    { k: 'redes', q: '¿Usa redes o WhatsApp para vender?', ops: ['Sí, seguido', 'Tiene pero no publica', 'No'], mal: [1, 2], serv: 'Redes Básico', acc: ['Armar perfil de WhatsApp Business con catálogo', 'Publicar 3 veces por semana ofertas y novedades'] },
    { k: 'pedidos', q: '¿Toma pedidos por WhatsApp o Instagram?', ops: ['No', 'Sí, los anota', 'Sí, se le mezclan'], mal: [2], serv: 'Plan Emprende', acc: ['Anotar cada pedido con seña y fecha de entrega en la app', 'Avisar por WhatsApp cuando el pedido está listo'] },
    { k: 'merma', q: '¿Cuánta mercadería tira o se le pudre?', ops: ['Casi nada', 'Algo', 'Mucha'], mal: [1, 2], serv: 'Plan Barrio', acc: ['Anotar la merma del día en la app', 'Ver en Reportes cuánta plata se pierde y comprar menos de eso'] },
    { k: 'turistas', q: '¿Le compran turistas extranjeros?', ops: ['No', 'A veces', 'Muchos'], mal: [1, 2], serv: 'Módulo Turista', acc: ['Cargar el cambio del día y cobrar en dólares o reales sin hacer cuentas', 'Imprimir el QR de la carta en portugués e inglés para la vidriera'] },
    { k: 'cobro', q: '¿Acepta transferencia, QR o tarjeta?', ops: ['Sí', 'Solo algunas', 'Solo efectivo'], mal: [1, 2], serv: null, acc: ['Sumar cobro con QR (Mercado Pago o Cuenta DNI)'] },
  ];
  const PEDIR = [
    ['profesional', 'Instagram y TikTok en cuenta profesional'], ['ig', 'Acceso a Instagram por Meta Business Suite (nunca la contraseña)'],
    ['tt', 'Acceso aprobado en TikTok Business Center'], ['fotos', 'Fotos: frente, góndolas, productos estrella y mostrador (sin caras)'],
    ['factura', 'Foto de 2 o 3 facturas del mayorista'], ['cierre', 'Cierre Z o resumen de Mercado Pago de 1 semana'],
    ['grupo', 'Grupo de WhatsApp creado'], ['permiso', 'Permiso para medir y publicar su caso'],
  ];
  const NEC = [
    ['horarios', 'Horarios y horas pico'], ['personas', 'Cuántas personas atienden'], ['proveedores', 'Proveedores y cada cuánto compran (¿preventista o mayorista?)'],
    ['comoPrecios', 'Cómo ponen y actualizan los precios'], ['quien', 'Quién compra (vecinos, de paso)'], ['mediosPago', 'Medios de pago'],
    ['redesQuien', 'Redes: ¿tienen? ¿quién las maneja?'], ['vendeMas', '3 productos que más venden'], ['ganaMas', '3 que más ganancia dejan'],
  ];
  const NUM = [['ventaDia', 'Ventas de un día normal ($)'], ['tickets', 'Tickets por día'], ['merma', 'Merma por semana ($)'], ['seguidores', 'Seguidores en Instagram']];
  const sugeridos = (f) => {
    const s = new Map();
    for (const d of DIAG) { const r = f.diag?.[d.k]; if (r != null && d.mal.includes(r) && d.serv) s.set(d.serv, (s.get(d.serv) || 0) + 1); }
    return [...s.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  };
  const accionesSugeridas = (f) => DIAG.flatMap((d) => { const r = f.diag?.[d.k]; return r != null && d.mal.includes(r) ? d.acc : []; });

  // ---------- Fotos: se achican antes de guardar ----------
  async function achicar(file, max = 1400) {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) return file;
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return new Promise((ok) => cv.toBlob((b) => ok(b || file), 'image/jpeg', 0.8));
  }

  // ---------- Vistas ----------
  const root = $('#pCalle');
  let lista = [], filtroE = 'activos', busca = '';
  const urls = [];
  const limpiarURLs = () => { while (urls.length) URL.revokeObjectURL(urls.pop()); };

  async function vistaLista() {
    lista = (await todas()).sort((a, b) => (a.proxFecha || '9') .localeCompare(b.proxFecha || '9') || (b.actualizada || '').localeCompare(a.actualizada || ''));
    const cuenta = (e) => lista.filter((f) => f.etapa === e).length;
    const hoy = hoyISO();
    const pend = lista.filter((f) => f.proxFecha && f.proxFecha <= hoy && f.etapa !== 'no' && f.etapa !== 'cliente');
    const vis = lista.filter((f) => (filtroE === 'activos' ? f.etapa !== 'no' : filtroE === 'todos' || f.etapa === filtroE)
      && (!busca || (f.nombre + ' ' + f.barrio + ' ' + f.contacto).toLowerCase().includes(busca)));
    const mrr = lista.filter((f) => f.etapa === 'cliente').reduce((s, f) => s + (Number(f.precio) || 0), 0);
    const pot = lista.filter((f) => ['propuesta', 'prueba'].includes(f.etapa)).reduce((s, f) => s + (Number(f.precio) || 0), 0);
    root.innerHTML = `
      <div class="pm-head"><div><p class="kicker">En la calle</p><h1>Comercios</h1></div>
        <div class="quick"><button class="btn main" type="button" data-c="nueva">+ Nuevo comercio</button></div></div>
      <div class="pk">
        <div class="hl"><span>Clientes</span><b>${cuenta('cliente')}</b><small>${money(mrr)} por mes</small></div>
        <div><span>En camino</span><b>${cuenta('propuesta') + cuenta('prueba')}</b><small>${money(pot)} si cierran</small></div>
        <div><span>Por visitar</span><b>${cuenta('visitar')}</b><small>${cuenta('visitado')} visitados</small></div>
        <div><span>Para hoy</span><b>${pend.length}</b><small>seguimientos</small></div>
      </div>
      <div class="filtros calle-f">
        <input type="search" id="cBusca" placeholder="Buscar comercio, barrio o contacto" value="${esc(busca)}">
        <select id="cEtapa"><option value="activos">Activos</option><option value="todos">Todos</option>${ETAPAS.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      </div>
      <div class="fichas">${vis.map(tarjeta).join('') || `<div class="card empty"><p>${lista.length ? 'No hay comercios con ese filtro.' : 'Todavía no cargaste comercios. Tocá <b>+ Nuevo comercio</b> cuando estés frente al local: nombre, fotos y diagnóstico en 2 minutos.'}</p></div>`}</div>
      <div class="calle-pie"><button class="link" type="button" data-c="csv">Bajar planilla (para tu ficha de clientes)</button><button class="link" type="button" data-c="exportar">Bajar copia con fotos</button><label class="link">Cargar copia<input type="file" accept=".json,application/json" id="cImport" hidden></label></div>`;
    $('#cEtapa').value = filtroE;
    $('#cBusca').addEventListener('input', (e) => { busca = e.target.value.toLowerCase(); clearTimeout(vistaLista.t); vistaLista.t = setTimeout(() => { vistaLista().then(() => { const b = $('#cBusca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }); }, 250); });
    $('#cEtapa').addEventListener('change', (e) => { filtroE = e.target.value; vistaLista(); });
    $('#cImport').addEventListener('change', importar);
    // portadas
    limpiarURLs();
    for (const f of vis) {
      const fs = await fotosDe(f.id); if (!fs.length) continue;
      const u = URL.createObjectURL(fs[0].blob); urls.push(u);
      const el = root.querySelector(`[data-port="${f.id}"]`); if (el) el.style.backgroundImage = `url(${u})`;
    }
  }
  function tarjeta(f) {
    return `<a class="ficha-t" href="#calle/${f.id}">
      <span class="port" data-port="${f.id}">${esc((f.nombre || '?').slice(0, 1))}</span>
      <span class="ft-txt"><b>${esc(f.nombre || '(sin nombre)')}</b><small>${esc([f.rubro, f.barrio].filter(Boolean).join(' · '))}</small>
      <small>${f.proxAccion ? `📌 ${esc(f.proxAccion)}${f.proxFecha ? ' · ' + fechaC(f.proxFecha) : ''}` : ''}</small></span>
      <span class="etapa e-${f.etapa}">${ETQ[f.etapa] || ''}</span></a>`;
  }

  // ---------- Ficha ----------
  async function vistaFicha(id) {
    const f = id === 'nueva' ? nueva() : (await todas()).find((x) => x.id === id);
    if (!f) { location.hash = 'calle'; return; }
    const fotos = id === 'nueva' ? [] : await fotosDe(f.id);
    limpiarURLs();
    const sug = sugeridos(f);
    const plan = f.plan || { objetivo: '', acciones: [] };
    root.innerHTML = `
      <div class="ficha-top"><a class="link" href="#calle">← Comercios</a>${id !== 'nueva' ? '<button class="link danger-l" type="button" data-c="borrar">Borrar ficha</button>' : ''}</div>
      <form id="fFicha" class="card ficha-f" autocomplete="off">
        <label class="big-in">Nombre del comercio<input name="nombre" required maxlength="60" value="${esc(f.nombre)}" placeholder="Almacén La Esquina"></label>
        <div class="lbl">Rubro${chips('rubro', RUBROS.map((r) => [r, r]), f.rubro)}</div>
        <div class="lbl">En qué está${chips('etapa', ETAPAS, f.etapa)}</div>
        <div class="g2">
          <label>Quién atiende<input name="contacto" value="${esc(f.contacto)}" placeholder="Nombre del dueño/a"></label>
          <label>WhatsApp<input name="tel" inputmode="tel" value="${esc(f.tel)}" placeholder="261 15..."></label>
          <label class="s2">Dirección y barrio<input name="barrio" value="${esc(f.barrio)}" placeholder="Calle 123, Barrio, Departamento"></label>
        </div>
        <div class="row-btns">
          <button class="btn sm" type="button" data-c="gps">📍 ${f.gps ? 'Actualizar ubicación' : 'Guardar ubicación'}</button>
          ${f.gps ? `<a class="btn sm" href="https://www.google.com/maps?q=${f.gps.lat},${f.gps.lng}" target="_blank" rel="noopener">Ver en el mapa</a>` : ''}
          ${f.tel ? `<a class="btn sm" href="${waLink(f.tel, '')}" target="_blank" rel="noopener">WhatsApp</a><a class="btn sm" href="tel:${esc(String(f.tel).replace(/\s/g, ''))}">Llamar</a>` : ''}
        </div>
      </form>

      <details class="card mas"${fotos.length ? ' open' : ''}><summary><h2 class="ctitle">Fotos del negocio (${fotos.length})</h2><span class="opt small">opcional</span></summary>
      <section>
        <div class="crow"><span></span><label class="btn sm main">📷 Sacar foto<input type="file" accept="image/*" capture="environment" id="cFoto" hidden multiple></label></div>
        <p class="opt small">Frente, góndolas, mostrador, cuaderno de fiado, lista de precios. Sirven para el diagnóstico y para el antes y después.</p>
        <div class="fotos" id="cFotos">${fotos.map((x) => `<figure data-foto="${x.id}"><img alt=""><figcaption>${fechaC(x.fecha)}${x.nota ? ' · ' + esc(x.nota) : ''}</figcaption><button type="button" class="x" data-c="delfoto" data-id="${x.id}" aria-label="Borrar foto">×</button></figure>`).join('') || '<p class="opt">Sin fotos todavía.</p>'}</div>
      </section></details>

      <section class="card">
        <h2 class="ctitle">Diagnóstico</h2>
        <div class="diag">${DIAG.map((d, di) => (di === 5 ? '</div><details class="mas-preg"><summary class="link">Más preguntas (opcional)</summary><div class="diag">' : '') + `<div class="dq"><p>${esc(d.q)}</p><div class="seg wrap" role="radiogroup">${d.ops.map((o, i) => `<button type="button" role="radio" aria-checked="${f.diag?.[d.k] === i}" data-diag="${d.k}" data-v="${i}" class="${d.mal.includes(i) ? 'malo' : ''}">${esc(o)}</button>`).join('')}</div></div>`).join('')}</div></details>
        <label class="lbl">"Si pudieras resolver una sola cosa este mes…" (con sus palabras)<textarea name="dolor" form="fFicha" rows="2" placeholder="Ej. 'No sé si gano o pierdo', 'me fían y no me pagan'">${esc(f.dolor)}</textarea></label>
      </section>

      <section class="card">
        <h2 class="ctitle">Próximo paso</h2>
        ${chips('proxAccion', PASOS.map((p) => [p, p]), f.proxAccion, true)}
        <div class="lbl">Cuándo${chips('proxFecha', CUANDO.map(([t, d]) => [enDias(d), t]), f.proxFecha, true)}</div>
        <p class="opt small" id="pasoTxt">${f.proxAccion ? `📌 ${esc(f.proxAccion)}${f.proxFecha ? ' · ' + fechaC(f.proxFecha) : ''}` : 'Tocá un paso y cuándo.'}</p>
      </section>

      <details class="card mas"${f.antes && Object.values(f.antes).some(Boolean) ? ' open' : ''}><summary><h2 class="ctitle">Relevamiento completo</h2><span class="opt small">antes y después, necesidades, qué pedir</span></summary>
      <div class="g2">
        <label class="lbl">Horarios<input name="horario" form="fFicha" value="${esc(f.horario)}" placeholder="8 a 13 y 17 a 21"></label>
        <label class="lbl">Margen deseado (%)<input name="margen" form="fFicha" inputmode="numeric" value="${esc(f.margen || '')}"></label>
      </div>

      <section>
        <h2 class="ctitle">Foto del antes y del después</h2>
        <p class="opt small">El después se completa a los 30 días. Así le mostrás cuánta plata cambió.</p>
        <div class="ad">
          <span></span><b>Antes</b><b>A 30 días</b><b>Cambio</b>
          ${NUM.map(([k, t]) => { const a = Number(f.antes?.[k]) || 0, d = Number(f.despues?.[k]) || 0; return `<span>${t}</span><input inputmode="numeric" data-ad="antes" data-k="${k}" value="${a ? nf.format(a) : ''}"><input inputmode="numeric" data-ad="despues" data-k="${k}" value="${d ? nf.format(d) : ''}"><em class="${d >= a ? 'up' : 'down'}">${a && d ? (d >= a ? '+' : '') + Math.round((d / a - 1) * 100) + '%' : ''}</em>`; }).join('')}
          <span>Ticket promedio</span><em>${tp(f.antes)}</em><em>${tp(f.despues)}</em><em></em>
        </div>
      </section>

      <section>
        <h2 class="ctitle">Necesidades</h2>
        <div class="nec">${NEC.map(([k, t]) => `<label class="lbl">${t}<input data-nec="${k}" value="${esc(f.nec?.[k])}"></label>`).join('')}</div>
      </section>

      <section>
        <h2 class="ctitle">Qué pedir en la visita</h2>
        <div class="pedir">${PEDIR.map(([k, t]) => `<label class="chk"><input type="checkbox" data-pedir="${k}" ${f.pedir?.[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div>
        <label class="lbl">Medio de pago acordado<select name="medioPago" form="fFicha">${['', 'Transferencia', 'Mercado Pago', 'Efectivo'].map((m) => `<option ${f.medioPago === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      </section>
      </details>

      <details class="card mas"${f.servicio || plan.acciones.length ? ' open' : ''}><summary><h2 class="ctitle">Propuesta: plan y precio</h2><span class="opt small">cuando ya le interesa</span></summary>
      <section>
        <h2 class="ctitle">Plan estratégico</h2>
        ${sug.length ? `<p class="sug">Según el diagnóstico le sirve: ${sug.map((s) => `<b>${esc(s)}</b>`).join(', ')}.</p>` : '<p class="opt small">Completá el diagnóstico y te sugiero servicios y acciones.</p>'}
        <label class="lbl">Objetivo a 90 días<input name="objetivo" form="fFicha" value="${esc(plan.objetivo)}" placeholder="Ej. Saber la ganancia real y subir el margen al 25%"></label>
        <div class="acciones" id="cAcc">${plan.acciones.map((a, i) => accion(a, i)).join('')}</div>
        <div class="row-btns">
          <button class="btn sm" type="button" data-c="addacc">+ Acción</button>
          ${accionesSugeridas(f).length ? '<button class="btn sm" type="button" data-c="sugacc">✨ Sumar acciones sugeridas</button>' : ''}
          <button class="btn sm" type="button" data-c="verplan">Ver plan para mandar</button>
        </div>
      </section>

      <section>
        <h2 class="ctitle">Servicio y precio</h2>
        <div class="g2">
          <label>Servicio<select id="cServ"><option value="">Elegí…</option>${SERV.map((s, i) => `<option value="${i}" ${f.servicio === s.nombre ? 'selected' : ''}>${esc(s.nombre)}${s.precio ? ' · ' + money(s.precio) : ''}</option>`).join('')}<option value="otro" ${f.servicio && !SERV.some((s) => s.nombre === f.servicio) ? 'selected' : ''}>A medida</option></select></label>
          <label>Precio por mes<input name="precio" form="fFicha" inputmode="numeric" value="${f.precio ? nf.format(f.precio) : ''}" placeholder="$"></label>
          <label class="s2">Nombre del servicio<input name="servicio" form="fFicha" value="${esc(f.servicio)}"></label>
        </div>
        <div class="row-btns">
          <a class="btn sm" href="../presentacion/" target="_blank" rel="noopener">Mostrar presentación</a>
          ${f.tel ? `<a class="btn sm" href="${waLink(f.tel, msgPresentacion(f))}" target="_blank" rel="noopener">Mandar presentación</a>` : ''}
          ${f.tel ? `<a class="btn sm" href="${waLink(f.tel, msgPropuesta(f))}" target="_blank" rel="noopener">Mandar propuesta</a>` : ''}
        </div>
      </section></details>

      <details class="card mas"${(f.notas || []).length ? ' open' : ''}><summary><h2 class="ctitle">Notas de visitas (${(f.notas || []).length})</h2></summary>
      <section>
        <label class="lbl">Nota de hoy<textarea id="cNota" rows="2" placeholder="Qué hablaron, qué le interesó…"></textarea></label>
        <div class="row-btns"><label class="chk"><input type="checkbox" id="cVisita" checked> Fue una visita al local</label><button class="btn sm" type="button" data-c="nota">Agregar nota</button></div>
        <ul class="notas">${(f.notas || []).slice().reverse().map((n) => `<li><b>${fechaC(n.fecha)}${n.visita ? ' · visita' : ''}</b> ${esc(n.txt)}</li>`).join('')}</ul>
      </section></details>
      <div class="guardar-bar"><button class="btn main big" type="submit" form="fFicha">Guardar ficha</button></div>`;
    // fotos
    for (const x of fotos) { const u = URL.createObjectURL(x.blob); urls.push(u); const im = root.querySelector(`[data-foto="${x.id}"] img`); if (im) im.src = u; }
    actual = f;
    $('#cServ').addEventListener('change', (e) => { const s = SERV[e.target.value]; if (!s) return; const fm = $('#fFicha'); fm.servicio.value = s.nombre; if (s.precio) fm.precio.value = nf.format(s.precio); });
    $('#fFicha').addEventListener('submit', async (e) => { e.preventDefault(); await leerForm(); await guardarF(actual); toast('Ficha guardada.'); if (location.hash !== '#calle/' + actual.id) location.hash = 'calle/' + actual.id; else vistaFicha(actual.id); });
    $('#cFoto').addEventListener('change', async (e) => {
      const files = [...e.target.files]; if (!files.length) return;
      await leerForm(); if (!actual.nombre) { toast('Poné el nombre del comercio primero.'); return; }
      await guardarF(actual);
      for (const file of files) await guardarFoto({ id: uid(), fichaId: actual.id, blob: await achicar(file), fecha: new Date().toISOString(), nota: '' });
      toast(files.length > 1 ? `${files.length} fotos guardadas.` : 'Foto guardada.');
      location.hash = 'calle/' + actual.id; vistaFicha(actual.id);
    });
  }
  let actual = null;
  const RUBROS = ['Almacén', 'Kiosco', 'Despensa', 'Verdulería', 'Minimarket', 'Dietética', 'Carnicería', 'Panadería', 'Emprendedor (redes)', 'Turismo (bicis, cabañas, guías)', 'Otro'];
  const PASOS = ['Volver a visitar', 'Mandar presentación', 'Mandar propuesta', 'Instalar la app', 'Pedir fotos y facturas', 'Cobrar el abono', 'Medir el después'];
  const CUANDO = [['Mañana', 1], ['En 2 días', 2], ['En 1 semana', 7], ['En 30 días', 30]];
  const enDias = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return isoLocal(x); };
  // Opciones para tocar: guardan el valor en un campo oculto del formulario
  const chips = (name, ops, val, permiteOtro) => `<input type="hidden" name="${name}" form="fFicha" value="${esc(val || '')}"><div class="chips" data-chips="${name}">${ops.map(([v, t]) => `<button type="button" aria-pressed="${val === v}" data-chip="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
  const tp = (o) => { const v = Number(o?.ventaDia) || 0, t = Number(o?.tickets) || 0; return v && t ? money(v / t) : ''; };
  const accion = (a, i) => `<div class="acc-i"><input type="checkbox" data-acc="${i}" ${a.hecha ? 'checked' : ''} aria-label="Hecha"><textarea class="acc-t" data-acct="${i}" rows="2">${esc(a.txt)}</textarea><button class="x" type="button" data-c="delacc" data-i="${i}" aria-label="Quitar">×</button></div>`;
  function nueva() { return { id: uid(), nombre: '', rubro: '', etapa: 'visitado', contacto: '', tel: '', barrio: '', diag: {}, plan: { objetivo: '', acciones: [] }, notas: [], creada: new Date().toISOString() }; }
  async function leerForm() {
    const fm = $('#fFicha'); if (!fm || !actual) return;
    const num = (v) => Number(String(v || '').replace(/\D/g, '')) || 0;
    Object.assign(actual, {
      nombre: fm.nombre.value.trim(), rubro: fm.rubro.value.trim(), etapa: fm.etapa.value || 'visitado', contacto: fm.contacto.value.trim(), tel: fm.tel.value.trim(), barrio: fm.barrio.value.trim(),
      dolor: fm.dolor.value.trim(), horario: fm.horario.value.trim(), margen: fm.margen.value.trim(), medioPago: fm.medioPago.value,
      servicio: fm.servicio.value.trim(), precio: num(fm.precio.value), proxAccion: fm.proxAccion.value.trim(), proxFecha: fm.proxFecha.value,
    });
    actual.antes = actual.antes || {}; actual.despues = actual.despues || {}; actual.nec = actual.nec || {}; actual.pedir = actual.pedir || {};
    $$('[data-ad]').forEach((el) => { actual[el.dataset.ad][el.dataset.k] = num(el.value) || ''; });
    $$('[data-nec]').forEach((el) => { actual.nec[el.dataset.nec] = el.value.trim(); });
    $$('[data-pedir]').forEach((el) => { actual.pedir[el.dataset.pedir] = el.checked; });
    if (actual.etapa === 'cliente' && !actual.clienteDesde) actual.clienteDesde = new Date().toISOString();
    if (actual.etapa !== 'visitar' && !actual.visitadaEl) actual.visitadaEl = new Date().toISOString();
    actual.plan = actual.plan || { acciones: [] };
    actual.plan.objetivo = fm.objetivo.value.trim();
    actual.plan.acciones = $$('.acc-i').map((el) => ({ txt: el.querySelector('.acc-t').value.trim(), hecha: el.querySelector('[type=checkbox]').checked })).filter((a) => a.txt);
  }
  const waLink = (tel, txt) => { let t = String(tel).replace(/\D/g, ''); if (!t.startsWith('54')) t = '549' + t.replace(/^0/, '').replace(/^(\d{3})15/, '$1'); return `https://wa.me/${t}${txt ? '?text=' + encodeURIComponent(txt) : ''}`; };
  const msgPresentacion = (f) => `Hola${f.contacto ? ' ' + f.contacto : ''}! Soy Cristian, de Detrás del Mostrador. Gracias por recibirme en ${f.nombre}. Te dejo la presentación cortita: https://detrasdelmostrador.github.io/presentacion/\nLa app se prueba 14 días gratis. ¿Te la dejo instalada?`;
  const msgPropuesta = (f) => {
    const p = f.plan || {}; const acc = (p.acciones || []).filter((a) => !a.hecha).slice(0, 5);
    return `Hola${f.contacto ? ' ' + f.contacto : ''}! Te paso lo que charlamos para ${f.nombre}:\n\n${p.objetivo ? `🎯 Objetivo: ${p.objetivo}\n\n` : ''}${acc.length ? 'Pasos:\n' + acc.map((a, i) => `${i + 1}. ${a.txt}`).join('\n') + '\n\n' : ''}${f.servicio ? `Servicio: ${f.servicio}${f.precio ? ` · ${money(f.precio)} por mes` : ''}\n` : ''}Los primeros 14 días son gratis y sin contrato. ¿Arrancamos?\n\nCristian · Detrás del Mostrador`;
  };

  // ---------- Servicios y precios ----------
  function vistaServicios() {
    root.innerHTML = `
      <div class="pm-head"><div><p class="kicker">Para mostrar</p><h1>Servicios</h1></div>
        <div class="quick"><a class="btn main" href="../presentacion/" target="_blank" rel="noopener">Abrir presentación</a></div></div>
      <h2 class="sec-t">Con abono mensual</h2>
      <div class="serv-g">${SERV.map((s) => `<div class="card serv"><h2>${esc(s.nombre)}</h2><b>${s.precio ? money(s.precio) + '<small>/mes</small>' : 'A medida'}</b><p>${esc(s.detalle || '')}</p></div>`).join('')}</div>
      <h2 class="sec-t">Sin abono</h2>
      <div class="serv-g">${(C.sueltos || []).map((s) => `<div class="card serv"><h2>${esc(s.nombre)}</h2><b>${money(s.precio)}</b><p>${esc(s.detalle || '')}</p></div>`).join('')}</div>
      <p class="opt small">El abono de cada cliente se arma con los servicios que elija. Los precios se cambian en app/nube-config.js.</p>
      <div class="card"><h2 class="ctitle">Lo que siempre se dice</h2>
        <ul class="tips"><li><b>14 días gratis</b>, sin tarjeta y sin contrato.</li><li>Diagnóstico sin cargo.</li><li>Precios fijos por 3 meses.</li><li>Si pasa a abono, el primer mes va a mitad de precio.</li><li>La app anda sin internet y los datos quedan en la nube.</li></ul></div>
      <div class="card"><h2 class="ctitle">Mostrar la app funcionando</h2>
        <p class="opt">Abrí la app con datos de ejemplo para que vean cómo queda su caja, el fiado y el stock.</p>
        <div class="row-btns"><a class="btn" href="../app/?nube=demo" target="_blank" rel="noopener">Abrir app de ejemplo</a><a class="btn" href="../" target="_blank" rel="noopener">Página web</a></div></div>`;
  }

  // ---------- Mi plan: misión, visión y metas con el avance real ----------
  const PLAN = {
    mision: 'Ayudar a los comercios de barrio de Mendoza a vender más y a no perder plata, con herramientas simples y la experiencia real de alguien que estuvo detrás del mostrador.',
    vision: 'Ser en 3 años la referencia de los comercios de barrio de Argentina para manejar precios, compras y redes.',
    valores: [['Simpleza', 'Si no se entiende en un minuto, no sirve.'], ['Honestidad', 'Nunca inventar resultados ni testimonios.'], ['Cercanía', 'Hablamos de vos, en su local.'], ['Resultados a la vista', 'Cada mes el cliente ve qué se hizo y cuánta plata cambió.']],
    etapas: [['2026-12', '2027-01', 'Validar', '20 visitas y 3 clientes pagando'], ['2027-02', '2027-04', 'Crecer', '8 a 10 clientes, $1.000.000 por mes'], ['2027-05', '2027-07', 'Ordenar', 'Casos publicados, compra agrupada, lista de espera'], ['2027-08', '2027-11', 'Escalar', 'Sumar gente o socios']],
  };
  async function vistaPlan() {
    const fs = await todas();
    const ahora = new Date(); const mes = isoLocal(ahora).slice(0, 7);
    const lunes = new Date(ahora); lunes.setHours(0, 0, 0, 0); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
    const visitas = fs.flatMap((f) => (f.notas || []).filter((n) => n.visita));
    const visMes = visitas.filter((n) => n.fecha.startsWith(mes)).length + fs.filter((f) => f.visitadaEl?.startsWith(mes) && !(f.notas || []).some((n) => n.visita)).length;
    const visSem = visitas.filter((n) => new Date(n.fecha) >= lunes).length;
    const diagMes = fs.filter((f) => Object.values(f.diag || {}).filter((v) => v != null).length >= 4 && (f.actualizada || '').startsWith(mes)).length;
    const nuevos = fs.filter((f) => f.etapa === 'cliente' && (f.clienteDesde || '').startsWith(mes)).length;
    const clientes = fs.filter((f) => f.etapa === 'cliente');
    const ingreso = clientes.reduce((s, f) => s + (Number(f.precio) || 0), 0);
    const propuestas = fs.filter((f) => ['propuesta', 'prueba', 'cliente', 'no'].includes(f.etapa) && f.etapa !== 'visitar');
    const conv = propuestas.length ? clientes.length / propuestas.length : null;
    const meta = (t, v, m, fmt = (x) => x) => { const p = Math.min(1, m ? v / m : 0); return `<div class="meta"><div class="meta-h"><span>${t}</span><b>${fmt(v)} <small>/ ${fmt(m)}</small></b></div><div class="meta-b"><i style="width:${p * 100}%" class="${p >= 1 ? 'ok' : ''}"></i></div></div>`; };
    const et = PLAN.etapas.find(([d, h]) => mes >= d && mes <= h) || PLAN.etapas[0];
    root.innerHTML = `
      <div class="pm-head"><div><p class="kicker">${ahora.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</p><h1>Tablero</h1></div>
        <div class="quick"><a class="btn main" href="#calle/nueva">+ Nueva ficha</a></div></div>
      <div class="embudo">${ETAPAS.filter(([k]) => k !== 'no').map(([k, t]) => `<a href="#calle" data-fe="${k}" class="e-${k}"><b>${fs.filter((f) => f.etapa === k).length}</b><span>${t}</span></a>`).join('')}</div>
      ${pendHTML(fs)}
      <div class="card"><h2 class="ctitle">Metas del mes</h2>
        <div class="metas">
          ${meta('Visitas', visMes, 20)}${meta('Diagnósticos', diagMes, 10)}${meta('Clientes nuevos', nuevos, 3)}${meta('Ingreso por abonos', ingreso, 450000, money)}
        </div>
        <p class="opt small">Esta semana: ${visSem} de 5 visitas. ${conv != null ? `Conversión: ${Math.round(conv * 100)}% (meta 50%).` : ''} Equilibrio con 3 clientes; techo trabajando solo: 12 a 15.</p>
      </div>
      <div class="card mv"><p class="kicker">Misión</p><p class="mv-t">${esc(PLAN.mision)}</p><p class="kicker">Visión</p><p class="mv-t">${esc(PLAN.vision)}</p></div>
      <div class="card"><h2 class="ctitle">Los próximos 12 meses</h2>
        <ol class="etapas">${PLAN.etapas.map(([d, h, n, t]) => `<li class="${n === et[2] ? 'now' : mes > h ? 'done' : ''}"><b>${n}</b><span>${t}</span><small>${fechaMes(d)} a ${fechaMes(h)}</small></li>`).join('')}</ol>
      </div>
      <div class="card"><h2 class="ctitle">Valores</h2><ul class="tips">${PLAN.valores.map(([n, t]) => `<li><b>${n}:</b> ${t}</li>`).join('')}</ul></div>
      <div class="card"><h2 class="ctitle">Cliente ideal</h2><p class="opt" style="margin:0">Comercio de barrio de Mendoza, con el dueño detrás del mostrador y sin sistema: almacén, kiosco, despensa, verdulería, dietética o autoservicio chico, de 1 a 5 empleados. Compra a un mayorista y a 2 o más preventistas, pone precios a mano y tarda en actualizarlos, y tiene las redes abandonadas.</p></div>`;
  }
  function pendHTML(fs) {
    const hoy = hoyISO();
    const pend = fs.filter((f) => f.proxFecha && f.proxFecha <= hoy && f.etapa !== 'no').sort((a, b) => a.proxFecha.localeCompare(b.proxFecha));
    const prox = fs.filter((f) => f.proxFecha && f.proxFecha > hoy && f.etapa !== 'no').sort((a, b) => a.proxFecha.localeCompare(b.proxFecha)).slice(0, 4);
    if (!pend.length && !prox.length) return '';
    return `<div class="card"><h2 class="ctitle">Para hacer</h2><ul class="alertas">${pend.map((f) => `<li><i>📌</i><div><b>${esc(f.nombre)}</b>${esc(f.proxAccion || 'Seguimiento')} · ${f.proxFecha < hoy ? `<span class="down">atrasado (${fechaC(f.proxFecha)})</span>` : 'hoy'}</div><a href="#calle/${f.id}">Abrir</a></li>`).join('')}${prox.map((f) => `<li><i>🗓️</i><div><b>${esc(f.nombre)}</b>${esc(f.proxAccion || 'Seguimiento')} · ${fechaC(f.proxFecha)}</div><a href="#calle/${f.id}">Abrir</a></li>`).join('')}</ul></div>`;
  }
  const fechaMes = (ym) => new Date(ym + '-15').toLocaleDateString('es-AR', { month: 'short', year: '2-digit' });

  // ---------- Copia de seguridad ----------
  async function exportar() {
    const fichas = await todas(); const fotos = await tx('fotos', 'readonly', (s) => s.getAll());
    const b64 = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    const out = { v: 1, fecha: new Date().toISOString(), fichas, fotos: await Promise.all(fotos.map(async (f) => ({ ...f, blob: await b64(f.blob) }))) };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
    a.download = `fichas-comercios-${hoyISO()}.json`; a.click();
  }
  // Mismas columnas que la pestaña "Clientes" de tu planilla
  async function csv() {
    const fs = await todas(); const fotosN = {};
    for (const f of fs) fotosN[f.id] = (await fotosDe(f.id)).length;
    const si = (v) => (v ? 'Sí' : '');
    const filas = [['Comercio', 'Estado', 'WhatsApp', 'Próximo paso', 'Fecha', 'Rubro', 'Dueño', 'Dirección', 'Horarios', 'Paquete', 'Precio mensual ($)', 'Medio de pago', 'Cuenta profesional', 'Acceso Instagram', 'Acceso TikTok', 'Fotos sacadas', 'Factura del mayorista', 'Margen deseado', 'Qué vende más', 'Permiso para publicar', 'Notas']]
      .concat(fs.map((f) => [f.nombre, ETQ[f.etapa], f.tel, f.proxAccion, f.proxFecha, f.rubro, f.contacto, f.barrio, f.horario, f.servicio, f.precio || '', f.medioPago, si(f.pedir?.profesional), si(f.pedir?.ig), si(f.pedir?.tt), si(fotosN[f.id] || f.pedir?.fotos), si(f.pedir?.factura), f.margen, f.nec?.vendeMas, si(f.pedir?.permiso), [f.dolor, ...(f.notas || []).map((n) => n.txt)].filter(Boolean).join(' / ')]));
    const txt = '\ufeff' + filas.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' })); a.download = `clientes-${hoyISO()}.csv`; a.click();
  }
  async function importar(e) {
    const file = e.target.files[0]; if (!file) return;
    try {
      const d = JSON.parse(await file.text()); if (!Array.isArray(d.fichas)) throw 0;
      for (const f of d.fichas) await tx('fichas', 'readwrite', (s) => s.put(f));
      for (const f of d.fotos || []) { const blob = await (await fetch(f.blob)).blob(); await guardarFoto({ ...f, blob }); }
      toast(`Cargadas ${d.fichas.length} fichas.`); vistaLista();
    } catch { toast('Ese archivo no es una copia de fichas.'); }
  }

  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

  // ---------- Acciones ----------
  root.addEventListener('click', async (e) => {
    const ch = e.target.closest('[data-chip]');
    if (ch) {
      const box = ch.closest('[data-chips]'); const inp = root.querySelector(`input[name="${box.dataset.chips}"]`);
      const on = ch.getAttribute('aria-pressed') !== 'true';
      box.querySelectorAll('[data-chip]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      ch.setAttribute('aria-pressed', String(on)); inp.value = on ? ch.dataset.chip : '';
      const fm = $('#fFicha'); const pt = $('#pasoTxt');
      if (pt) pt.textContent = fm.proxAccion.value ? `📌 ${fm.proxAccion.value}${fm.proxFecha.value ? ' · ' + fechaC(fm.proxFecha.value) : ''}` : 'Tocá un paso y cuándo.';
      return;
    }
    const d = e.target.closest('[data-diag]');
    if (d) { await leerForm(); actual.diag = actual.diag || {}; const v = Number(d.dataset.v); actual.diag[d.dataset.diag] = actual.diag[d.dataset.diag] === v ? null : v; const y = scrollY; await vistaFichaDesde(actual); scrollTo(0, y); return; }
    const fe = e.target.closest('[data-fe]'); if (fe) { filtroE = fe.dataset.fe; return; }
    const t = e.target.closest('[data-c]'); if (!t) return;
    const c = t.dataset.c;
    if (c === 'nueva') location.hash = 'calle/nueva';
    if (c === 'exportar') exportar();
    if (c === 'csv') csv();
    if (c === 'borrar' && confirm(`¿Borrar la ficha de ${actual.nombre} y sus fotos?`)) { await borrarF(actual.id); location.hash = 'calle'; }
    if (c === 'delfoto' && confirm('¿Borrar esta foto?')) { await borrarFoto(t.dataset.id); t.closest('figure').remove(); }
    if (c === 'gps') {
      if (!navigator.geolocation) return toast('Este celular no da la ubicación.');
      t.disabled = true; t.textContent = 'Buscando…';
      navigator.geolocation.getCurrentPosition(async (p) => { await leerForm(); actual.gps = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }; toast('Ubicación guardada.'); vistaFichaDesde(actual); },
        () => { t.disabled = false; t.textContent = '📍 Guardar ubicación'; toast('No se pudo obtener la ubicación. Revisá el permiso.'); }, { enableHighAccuracy: true, timeout: 15000 });
    }
    if (c === 'addacc') { const box = $('#cAcc'); box.insertAdjacentHTML('beforeend', accion({ txt: '', hecha: false }, box.children.length)); box.lastElementChild.querySelector('.acc-t').focus(); }
    if (c === 'delacc') t.closest('.acc-i').remove();
    if (c === 'sugacc') { await leerForm(); const ya = new Set(actual.plan.acciones.map((a) => a.txt)); accionesSugeridas(actual).forEach((txt) => { if (!ya.has(txt)) actual.plan.acciones.push({ txt, hecha: false }); }); if (!actual.plan.objetivo) actual.plan.objetivo = 'Ordenar los números y saber la ganancia real del negocio'; vistaFichaDesde(actual); }
    if (c === 'nota') { const v = $('#cNota').value.trim(); if (!v) return; await leerForm(); actual.notas = actual.notas || []; actual.notas.push({ fecha: new Date().toISOString(), txt: v, visita: $('#cVisita') ? $('#cVisita').checked : true }); vistaFichaDesde(actual); toast('Nota agregada.'); }
    if (c === 'verplan') { await leerForm(); const w = $('#dlgPlan'); $('#planTxt').textContent = msgPropuesta(actual); $('#planWa').href = actual.tel ? waLink(actual.tel, msgPropuesta(actual)) : '#'; $('#planWa').hidden = !actual.tel; w.showModal(); }
  });
  // Re-pinta la ficha sin perder lo escrito (aunque no esté guardada)
  async function vistaFichaDesde(f) {
    await guardarF(f); // se guarda como borrador para no perder nada
    if (location.hash !== '#calle/' + f.id) location.hash = 'calle/' + f.id; else await vistaFicha(f.id);
  }
  $('#planCopiar')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#planTxt').textContent); toast('Copiado.'); } catch { toast('No se pudo copiar.'); } });

  // ---------- Rutas ----------
  window.DDMCalle = {
    mostrar(ruta) {
      const [, id] = ruta.split('/');
      if (ruta.startsWith('servicios')) return vistaServicios();
      if (ruta.startsWith('plan')) return vistaPlan();
      return id ? vistaFicha(id) : vistaLista();
    },
  };
})();
