/* Detrás del Mostrador · cuenta en la nube, prueba gratis y abono.
   No toca app.js: escucha cuando la app guarda en localStorage y sube una copia. */
(() => {
  'use strict';
  const { modo, api, estadoDe, diasHasta, config: C } = window.DDMApi || {};
  if (!api) return; // modo local: la app sigue como siempre

  const KEY = 'ddm-gestion-v1';
  const KC = 'ddm-nube-comercio';
  const KS = 'ddm-nube-subido';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
  const money = (n) => '$ ' + nf.format(Math.round(n || 0));
  const fecha = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
  const leerLocal = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  const cache = { get: () => { try { return JSON.parse(localStorage.getItem(KC)); } catch { return null; } }, set: (c) => { try { localStorage.setItem(KC, JSON.stringify(c)); } catch {} } };
  // El servicio y el precio de cada comercio los pone Detrás del Mostrador desde el panel
  const abono = (c) => ({ nombre: (c && c.servicio) || '', precio: Number(c && c.precio) || 0 });
  const tieneAbono = (c) => abono(c).precio > 0;

  let comercio = null;
  let email = '';

  // ---------- Indicadores que ve el panel del dueño ----------
  function kpis(S) {
    if (!S) return {};
    const movs = S.movs || [];
    const ahora = new Date();
    const iniMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const iniAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
    const mismoDiaAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, ahora.getDate(), 23, 59);
    const hoy = ahora.toDateString();
    let vMes = 0, nMes = 0, gMes = 0, vAnt = 0, vHoy = 0, cmvMes = 0, conCosto = 0, ult = 0;
    const porMedio = {}, porCat = {}, porDia = {};
    for (const m of movs) {
      const f = new Date(m.fecha); const t = +f; if (t > ult) ult = t;
      const monto = Number(m.monto) || 0;
      if (m.tipo === 'venta') {
        if (f >= iniMes) {
          vMes += monto; nMes++; porMedio[m.medio] = (porMedio[m.medio] || 0) + monto;
          const k = f.getDate(); porDia[k] = (porDia[k] || 0) + monto;
          if (Array.isArray(m.items) && m.items.length) {
            conCosto += monto;
            for (const it of m.items) cmvMes += (Number(it.costo) || 0) * (Number(it.cant) || 0);
          }
        } else if (f >= iniAnt && f <= mismoDiaAnt) vAnt += monto;
        if (f.toDateString() === hoy) vHoy += monto;
      }
      if (m.tipo === 'gasto' && f >= iniMes) { gMes += monto; porCat[m.categoria || 'Otros'] = (porCat[m.categoria || 'Otros'] || 0) + monto; }
    }
    // Fiado pendiente
    let fiado = 0, deudores = 0;
    for (const c of S.clientes || []) {
      let s = 0;
      for (const m of movs) if (m.clienteId === c.id) s += m.tipo === 'venta' && m.medio === 'fiado' ? m.monto : m.tipo === 'cobro' ? -m.monto : 0;
      if (s > 0) { fiado += s; deudores++; }
    }
    // Stock (si la app tiene productos)
    let stockValor = 0, bajoMinimo = 0, margenLista = null;
    const prods = S.productos || [];
    if (prods.length) {
      const cant = {};
      for (const x of S.stock || []) cant[x.productoId] = (cant[x.productoId] || 0) + (Number(x.cant) || 0);
      for (const m of movs) if (m.tipo === 'venta' && Array.isArray(m.items)) for (const it of m.items) cant[it.productoId] = (cant[it.productoId] || 0) - (Number(it.cant) || 0);
      let sumP = 0, sumC = 0;
      for (const p of prods) {
        const q = cant[p.id] || 0;
        stockValor += Math.max(0, q) * (Number(p.costo) || 0);
        if (Number(p.minimo) > 0 && q < Number(p.minimo)) bajoMinimo++;
        if (p.precio > 0 && p.costo > 0) { sumP += Number(p.precio); sumC += Number(p.costo); }
      }
      if (sumP) margenLista = (sumP - sumC) / sumP;
    }
    const margenVentas = conCosto ? (conCosto - cmvMes) / conCosto : margenLista;
    return {
      nombre: S.cfg?.nombre || '', ventasHoy: vHoy, ventasMes: vMes, ventasMesAnt: vAnt, cantVentasMes: nMes,
      ticket: nMes ? vMes / nMes : 0, gastosMes: gMes, resultadoMes: vMes - gMes, margen: margenVentas,
      fiado, deudores, clientes: (S.clientes || []).length, productos: prods.length, stockValor, bajoMinimo,
      porMedio, porCat, porDia, ultimoMov: ult ? new Date(ult).toISOString() : null, movs: movs.length,
      calculado: new Date().toISOString(),
    };
  }

  // ---------- Subir copia ----------
  let timer = null, subiendo = false, pendiente = false;
  const LISTAS = ['movs', 'clientes', 'productos', 'proveedores', 'compras', 'stock', 'pedidos', 'turnos', 'servicios'];
  const cuenta = (x) => LISTAS.reduce((n, k) => n + (x && Array.isArray(x[k]) ? x[k].length : 0), 0);
  function programarSubida(ms = 4000) { clearTimeout(timer); timer = setTimeout(subir, ms); }
  // Devuelve true solo si la copia de la nube quedó igual a lo que hay en el celular.
  async function subir() {
    if (!comercio || !navigator.onLine) return false;
    if (subiendo) { pendiente = true; return false; }
    const S = leerLocal(); if (!S) return false;
    // Nunca pisar la copia de la nube con datos de ejemplo ni con un celular vacío (después de "Borrar todo")
    if (S.cfg && S.cfg.demo) return false;
    if (!cuenta(S)) return false;
    subiendo = true; pendiente = false;
    let ok = false;
    try {
      await api.subir(comercio.id, S, kpis(S));
      localStorage.setItem(KS, new Date().toISOString());
      pintarEstadoNube();
      ok = true;
    } catch (e) { /* se reintenta en el próximo guardado o al volver internet */ }
    subiendo = false;
    if (pendiente) { pendiente = false; programarSubida(500); }
    return ok;
  }
  // Detecta cada vez que la app guarda (sin tocar app.js)
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { setItem.call(this, k, v); if (this === localStorage && k === KEY) programarSubida(); };
  window.addEventListener('online', () => programarSubida(500));

  function reemplazarLocal(estado) {
    if (window.DDM && typeof window.DDM.reemplazar === 'function') return window.DDM.reemplazar(estado);
    setItem.call(localStorage, KEY, JSON.stringify(estado));
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
  }

  // ---------- Pantallas ----------
  const gate = document.createElement('div');
  gate.className = 'gate'; gate.id = 'gate'; gate.hidden = true;
  document.body.appendChild(gate);
  const banner = document.createElement('div');
  banner.className = 'nube-banner'; banner.hidden = true;
  const main = $('#main') || document.body; main.prepend(banner);

  const marca = `<div class="gate-brand"><img src="icons/icon-192.png" alt="" width="56" height="56"><span>Detrás del<br>Mostrador</span></div>`;
  function mostrar(html) { gate.innerHTML = `<div class="gate-card">${marca}${html}</div>`; gate.hidden = false; document.documentElement.classList.add('gated'); }
  function ocultar() { gate.hidden = true; document.documentElement.classList.remove('gated'); }
  const msgErr = (e) => {
    const t = String(e && e.message || e);
    if (/fetch|network|conexi/i.test(t)) return 'No hay internet. Probá de nuevo en un rato.';
    const seg = t.match(/after (\d+) seconds/i);
    if (seg) return `Por seguridad, esperá ${seg[1]} segundos antes de pedir otro código.`;
    if (/rate limit|too many/i.test(t)) return 'Pediste muchos códigos seguidos. Esperá unos minutos y probá de nuevo.';
    if (/expired|invalid|otp/i.test(t)) return 'El código no es válido o ya venció. Pedí uno nuevo.';
    if (/sending.*email/i.test(t)) return 'No pudimos mandar el email. Probá de nuevo en un rato.';
    return t;
  };

  function pantallaEmail(err = '') {
    mostrar(`
      <h1>Tu negocio, ordenado</h1>
      <p class="gate-sub">Entrá con tu email. Te mandamos un código por email, sin contraseñas.</p>
      <form id="fEmail" class="gate-form">
        <label>Tu email<input type="email" name="email" required autocomplete="email" inputmode="email" placeholder="nombre@gmail.com" value="${esc(email)}"></label>
        <p class="gate-err" role="alert">${esc(err)}</p>
        <button class="btn main big" type="submit">Mandame el código</button>
      </form>
      <ul class="gate-pts">
        <li><b>${C.diasPrueba || 14} días gratis</b>, sin tarjeta.</li>
        <li>Después, un <b>abono mensual según el servicio</b> que elijas. Pagás ${conMP() ? 'con Mercado Pago, transferencia o efectivo' : 'por transferencia o en efectivo'}.</li>
        <li>Tus datos quedan guardados en la nube aunque pierdas el celular.</li>
      </ul>
      ${modo === 'demo' ? '<p class="gate-demo">Modo prueba: no se manda ningún email. Poné cualquier código de 6 números.</p>' : ''}`);
    $('#fEmail').addEventListener('submit', async (e) => {
      e.preventDefault();
      email = e.target.email.value.trim().toLowerCase();
      const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Enviando…';
      try { await api.enviarCodigo(email); pantallaCodigo(); }
      catch (er) { pantallaEmail(msgErr(er)); }
    });
  }

  function pantallaCodigo(err = '') {
    mostrar(`
      <h1>Revisá tu email</h1>
      <p class="gate-sub">Te mandamos un código a <b>${esc(email)}</b>. Si no lo ves, mirá en Spam o Promociones.</p>
      <form id="fCod" class="gate-form">
        <label>Código del email<input name="cod" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" class="code-in" placeholder="••••••••"></label>
        <p class="gate-err" role="alert">${esc(err)}</p>
        <button class="btn main big" type="submit">Entrar</button>
        <button class="link" type="button" id="otroMail">Usar otro email</button>
      </form>`);
    $('#otroMail').onclick = () => pantallaEmail();
    $('#fCod').addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Entrando…';
      try { await api.verificar(email, e.target.cod.value.replace(/\D/g, '')); await arrancar(); }
      catch (er) { pantallaCodigo(/token|otp|expired|invalid/i.test(er.message) ? 'El código no es correcto o ya venció. Pedí uno nuevo.' : msgErr(er)); }
    });
  }

  function pantallaAlta(err = '') {
    const S = leerLocal();
    mostrar(`
      <h1>Contanos de tu negocio</h1>
      <p class="gate-sub">Arrancás con <b>${C.diasPrueba || 14} días gratis</b>. No te pedimos tarjeta.</p>
      <form id="fAlta" class="gate-form">
        <label>Nombre del negocio<input name="nombre" required maxlength="60" value="${esc(S?.cfg?.nombre || '')}" placeholder="Almacén La Esquina"></label>
        <label>Rubro<select name="rubro">
          ${['Almacén', 'Kiosco', 'Verdulería', 'Carnicería', 'Panadería', 'Ferretería', 'Librería', 'Dietética', 'Otro'].map((r) => `<option>${r}</option>`).join('')}
        </select></label>
        <label>Barrio y departamento<input name="barrio" maxlength="60" placeholder="Ej. Barrio Bombal, Godoy Cruz"></label>
        <label>WhatsApp<input name="telefono" inputmode="tel" maxlength="30" placeholder="261 15..."></label>
        <label class="chk"><input type="checkbox" name="acepta" checked> Acepto que Detrás del Mostrador vea mis números para ayudarme a mejorar el negocio. Nunca los compartimos.</label>
        <label class="chk"><input type="checkbox" name="terminos" required> <span>Leí y acepto el <a href="/legal/#contrato" target="_blank" rel="noopener">contrato de suscripción</a>, las <a href="/legal/#bases" target="_blank" rel="noopener">bases de la prueba gratis</a> y la <a href="/legal/#privacidad" target="_blank" rel="noopener">política de privacidad</a>.</span></label>
        <p class="gate-err" role="alert">${esc(err)}</p>
        <button class="btn main big" type="submit">Empezar la prueba gratis</button>
        <p class="gate-legal">Al tocar el botón firmás el contrato de forma electrónica con tu email. Podés arrepentirte dentro de los 10 días y dar de baja cuando quieras.</p>
      </form>`);
    $('#fAlta').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target; const b = f.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Creando…';
      try {
        if (!f.terminos.checked) throw new Error('Para seguir, marcá que aceptás el contrato.');
        comercio = await api.crearComercio({ nombre: f.nombre.value.trim(), rubro: f.rubro.value, barrio: f.barrio.value.trim(), telefono: f.telefono.value.trim(), acepta: f.acepta.checked });
        comercio = await registrarAceptacion(comercio);
        cache.set(comercio);
        const S = leerLocal();
        if (S && !S.cfg?.nombre) { S.cfg = Object.assign({}, S.cfg, { nombre: comercio.nombre }); reemplazarLocal(S); }
        await sincronizarAlEntrar(); aplicarEstado();
      } catch (er) { pantallaAlta(msgErr(er)); }
    });
  }

  // ---------- Contrato: aceptación (firma electrónica) ----------
  const VER = C.terminosVersion || '2026-12-03';
  async function registrarAceptacion(c) {
    try { return (await api.aceptarTerminos(VER, navigator.userAgent)) || c; }
    catch (er) { console.warn('Aceptación sin registrar en la nube todavía', er); return c; }
  }
  // Si la base ya guarda la versión (campo presente) y no es la vigente, se pide aceptar la nueva.
  const faltaAceptar = (c) => c && Object.prototype.hasOwnProperty.call(c, 'terminos_version') && c.terminos_version !== VER;
  function pantallaTerminos(err = '') {
    const nuevo = !comercio.terminos_version;
    mostrar(`
      <h1>${nuevo ? 'Nuestro contrato, en palabras simples' : 'Actualizamos el contrato'}</h1>
      <p class="gate-sub">${nuevo ? 'Para seguir usando la app con la nube, necesitamos que aceptes el contrato de suscripción.' : 'Publicamos una versión nueva. Si no estás de acuerdo, podés dar de baja sin costo.'}</p>
      <ul class="gate-list">
        <li>Abono mensual por adelantado, sin permanencia ni multa.</li>
        <li>Te avisamos cambios de precio con 30 días.</li>
        <li>Tus datos son tuyos: no los vendemos y no se borran si te atrasás.</li>
        <li>10 días para arrepentirte y baja cuando quieras.</li>
      </ul>
      <form id="fTer" class="gate-form">
        <label class="chk"><input type="checkbox" name="ok" required> <span>Leí y acepto el <a href="/legal/" target="_blank" rel="noopener">contrato, las bases y la privacidad</a> (versión ${esc(VER)}).</span></label>
        <p class="gate-err" role="alert">${esc(err)}</p>
        <button class="btn main big" type="submit">Acepto y sigo</button>
        <a class="link" href="/baja/?tipo=baja" target="_blank" rel="noopener">No acepto: quiero dar de baja</a>
      </form>`);
    $('#fTer').addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Guardando…';
      try { const c = await api.aceptarTerminos(VER, navigator.userAgent); if (c) comercio = c; else comercio.terminos_version = VER; cache.set(comercio); aplicarEstado(); }
      catch (er) { pantallaTerminos(msgErr(er)); }
    });
  }
  const linksLegales = () => `<p class="cuenta-legal"><a href="/legal/" target="_blank" rel="noopener">Contrato y privacidad</a> · <a href="/baja/?tipo=arrepentimiento" target="_blank" rel="noopener">Botón de arrepentimiento</a> · <a href="/baja/?tipo=baja" target="_blank" rel="noopener">Botón de baja</a></p>`;

  async function irAPagar(btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Abriendo Mercado Pago…'; }
    try { location.href = await api.linkPago(comercio.id); }
    catch (e) { if (btn) { btn.disabled = false; btn.textContent = 'Pagar con Mercado Pago'; } alert(msgErr(e)); }
  }
  const waAyuda = (txt) => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(txt)}`;
  const conMP = () => C.mercadoPago !== false;
  function bloqueTransfer(monto) {
    const msg = `Hola, soy de ${comercio.nombre}. Te mando el comprobante de la transferencia del abono${monto ? ` (${money(monto)})` : ''}.`;
    if (!C.alias && !C.qr) return `<a class="btn ${conMP() ? '' : 'main '}big" href="${waAyuda(`Hola, soy de ${comercio.nombre}. Quiero pagar el abono de la app por transferencia o en efectivo.`)}" target="_blank" rel="noopener">Pagar por transferencia o efectivo</a>`;
    return `<div class="gate-transfer">
        <span>Pagá${monto ? ` <b>${money(monto)}</b>` : ''} por transferencia</span>
        ${C.alias ? `<div class="alias-row"><span>Alias</span><code>${esc(C.alias)}</code><button class="btn sm" type="button" data-nube="copiar-alias">Copiar</button></div>` : ''}
        ${C.titular ? `<small>A nombre de ${esc(C.titular)}${C.banco ? ` · ${esc(C.banco)}` : ''}</small>` : ''}
        ${C.qr ? `<span class="qr-cap">o escaneá este QR con la app de tu banco o billetera</span><img class="qr-cobro" src="${esc(C.qr)}" alt="QR para pagar el abono">` : ''}
      </div>
      <a class="btn ${conMP() ? '' : 'main '}big" href="${waAyuda(msg)}" target="_blank" rel="noopener">Mandar el comprobante por WhatsApp</a>
      <a class="link" href="/pagar/?c=${encodeURIComponent(comercio.nombre || '')}&m=${monto || ''}" target="_blank" rel="noopener">Abrir los datos de pago para compartir</a>`;
  }

  function pantallaBloqueo() {
    const p = abono(comercio);
    const fin = comercio.pago_hasta || comercio.prueba_hasta;
    const conPrecio = p.precio > 0;
    mostrar(`
      <h1>${comercio.pago_hasta ? 'Se venció tu abono' : 'Terminó tu prueba gratis'}</h1>
      <p class="gate-sub">${esc(comercio.nombre)} · venció el ${fecha(fin)}. Tus datos están guardados y no se pierde nada: apenas pagues, la app vuelve a abrir.</p>
      ${conPrecio
        ? `<div class="gate-plan"><span>${esc(p.nombre || 'Tu abono')}</span><b>${money(p.precio)}<small>/mes</small></b></div>
      ${conMP() ? '<button class="btn main big" type="button" id="bPagar">Pagar con Mercado Pago</button>' : ''}
      ${bloqueTransfer(p.precio)}
      <p class="gate-sub">Apenas confirmamos el pago, la app vuelve a abrir.</p>`
        : `<div class="gate-plan"><span>Elegí tu servicio</span><p>El abono depende de lo que necesites: solo la app, precios al día, redes o un combo. Escribinos y lo armamos juntos.</p></div>
      <a class="btn main big" href="${waAyuda(`Hola, soy de ${comercio.nombre}. Terminó mi prueba de la app y quiero elegir un servicio.`)}" target="_blank" rel="noopener">Elegir mi servicio por WhatsApp</a>`}
      <div class="gate-foot"><button class="link" type="button" id="bCopia">Bajar una copia de mis datos</button><button class="link" type="button" id="bSalir">Salir</button></div>
      ${linksLegales()}`);
    if (conPrecio && conMP()) $('#bPagar').onclick = (e) => irAPagar(e.currentTarget);
    $('#bCopia').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([localStorage.getItem(KEY) || '{}'], { type: 'application/json' })); a.download = 'copia-mostrador.json'; a.click(); };
    $('#bSalir').onclick = salir;
  }

  function pintarEstadoNube() {
    const el = $('#nubeEstado'); if (!el) return;
    const t = localStorage.getItem(KS);
    el.textContent = t ? `Copia en la nube: ${new Date(t).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Todavía sin copia en la nube';
  }

  function aplicarEstado() {
    const est = estadoDe(comercio);
    if (est === 'vencido') return pantallaBloqueo();
    if (faltaAceptar(comercio)) return pantallaTerminos();
    ocultar();
    const d = diasHasta(est === 'prueba' ? comercio.prueba_hasta : comercio.pago_hasta || comercio.prueba_hasta);
    if (est === 'prueba' || est === 'gracia' || (est === 'activo' && d <= 5 && !comercio.mp_preapproval)) {
      const txt = est === 'prueba' ? `Prueba gratis: te ${d === 1 ? 'queda 1 día' : `quedan ${d} días`}.` : est === 'gracia' ? 'Tu abono venció. Pagalo para no perder el acceso.' : `Tu abono vence en ${d} días.`;
      banner.className = 'nube-banner' + (est === 'gracia' || d <= 3 ? ' urge' : '');
      banner.innerHTML = `<span>${txt}</span>${tieneAbono(comercio) ? `<button class="btn sm main" type="button" data-nube="${conMP() ? 'pagar' : 'cuenta'}">Activar abono</button>` : `<a class="btn sm main" href="${waAyuda(`Hola, soy de ${comercio.nombre}. Estoy probando la app y quiero elegir un servicio.`)}" target="_blank" rel="noopener">Elegir servicio</a>`}`;
      banner.hidden = false;
    } else banner.hidden = true;
    pintarCuenta();
  }

  // ---------- "Mi cuenta" (se agrega a Ajustes y al menú) ----------
  const dlg = document.createElement('dialog');
  dlg.id = 'dlgCuenta';
  document.body.appendChild(dlg);
  function pintarCuenta() {
    if (!comercio) return;
    const est = estadoDe(comercio), p = abono(comercio);
    const etiqueta = { prueba: 'Prueba gratis', activo: 'Al día', gracia: 'Vencido (días de gracia)', vencido: 'Vencido' }[est];
    const hasta = est === 'prueba' ? comercio.prueba_hasta : comercio.pago_hasta;
    dlg.innerHTML = `<form method="dialog">
      <h2>Mi cuenta</h2>
      <div class="cuenta-top"><b>${esc(comercio.nombre)}</b><span>${esc(email || comercio.email || '')}</span></div>
      <dl class="cuenta-dl">
        <dt>Servicio</dt><dd>${p.precio > 0 ? `${esc(p.nombre || 'Abono mensual')} · ${money(p.precio)}/mes` : 'A definir: escribinos y lo elegimos juntos'}</dd>
        <dt>Estado</dt><dd><span class="pill ${est}">${etiqueta}</span>${hasta ? ` hasta el ${fecha(hasta)}` : ''}</dd>
        <dt>Pago</dt><dd>${comercio.mp_preapproval ? 'Débito automático con Mercado Pago' : conMP() ? 'Sin débito automático' : 'Por transferencia, mes a mes'}</dd>
      </dl>
      ${!conMP() && tieneAbono(comercio) ? bloqueTransfer(p.precio) : ''}
      <p class="nube-estado" id="nubeEstado"></p>
      <div class="row-btns">
        ${(comercio.mp_preapproval && est === 'activo') || !tieneAbono(comercio) || !conMP() ? '' : '<button class="btn main" type="button" data-nube="pagar">Pagar con Mercado Pago</button>'}
        <button class="btn" type="button" data-nube="subir">Guardar copia ahora</button>
      </div>
      ${linksLegales()}
      <p class="cuenta-ayuda">¿Dudas o querés pagar en efectivo? <a href="${waAyuda(`Hola, soy de ${comercio.nombre}. Tengo una consulta sobre la app.`)}" target="_blank" rel="noopener">Escribinos por WhatsApp</a>.</p>
      <div class="factions"><button class="btn danger" type="button" data-nube="salir">Salir de la cuenta</button><span></span><span></span><button class="btn" type="submit">Cerrar</button></div>
    </form>`;
    pintarEstadoNube();
    if (!$('#btnCuenta')) {
      const aj = $('#dlgAjustes form') || $('#dlgAjustes');
      if (aj) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn wide-btn'; b.id = 'btnCuenta'; b.dataset.nube = 'cuenta'; b.textContent = '👤 Mi cuenta y abono';
        const ref = aj.querySelector('.note-box'); ref ? ref.before(b) : aj.append(b);
      }
      const foot = $('.side-foot');
      if (foot) { const l = document.createElement('button'); l.type = 'button'; l.className = 'link hide-m'; l.dataset.nube = 'cuenta'; l.textContent = 'Mi cuenta'; foot.prepend(l); }
    }
  }
  async function salir() {
    if (!confirm('¿Salir de la cuenta en este celular? Tus datos quedan guardados en la nube.')) return;
    const local = leerLocal();
    if (local && cuenta(local) && !(local.cfg && local.cfg.demo)) {
      // Antes de borrar el celular, esperar a que termine cualquier subida y confirmar que la nube tiene lo último
      for (let i = 0; i < 20 && subiendo; i++) await new Promise((r) => setTimeout(r, 300));
      const ok = await subir().catch(() => false);
      if (!ok) {
        alert('No pudimos guardar tus últimos datos en la nube (¿hay internet?). Para no perder nada, no cerramos la sesión. Probá de nuevo con internet o bajá una copia desde Ajustes.');
        return;
      }
    }
    await api.salir().catch(() => {});
    try { localStorage.removeItem(KC); localStorage.removeItem(KS); localStorage.removeItem(KEY); } catch {}
    location.reload();
  }
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-nube]'); if (!t) return;
    const a = t.dataset.nube;
    if (a === 'cuenta') { const aj = $('#dlgAjustes'); if (aj && aj.open) aj.close(); pintarCuenta(); dlg.showModal(); }
    if (a === 'pagar') irAPagar(t);
    if (a === 'copiar-alias') { try { await navigator.clipboard.writeText(C.alias); t.textContent = '¡Copiado!'; } catch { prompt('Copiá el alias:', C.alias); } }
    if (a === 'subir') { t.disabled = true; await subir(); t.disabled = false; }
    if (a === 'salir') salir();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  // ---------- Arranque ----------
  async function sincronizarAlEntrar() {
    const remoto = await api.bajar(comercio.id).catch(() => null);
    const local = leerLocal();
    const localVacio = !local || !cuenta(local) || !!(local.cfg && local.cfg.demo);
    const remotoTiene = remoto && remoto.estado && cuenta(remoto.estado);
    if (remotoTiene && localVacio) { reemplazarLocal(remoto.estado); localStorage.setItem(KS, remoto.actualizado); }
    else if (remotoTiene && !localStorage.getItem(KS) && remoto.actualizado) {
      // Primera vez en este celular, y hay datos en los dos lados
      const r = remoto.estado, l = local;
      const n = (x, k) => (Array.isArray(x[k]) ? x[k].length : 0);
      if (confirm(`Hay datos en la nube (${n(r, 'movs')} movimientos, ${n(r, 'productos')} productos, ${n(r, 'clientes')} clientes) y también en este celular (${n(l, 'movs')} movimientos, ${n(l, 'productos')} productos, ${n(l, 'clientes')} clientes).\n\nAceptar: traer los de la nube a este celular (se reemplaza lo de acá).\nCancelar: quedarte con los de este celular (se reemplaza la copia de la nube).`)) {
        reemplazarLocal(remoto.estado); localStorage.setItem(KS, remoto.actualizado);
      } else programarSubida(500);
    } else programarSubida(500);
  }

  async function arrancar() {
    // Mientras no sabemos, usamos lo último guardado (sirve sin internet)
    const c0 = cache.get();
    if (c0) { comercio = c0; aplicarEstado(); }
    let ses;
    try { ses = await api.sesion(); } catch { return c0 ? null : mostrar('<h1>Sin conexión</h1><p class="gate-sub">Para entrar por primera vez necesitás internet. Después la app anda sin señal.</p><button class="btn main big" onclick="location.reload()">Reintentar</button>'); }
    if (!ses) { comercio = null; return pantallaEmail(); }
    email = ses.email;
    try { comercio = await api.miComercio(); } catch { if (c0) return; }
    if (!comercio) return pantallaAlta();
    cache.set(comercio);
    aplicarEstado();
    if (!c0 || c0.id !== comercio.id) await sincronizarAlEntrar(); else programarSubida(1500);
  }

  // Volviendo de Mercado Pago: refrescar el estado un par de veces
  if (/preapproval_id|status=/.test(location.search)) {
    setTimeout(() => arrancar(), 4000); setTimeout(() => arrancar(), 12000);
  }
  window.DDMNube = { kpis, subir, estado: () => comercio && estadoDe(comercio) };
  arrancar();
})();
