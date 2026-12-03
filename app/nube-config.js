/* Configuración del servicio en la nube.
   Mientras supabaseUrl esté vacío, la app funciona como siempre: todo en el celular, sin cuenta.
   Para probar las pantallas de cuenta sin Supabase, abrí la app con ?nube=demo */
window.DDM_NUBE = {
  supabaseUrl: '',        // ej. https://abcd1234.supabase.co
  supabaseKey: '',        // la "anon public key" de Supabase (es pública, no es secreta)
  // El precio de cada comercio lo elegís vos en el panel, según el servicio que contrate.
  // Esta lista es solo para elegir rápido; el precio se puede cambiar a mano para cada cliente.
  servicios: [
    { nombre: 'Precios al Día',           precio: 70000 },
    { nombre: 'Redes Básico',             precio: 150000 },
    { nombre: 'Redes Completo',           precio: 250000 },
    { nombre: 'Combo Básico + Precios',   precio: 190000 },
    { nombre: 'Plan Empresa',             precio: 0 },
  ],
  diasPrueba: 14,
  diasGracia: 3,           // días que sigue andando después de vencer, por si el pago tarda
  whatsapp: '5492616975549',
};
