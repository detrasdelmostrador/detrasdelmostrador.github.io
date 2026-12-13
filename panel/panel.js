/* Detrás del Mostrador · panel del dueño: todos los comercios, sus números y el abono */
(() => {
  'use strict';
  // Montos como se escriben en Argentina: 15.000 o 15.000,50
  const montoAR = (v) => { let t = String(v || '').replace(/[\s$]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if ((t.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, ''); const n = Number(t); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };
  const { modo, api, estadoDe, diasHasta, config: C } = window.DDMApi;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
  const money = (n) => '$ ' + nf.format(Math.round(n || 0));
  const short = (n) => { const a = Math.abs(n || 0); return a >= 1e6 ? '$' + (n / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + 'M' : a >= 1e3 ? '$' + Math.round(n / 1e3) + 'k' : '$' + Math.round(n || 0); };
  const pct = (n) => (n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : '') + Math.round(n * 100) + '%');
  const fecha = (iso) => iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '—';
  const hace = (iso) => { if (!iso) return 'nunca'; const h = (Date.now() - Date.parse(iso)) / 36e5; return h < 1 ? 'recién' : h < 24 ? `hace ${Math.round(h)} h` : `hace ${Math.round(h / 24)} d`; };
  const precio = (c) => Number(c.precio) || 0;
  const SERV = C.servicios || [];
  const ETQ = { prueba: 'Prueba', activo: 'Al día', gracia: 'Gracia', vencido: 'Vencido' };
  const main = $('#pMain');
  let lista = [], filtro = 'todos', solicitudes = [];

  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

  // ---------- Entrar ----------
  let email = '';
  function login(err = '', paso = 'email') {
    main.innerHTML = `<div class="gate-card" style="margin:30px auto">
      <h1>Panel del dueño</h1>
      <p class="gate-sub">${paso === 'email' ? 'Entrá con tu email de administrador.' : `Te mandamos un código a <b>${esc(email)}</b>.`}</p>
      <form class="gate-form" id="fL">
        ${paso === 'email' ? `<label>Email<input type="email" name="v" required value="${esc(email)}"></label>` : '<label>Código<input name="v" required inputmode="numeric" maxlength="10" class="code-in"></label>'}
        <p class="gate-err">${esc(err)}</p>
        <button class="btn main big" type="submit">${paso === 'email' ? 'Mandame el código' : 'Entrar'}</button>
      </form></div>`;
    $('#fL').addEventListener('submit', async (e) => {
      e.preventDefault(); const v = e.target.v.value.trim();
      try {
        if (paso === 'email') { email = v.toLowerCase(); await api.enviarCodigo(email); login('', 'codigo'); }
        else { await api.verificar(email, v); iniciar(); }
      } catch (er) { login(er.message, paso); }
    });
  }

  async function iniciar() {
    if (!api) { main.innerHTML = '<div class="card"><h2 class="ctitle">Falta conectar la nube</h2><p>Completá <code>app/nube-config.js</code> con los datos de Supabase, o mirá el panel de ejemplo en <a href="?demo=1">modo demo</a>.</p></div>'; return; }
    if (modo === 'demo') sembrarDemo();
    const ses = await api.sesion().catch(() => null);
    if (!ses && modo !== 'demo') return login();
    $('#pUser').textContent = ses ? ses.email : 'Modo demo';
    $('#pSalir').hidden = modo === 'demo';
    if (modo !== 'demo' && !(await api.esAdmin())) { main.innerHTML = `<div class="card"><h2 class="ctitle">Este panel es solo para el equipo de Detrás del Mostrador</h2><p>Entraste con <b>${esc(ses.email)}</b>. Si sos cliente, tu lugar es la app: <a class="btn main" href="../app/">Ir a mi app</a></p><p class="opt small">¿Sos del equipo? Salí y entrá con el mail del negocio.</p></div>`; return; }
    await cargar();
  }
  $('#pSalir').onclick = async () => { await api.salir(); location.reload(); };

  async function cargar() {
    try { lista = await api.listar(); } catch (e) { main.innerHTML = `<p class="gate-err">${esc(e.message)}</p>`; return; }
    solicitudes = api.solicitudes ? await api.solicitudes().catch(() => []) : [];
    lista.forEach((c) => { c.est = estadoDe(c); const k = c.kpis || {}; c.var = k.ventasMesAnt ? k.ventasMes / k.ventasMesAnt - 1 : null; });
    pintar();
  }

  // ---------- Vista principal ----------
  function pintar() {
    const n = (e) => lista.filter((c) => c.est === e).length;
    const activos = lista.filter((c) => c.est === 'activo');
    const mrr = activos.reduce((s, c) => s + precio(c), 0);
    const potencial = lista.filter((c) => c.est === 'prueba').reduce((s, c) => s + precio(c), 0);
    const conDatos = lista.filter((c) => c.kpis && c.kpis.ventasMes);
    const ventasRed = conDatos.reduce((s, c) => s + c.kpis.ventasMes, 0);
    const prom = conDatos.length ? ventasRed / conDatos.length : 0;
    const hoyD = new Date();
    const cobradoMes = lista.flatMap((c) => c.pagos || []).filter((p) => { const d = new Date(p.creado); return d.getMonth() === hoyD.getMonth() && d.getFullYear() === hoyD.getFullYear(); }).reduce((s, p) => s + Number(p.monto || 0), 0);

    const alertas = [];
    // Botón de baja / arrepentimiento: hay que confirmar con el código dentro de las 24 h (Disp. 954/2025)
    for (const x of solicitudes) {
      const hs = Math.round((Date.now() - Date.parse(x.creado)) / 36e5);
      const txt = `Hola! Soy Cristian de Detrás del Mostrador. Recibimos tu pedido de ${x.tipo === 'baja' ? 'baja del abono' : 'arrepentimiento'}. Tu código es ${x.codigo}. ${x.tipo === 'baja' ? 'Queda hecha la baja: el mes pagado sigue andando hasta que termina.' : 'Te devolvemos lo pagado por el mismo medio en estos días.'} ¡Gracias por haber probado!`;
      alertas.unshift({ i: x.tipo === 'baja' ? '🚪' : '↩️', c: { nombre: `${x.nombre || x.email} · ${x.codigo}` }, t: `Pidió ${x.tipo === 'baja' ? 'la baja' : 'arrepentirse'} hace ${hs} h${hs >= 20 ? ' · ¡confirmá ya!' : ''}`, sol: x, wa: txt, link: x.telefono ? wa(x.telefono, txt) : `mailto:${x.email}?subject=${encodeURIComponent('Tu pedido ' + x.codigo)}&body=${encodeURIComponent(txt)}` });
    }
    for (const c of lista) {
      if (c.est !== 'vencido' && Object.prototype.hasOwnProperty.call(c, 'terminos_version') && !c.terminos_version) alertas.push({ i: '✍️', c, t: 'Todavía no aceptó el contrato (se le pide al entrar)' });
      const k = c.kpis || {};
      if (c.est === 'prueba' && diasHasta(c.prueba_hasta) <= 3) alertas.push({ i: '⏳', c, t: `La prueba termina en ${diasHasta(c.prueba_hasta)} días`, wa: `Hola! Soy Cristian de Detrás del Mostrador. Te escribo porque en ${diasHasta(c.prueba_hasta)} días termina la prueba gratis de la app en ${c.nombre}. ¿Cómo te fue? ${precio(c) ? `Si querés seguir, tu abono es de ${money(precio(c))} por mes.` : '¿Te parece si vemos qué servicio te conviene?'}` });
      if (c.est === 'vencido' || c.est === 'gracia') alertas.push({ i: '⚠️', c, t: 'Abono vencido', wa: `Hola! Soy Cristian de Detrás del Mostrador. El abono de la app de ${c.nombre} está vencido. ¿Te ayudo a renovarlo? Podés pagar por Mercado Pago, transferencia o en efectivo.` });
      if (c.est !== 'vencido' && (!k.ultimoMov || Date.now() - Date.parse(k.ultimoMov) > 3 * 864e5)) alertas.push({ i: '💤', c, t: `No carga movimientos (${hace(k.ultimoMov)})`, wa: `Hola! Soy Cristian de Detrás del Mostrador. Vi que hace unos días no cargás ventas en la app. ¿Te puedo ayudar con algo?` });
      if (!precio(c) && c.est !== 'vencido') alertas.push({ i: '🏷️', c, t: 'Falta elegir su servicio y precio', abono: true });
      if (k.bajoMinimo > 0) alertas.push({ i: '📦', c, t: `${k.bajoMinimo} productos bajo el mínimo` });
      if (c.var != null && c.var < -0.15) alertas.push({ i: '📉', c, t: `Vende ${pct(c.var)} que el mes pasado` });
    }

    const max = Math.max(1, ...conDatos.map((c) => c.kpis.ventasMes));
    const rank = conDatos.slice().sort((a, b) => b.kpis.ventasMes - a.kpis.ventasMes);
    const vis = lista.filter((c) => filtro === 'todos' || c.est === filtro || (filtro === 'vencido' && c.est === 'gracia'));

    main.innerHTML = `
      <div class="pm-head">
        <div><p class="kicker">${new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Tus comercios</h1></div>
        <div class="quick"><a class="btn" href="../app/${modo === 'demo' ? '?nube=demo' : ''}" target="_blank">Abrir la app</a><button class="btn" type="button" id="bCsv">Bajar planilla</button></div>
      </div>
      <div class="pk">
        <div class="hl"><span>Ingreso por abonos</span><b>${money(mrr)}</b><small>por mes · ${activos.length} al día</small></div>
        <div><span>Comercios</span><b>${lista.length}</b><small>${n('prueba')} en prueba · ${n('vencido') + n('gracia')} vencidos</small></div>
        <div><span>Si siguen los de prueba</span><b>+${money(potencial)}</b><small>por mes</small></div>
        <div><span>Cobrado este mes</span><b>${money(cobradoMes)}</b><small>pagos registrados</small></div>
        <div><span>Ventas de la red</span><b>${short(ventasRed)}</b><small>este mes · promedio ${short(prom)} por comercio</small></div>
      </div>
      <div class="p2">
        <div class="card"><h2 class="ctitle">Ventas del mes, comparadas</h2>
          <div class="rank">${rank.map((c) => `<button class="r" type="button" data-ver="${c.id}"><span class="nm">${esc(c.nombre)}</span><span class="bar" style="--w:${(c.kpis.ventasMes / max) * 100}%"><u style="left:${(prom / max) * 100}%"></u></span><span class="v">${short(c.kpis.ventasMes)} <small class="${c.var >= 0 ? 'up' : 'down'}">${pct(c.var)}</small></span></button>`).join('') || '<p class="opt">Todavía ningún comercio cargó ventas.</p>'}</div>
          <p class="leyenda"><u></u> promedio de la red · el % compara con los mismos días del mes pasado</p>
        </div>
        <div class="card"><h2 class="ctitle">Para hacer hoy</h2>
          <ul class="alertas">${alertas.slice(0, 8).map((a) => `<li><i>${a.i}</i><div><b>${esc(a.c.nombre)}</b>${esc(a.t)}</div>${a.sol ? `<a href="${esc(a.link)}" target="_blank" rel="noopener">Confirmar</a><a href="#" data-sol="${a.sol.id}">Hecho</a>` : a.abono ? `<a href="#" data-abono="${a.c.id}">Elegir</a>` : a.wa && a.c.telefono ? `<a href="${wa(a.c.telefono, a.wa)}" target="_blank" rel="noopener">Avisar</a>` : `<a href="#" data-ver="${a.c.id}">Ver</a>`}</li>`).join('') || '<li><i>✅</i><div>Todo en orden.</div></li>'}</ul>
        </div>
      </div>
      <div class="card">
        <div class="crow"><h2 class="ctitle">Todos los comercios</h2>
          <div class="filtros"><div class="seg" role="radiogroup">${['todos', 'prueba', 'activo', 'vencido'].map((f) => `<button type="button" role="radio" aria-checked="${filtro === f}" data-f="${f}">${f === 'todos' ? 'Todos' : ETQ[f]}</button>`).join('')}</div></div>
        </div>
        <div class="tbl-wrap"><table class="tc">
          <thead><tr><th>Comercio</th><th>Estado</th><th class="hide-m">Servicio</th><th class="n">Ventas mes</th><th class="n hide-m">vs mes ant.</th><th class="n hide-m">Ticket prom.</th><th class="n hide-m">Margen</th><th class="n hide-m">Fiado</th><th class="hide-m">Último uso</th><th></th></tr></thead>
          <tbody>${vis.map(fila).join('') || '<tr><td colspan="10" class="opt">No hay comercios en este grupo.</td></tr>'}</tbody>
        </table></div>
      </div>`;
  }
  const wa = (tel, txt) => { let t = String(tel).replace(/\D/g, ''); if (!t.startsWith('54')) t = '549' + t.replace(/^0/, '').replace(/^(\d{3})15/, '$1'); return `https://wa.me/${t}?text=${encodeURIComponent(txt)}`; };
  function fila(c) {
    const k = c.kpis || {};
    const vence = c.est === 'prueba' ? c.prueba_hasta : c.pago_hasta;
    return `<tr>
      <td class="nom"><b>${esc(c.nombre)}</b><span>${esc([c.rubro, c.barrio].filter(Boolean).join(' · '))}</span></td>
      <td><span class="pill ${c.est}">${ETQ[c.est]}</span><br><small class="opt">${vence ? 'hasta ' + fecha(vence) : ''}</small></td>
      <td class="hide-m"><button class="link" type="button" data-abono="${c.id}">${precio(c) ? `${esc(c.servicio || 'Abono')}<br><b class="mono">${money(precio(c))}</b>` : 'Elegir servicio'}</button></td>
      <td class="n">${k.ventasMes != null ? money(k.ventasMes) : '—'}</td>
      <td class="n hide-m ${c.var >= 0 ? 'up' : 'down'}">${pct(c.var)}</td>
      <td class="n hide-m">${k.ticket ? money(k.ticket) : '—'}</td>
      <td class="n hide-m">${k.margen != null ? Math.round(k.margen * 100) + '%' : '—'}</td>
      <td class="n hide-m">${k.fiado ? money(k.fiado) : '—'}</td>
      <td class="hide-m">${hace(k.ultimoMov)}</td>
      <td><div class="acc"><button class="btn sm" type="button" data-ver="${c.id}">Ver</button><button class="btn sm" type="button" data-pago="${c.id}">Cobrar</button></div></td>
    </tr>`;
  }

  // ---------- Detalle de un comercio ----------
  function ver(id) {
    const c = lista.find((x) => x.id === id); if (!c) return;
    const k = c.kpis || {};
    const mismos = lista.filter((x) => x.rubro === c.rubro && x.kpis?.ventasMes);
    const hayRubro = mismos.length > 1;
    const promR = mismos.length ? mismos.reduce((s, x) => s + x.kpis.ventasMes, 0) / mismos.length : 0;
    const tickR = mismos.length ? mismos.reduce((s, x) => s + (x.kpis.ticket || 0), 0) / mismos.length : 0;
    const dias = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    const pd = k.porDia || {}; const mx = Math.max(1, ...Object.values(pd));
    const lst = (o, tot) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<div><span>${esc({ efectivo: 'Efectivo', transferencia: 'Transferencia', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado' }[n] || n)}</span><s style="width:${(v / (tot || 1)) * 100}%"></s><em>${short(v)}</em></div>`).join('');
    $('#comBody').innerHTML = `
      <div class="fhead"><div><h2>${esc(c.nombre)}</h2><p class="opt" style="margin:4px 0 0">${esc([c.rubro, c.barrio, c.telefono, c.email].filter(Boolean).join(' · '))}</p></div><button class="x" type="button" data-close aria-label="Cerrar">×</button></div>
      <p style="margin:0"><b>${precio(c) ? `${esc(c.servicio || 'Abono')} · ${money(precio(c))}/mes` : 'Servicio sin elegir'}</b> <button class="link" type="button" data-abono="${c.id}">Cambiar</button></p>
      <p style="margin:0"><span class="pill ${c.est}">${ETQ[c.est]}</span> ${c.est === 'prueba' ? `termina el ${fecha(c.prueba_hasta)}` : c.pago_hasta ? `pagado hasta el ${fecha(c.pago_hasta)}` : ''} · ${c.mp_preapproval ? 'débito automático en Mercado Pago' : 'sin débito automático'}</p>
      ${c.acepta_ver === false ? '<p class="note-box">Este comercio no autorizó que veas sus números.</p>' : `
      <div class="det-k">
        <div><span>Ventas del mes</span><b>${money(k.ventasMes)}</b><small class="${c.var >= 0 ? 'up' : 'down'}">${pct(c.var)} vs mes pasado</small></div>
        <div><span>Ventas hoy</span><b>${money(k.ventasHoy)}</b><small>${hace(k.ultimoMov)}</small></div>
        <div><span>Resultado del mes</span><b>${money(k.resultadoMes)}</b><small>ventas − gastos</small></div>
        <div><span>Ticket promedio</span><b>${money(k.ticket)}</b><small>${hayRubro ? `rubro: ${money(tickR)}` : `${k.cantVentasMes || 0} ventas`}</small></div>
        <div><span>Margen</span><b>${k.margen != null ? Math.round(k.margen * 100) + '%' : '—'}</b><small>${k.productos ? k.productos + ' productos' : 'sin productos cargados'}</small></div>
        <div><span>Fiado en la calle</span><b>${money(k.fiado)}</b><small>${k.deudores || 0} clientes deben</small></div>
        ${k.productos ? `<div><span>Stock valorizado</span><b>${short(k.stockValor)}</b><small>${k.bajoMinimo || 0} bajo mínimo</small></div>` : ''}
        ${hayRubro ? `<div><span>vs. su rubro</span><b>${pct(k.ventasMes / promR - 1)}</b><small>${mismos.length} ${esc(c.rubro || '')}s en la red</small></div>` : ''}
      </div>
      <p class="det-h3">Ventas por día, este mes</p>
      <div class="mini">${Array.from({ length: dias }, (_, i) => `<i style="height:${((pd[i + 1] || 0) / mx) * 100}%" title="${i + 1}: ${money(pd[i + 1] || 0)}"></i>`).join('')}</div>
      <p class="det-h3">Cómo le pagan</p><div class="barlist">${lst(k.porMedio, k.ventasMes) || '<span class="opt">Sin datos</span>'}</div>
      <p class="det-h3">En qué gasta</p><div class="barlist">${lst(k.porCat, k.gastosMes) || '<span class="opt">Sin gastos cargados</span>'}</div>`}
      <div class="fbtns">
        ${c.telefono ? `<a class="btn" href="${wa(c.telefono, `Hola! Soy Cristian de Detrás del Mostrador. `)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <button class="btn main" type="button" data-pago="${c.id}">Registrar pago</button>
        <button class="btn" type="button" data-prueba="${c.id}">+7 días de prueba</button>
      </div>
      <p class="opt" style="margin:0;font-size:13px">Últimos pagos: ${(c.pagos || []).slice(0, 4).map((p) => `${fecha(p.creado)} ${money(p.monto)} (${esc(p.medio)})`).join(' · ') || 'ninguno'}</p>`;
    $('#dlgCom').showModal();
  }

  // ---------- Acciones ----------
  let pagoId = null;
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const v = t.closest('[data-ver]'); if (v) { e.preventDefault(); ver(v.dataset.ver); return; }
    const p = t.closest('[data-pago]');
    if (p) { pagoId = p.dataset.pago; const c = lista.find((x) => x.id === pagoId); $('#pagoDe').textContent = c.nombre; $('#formPago').monto.value = precio(c); if ($('#dlgCom').open) $('#dlgCom').close(); $('#dlgPago').showModal(); return; }
    const ab = t.closest('[data-abono]'); if (ab) { e.preventDefault(); abrirAbono(ab.dataset.abono); return; }
    const so = t.closest('[data-sol]'); if (so) { e.preventDefault(); so.textContent = '…'; await api.marcarSolicitud(Number(so.dataset.sol) || so.dataset.sol, 'resuelta').catch(() => {}); cargar(); return; }
    const pr = t.closest('[data-prueba]'); if (pr) { await api.extenderPrueba(pr.dataset.prueba, 7); $('#dlgCom').close(); toast('Le diste 7 días más de prueba.'); cargar(); return; }
    const f = t.closest('[data-f]'); if (f) { filtro = f.dataset.f; pintar(); return; }
    if (t.closest('[data-close]')) t.closest('dialog').close();
    if (t.id === 'bCsv') csv();
    if (t.tagName === 'DIALOG') t.close();
  });
  $('#formPago').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    try { await api.registrarPago(pagoId, Number(f.meses.value), montoAR(f.monto.value), f.medio.value); $('#dlgPago').close(); toast('Pago registrado. El comercio ya puede usar la app.'); cargar(); }
    catch (er) { toast(er.message); }
  });
  // ---------- Servicio y precio de cada comercio ----------
  let abonoId = null;
  function abrirAbono(id) {
    const c = lista.find((x) => x.id === id); if (!c) return;
    abonoId = id;
    const f = $('#formAbono');
    $('#abonoDe').textContent = c.nombre;
    $('#selServ').innerHTML = '<option value="">A medida</option>' + SERV.map((s, i) => `<option value="${i}">${esc(s.nombre)}${s.precio ? ' · ' + money(s.precio) : ''}</option>`).join('');
    const i = SERV.findIndex((s) => s.nombre === c.servicio);
    f.serv.value = i >= 0 ? String(i) : '';
    f.servicio.value = c.servicio || '';
    f.precio.value = precio(c) ? nf.format(precio(c)) : '';
    f.plan.value = c.plan || 'barrio';
    if ($('#dlgCom').open) $('#dlgCom').close();
    $('#dlgAbono').showModal();
  }
  $('#selServ').addEventListener('change', (e) => {
    const s = SERV[e.target.value]; if (!s) return;
    const f = $('#formAbono'); f.servicio.value = s.nombre; if (s.precio) f.precio.value = nf.format(s.precio);
    if (/empresa/i.test(s.nombre)) f.plan.value = 'empresa';
  });
  $('#formAbono').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    try {
      await api.setAbono(abonoId, f.servicio.value.trim(), montoAR(f.precio.value), f.plan.value);
      $('#dlgAbono').close(); toast('Servicio guardado. El cliente ya ve su precio.'); cargar();
    } catch (er) { toast(er.message); }
  });

  function csv() {
    const filas = [['Comercio', 'Rubro', 'Barrio', 'WhatsApp', 'Email', 'Servicio', 'Precio', 'Estado', 'Vence', 'Ventas mes', 'Var %', 'Ticket', 'Margen %', 'Fiado', 'Último uso']]
      .concat(lista.map((c) => { const k = c.kpis || {}; return [c.nombre, c.rubro, c.barrio, c.telefono, c.email, c.servicio || '', precio(c), ETQ[c.est], (c.est === 'prueba' ? c.prueba_hasta : c.pago_hasta || '').slice(0, 10), Math.round(k.ventasMes || 0), c.var != null ? Math.round(c.var * 100) : '', Math.round(k.ticket || 0), k.margen != null ? Math.round(k.margen * 100) : '', Math.round(k.fiado || 0), (k.ultimoMov || '').slice(0, 10)]; }));
    const txt = '﻿' + filas.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv' })); a.download = 'comercios.csv'; a.click();
  }

  // ---------- Datos de ejemplo para el modo demo ----------
  function sembrarDemo() {
    const db = api._db.leer();
    if (db.comercios.some((c) => c.id.startsWith('demo2-'))) return;
    db.comercios = db.comercios.filter((c) => !c.id.startsWith('demo-'));
    let seed = 11; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const D = 864e5, now = Date.now();
    const base = [
      ['Almacén La Esquina', 'Almacén', 'Bombal, Godoy Cruz', 'activo', 2400000],
      ['Kiosco El Turco', 'Kiosco', 'Centro, Ciudad', 'activo', 1350000],
      ['Verdulería Doña Rosa', 'Verdulería', 'Dorrego, Guaymallén', 'prueba', 1900000],
      ['Despensa Los Andes', 'Almacén', 'San José, Guaymallén', 'activo', 3100000],
      ['Carnicería Don Pepe', 'Carnicería', 'Villa Nueva, Guaymallén', 'prueba', 4200000],
      ['Maxikiosco 24', 'Kiosco', 'Las Heras', 'vencido', 900000],
      ['Panadería La Espiga', 'Panadería', 'Chacras de Coria, Luján', 'activo', 2150000],
      ['Almacén Mi Barrio', 'Almacén', 'Maipú', 'prueba', 1600000],
    ];
    base.forEach(([nombre, rubro, barrio, est, v], i) => {
      const id = 'demo2-' + i;
      const sv = [SERV[0], SERV[3], null, SERV[1], null, SERV[0], SERV[2], null][i];
      const c = { id, servicio: sv ? sv.nombre : '', precio: sv ? sv.precio : 0, owner: 'o' + i, email: nombre.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12) + '@gmail.com', nombre, rubro, barrio, telefono: '261 15' + (5000000 + Math.floor(r() * 999999)), plan: 'barrio', acepta_ver: true,
        prueba_hasta: new Date(est === 'prueba' ? now + (1 + Math.floor(r() * 12)) * D : now - 40 * D).toISOString(),
        pago_hasta: est === 'activo' ? new Date(now + (3 + Math.floor(r() * 25)) * D).toISOString() : est === 'vencido' ? new Date(now - 6 * D).toISOString() : null,
        mp_preapproval: est === 'activo' && r() > 0.3 ? 'pre-' + i : null, creado: new Date(now - (20 + i * 9) * D).toISOString() };
      const dia = new Date().getDate();
      const porDia = {}; let tot = 0;
      for (let d = 1; d <= dia; d++) { const x = Math.round((v / 30) * (0.6 + r() * 0.8)); porDia[d] = x; tot += x; }
      const ventasMesAnt = tot / (0.75 + r() * 0.5);
      const n = Math.round(tot / (2500 + r() * 4000));
      const gastos = tot * (0.55 + r() * 0.25);
      const conProd = r() > 0.4;
      c.kpis = { ventasMes: tot, ventasMesAnt, ventasHoy: porDia[dia], cantVentasMes: n, ticket: tot / n, gastosMes: gastos, resultadoMes: tot - gastos,
        margen: conProd ? 0.22 + r() * 0.15 : null, fiado: Math.round(r() * 180000), deudores: Math.floor(r() * 9), clientes: 5 + Math.floor(r() * 30),
        productos: conProd ? 80 + Math.floor(r() * 300) : 0, stockValor: conProd ? 800000 + r() * 3e6 : 0, bajoMinimo: conProd ? Math.floor(r() * 7) : 0,
        porMedio: { efectivo: tot * 0.45, transferencia: tot * 0.3, debito: tot * 0.12, credito: tot * 0.05, fiado: tot * 0.08 },
        porCat: { 'Mercadería': gastos * 0.62, Alquiler: gastos * 0.18, 'Luz y gas': gastos * 0.08, Sueldos: gastos * 0.07, Impuestos: gastos * 0.05 },
        porDia, ultimoMov: new Date(now - (i === 5 ? 9 : i === 7 ? 4.2 : r() * 0.5) * D).toISOString() };
      db.comercios.push(c); db.datos[id] = { estado: {}, kpis: c.kpis, actualizado: c.kpis.ultimoMov }; delete c.kpis;
      if (est === 'activo') db.pagos.push({ comercio_id: id, monto: precio(c), meses: 1, medio: c.mp_preapproval ? 'mercadopago' : 'efectivo', creado: new Date(now - Math.floor(r() * 20) * D).toISOString() });
    });
    api._db.guardar(db);
  }

  let arrancado = false;
  window.DDMPanel = { mostrar() { if (!arrancado) { arrancado = true; iniciar(); } else if (lista.length) pintar(); } };
})();
