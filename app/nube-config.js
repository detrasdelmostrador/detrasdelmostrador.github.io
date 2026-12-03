/* Configuración del servicio en la nube.
   Mientras supabaseUrl esté vacío, la app funciona como siempre: todo en el celular, sin cuenta.
   Para probar las pantallas de cuenta sin Supabase, abrí la app con ?nube=demo */
window.DDM_NUBE = {
  supabaseUrl: '',        // ej. https://abcd1234.supabase.co
  supabaseKey: '',        // la "anon public key" de Supabase (es pública, no es secreta)
  planes: {
    barrio:  { nombre: 'Barrio',  precio: 15000, detalle: 'Caja, fiado, stock y reportes. Copia en la nube y avisos por WhatsApp.' },
    empresa: { nombre: 'Empresa', precio: 0,     detalle: 'Sucursales, usuarios, proveedores e inventario con IA. Precio a convenir.' },
  },
  diasPrueba: 14,
  diasGracia: 3,           // días que sigue andando después de vencer, por si el pago tarda
  whatsapp: '5492616975549',
};
