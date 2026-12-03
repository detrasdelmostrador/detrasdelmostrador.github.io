/* Configuración del servicio en la nube.
   Mientras supabaseUrl esté vacío, la app funciona como siempre: todo en el celular, sin cuenta.
   Para probar las pantallas de cuenta sin Supabase, abrí la app con ?nube=demo */
window.DDM_NUBE = {
  supabaseUrl: 'https://arslqvqudnpgxqlxiszk.supabase.co',        // ej. https://abcd1234.supabase.co
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFyc2xxdnF1ZG5wZ3hxbHhpc3prIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyOTA5NjIsImV4cCI6MjExMTg2Njk2Mn0.0BEiQsPkcTqB2Ao86NNFPdCYKMJiHq14f69SG6Nrazo',        // la "anon public key" de Supabase (es pública, no es secreta)
  // El precio de cada comercio lo elegís vos en el panel, según el servicio que contrate.
  // Esta lista es solo para elegir rápido; el precio se puede cambiar a mano para cada cliente.
  servicios: [
    { nombre: 'Plan Emprende',          precio: 9900,   detalle: 'Para quien vende por Instagram o WhatsApp sin local: pedidos con seña, caja, clientes y cuánto ganás.' },
    { nombre: 'Plan Barrio',            precio: 15000,  detalle: 'App de gestión: caja, fiado, stock, compras, proveedores y reportes. Anda sin internet. Precio de lanzamiento.' },
    { nombre: 'Módulo Turista',         precio: 5000,   detalle: 'Se suma a cualquier plan: cobro en dólares, reales y euros con el cambio del día, carta en portugués e inglés con QR, y reservas con seña.' },
    { nombre: 'Módulo Peluquería',      precio: 5000,   detalle: 'Se suma a cualquier plan: agenda de turnos, servicios con precio, recordatorio por WhatsApp y clientes frecuentes.' },
    { nombre: 'Precios al Día',         precio: 70000,  detalle: 'Precios y carteles actualizados el día que llega la factura, con el margen que elige el dueño.' },
    { nombre: 'Compras inteligentes',   precio: 60000,  detalle: 'A qué proveedor conviene comprar cada producto y plan de compras semanal.' },
    { nombre: 'Redes Básico',           precio: 150000, detalle: 'Instagram y TikTok del local con posts y promos.' },
    { nombre: 'Redes Completo',         precio: 250000, detalle: 'Redes con videos, promos y seguimiento de resultados.' },
    { nombre: 'Combo Básico + Precios', precio: 190000, detalle: 'Redes Básico + Precios al Día.' },
    { nombre: 'Plan Empresa',           precio: 0,      detalle: 'Sucursales, usuarios, proveedores, recepción e inventario con IA. A medida.' },
  ],
  // Sin abono (para mostrar en la calle)
  sueltos: [
    { nombre: 'Arranque en redes',   precio: 180000, detalle: 'Pago único: armado de perfiles y primeras publicaciones.' },
    { nombre: 'Precios por factura', precio: 15000,  detalle: 'Por factura, sin abono.' },
    { nombre: 'Trabajos sueltos',    precio: 15000,  detalle: 'Desde: carteles, armado de perfil, una promo puntual.' },
  ],
  terminosVersion: '2026-12-03',   // versión vigente del contrato (/legal/). Si cambia, la app pide aceptar de nuevo.
  diasPrueba: 14,
  diasGracia: 3,           // días que sigue andando después de vencer, por si el pago tarda
  whatsapp: '5492616975549',
  // Cobro del abono. Mientras mercadoPago sea false, la app muestra el alias para transferir
  // y el comercio manda el comprobante por WhatsApp; el pago se marca a mano en Mi Panel.
  mercadoPago: false,
  alias: 'MELENA.GEN.DESTILAN',               // alias bancario para transferir, ej. 'detras.mostrador'
  titular: 'Cristian Nuñez',             // a nombre de quién está la cuenta, para que el comercio lo confirme
  banco: 'Banco Supervielle',
  qr: '',                  // imagen del QR de cobro del banco o MODO, ej. 'icons/qr-cobro.png'
};
