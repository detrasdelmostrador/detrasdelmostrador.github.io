/* Detrás del Mostrador · surtido base por rubro.
   Productos comunes para que un comercio nuevo no arranque de cero. Van SIN precio y SIN código:
   el dueño pone sus precios, saca lo que no vende, y el código de barras se engancha la primera vez
   que lo escanea ("¿Es un producto de tu lista?"). No inventamos códigos ni precios.
   Formato de cada renglón: nombre | categoría | unidad (u, kg, lt, paq) */
(() => {
  'use strict';
  const L = (txt) => txt.trim().split('\n').map((l) => {
    const [nombre, categoria, unidad] = l.split('|').map((x) => x.trim());
    return { nombre, categoria, unidad: unidad || 'u' };
  });

  window.DDM_SURTIDOS = {
    almacen: {
      nombre: 'Almacén / Supermercado',
      items: L(`
Yerba mate 1 kg | Almacén | u
Yerba mate 500 g | Almacén | u
Azúcar 1 kg | Almacén | u
Harina 000 1 kg | Almacén | u
Harina 0000 1 kg | Almacén | u
Arroz largo fino 1 kg | Almacén | u
Fideos secos 500 g | Almacén | u
Fideos guiseros 500 g | Almacén | u
Aceite girasol 1,5 L | Almacén | u
Aceite girasol 900 ml | Almacén | u
Sal fina 500 g | Almacén | u
Puré de tomate 520 g | Almacén | u
Arvejas en lata | Almacén | u
Atún en lata | Almacén | u
Polenta 500 g | Almacén | u
Lentejas 400 g | Almacén | u
Galletitas de agua | Almacén | u
Galletitas dulces | Almacén | u
Café molido 250 g | Almacén | u
Té en saquitos x 25 | Almacén | u
Mate cocido x 25 | Almacén | u
Cacao en polvo 360 g | Almacén | u
Dulce de leche 400 g | Almacén | u
Mermelada 390 g | Almacén | u
Mayonesa 250 g | Almacén | u
Caldo en cubos x 6 | Almacén | u
Pan rallado 500 g | Almacén | u
Leche entera 1 L | Lácteos | u
Leche descremada 1 L | Lácteos | u
Yogur bebible 1 L | Lácteos | u
Manteca 200 g | Lácteos | u
Queso cremoso | Lácteos | kg
Queso rallado 150 g | Lácteos | u
Crema de leche 200 ml | Lácteos | u
Huevos x 12 | Almacén | u
Jamón cocido | Fiambrería | kg
Salame | Fiambrería | kg
Queso de máquina | Fiambrería | kg
Gaseosa cola 2,25 L | Bebidas | u
Gaseosa lima limón 2,25 L | Bebidas | u
Agua mineral 2 L | Bebidas | u
Agua saborizada 1,5 L | Bebidas | u
Jugo en polvo | Bebidas | u
Cerveza lata 473 ml | Bebidas | u
Vino tinto 750 ml | Bebidas | u
Soda sifón 2 L | Bebidas | u
Lavandina 1 L | Limpieza | u
Detergente 500 ml | Limpieza | u
Jabón en polvo 800 g | Limpieza | u
Suavizante 1 L | Limpieza | u
Limpiador de pisos 900 ml | Limpieza | u
Esponja | Limpieza | u
Papel higiénico x 4 | Perfumería | u
Rollo de cocina x 3 | Perfumería | u
Jabón de tocador | Perfumería | u
Shampoo 400 ml | Perfumería | u
Pasta dental 90 g | Perfumería | u
Toallitas femeninas | Perfumería | u
Pañales | Perfumería | paq
Fósforos | Almacén | u
Bolsas de residuo x 10 | Limpieza | u
Pan francés | Panadería | kg
`),
    },
    verduleria: {
      nombre: 'Verdulería y frutería',
      items: L(`
Papa | Verdulería | kg
Batata | Verdulería | kg
Cebolla | Verdulería | kg
Cebolla de verdeo | Verdulería | u
Ajo | Verdulería | u
Tomate redondo | Verdulería | kg
Tomate perita | Verdulería | kg
Zanahoria | Verdulería | kg
Zapallo | Verdulería | kg
Zapallito redondo | Verdulería | kg
Zucchini | Verdulería | kg
Berenjena | Verdulería | kg
Morrón rojo | Verdulería | kg
Morrón verde | Verdulería | kg
Lechuga | Verdulería | kg
Acelga | Verdulería | u
Espinaca | Verdulería | u
Repollo | Verdulería | kg
Choclo | Verdulería | u
Pepino | Verdulería | kg
Remolacha | Verdulería | kg
Perejil | Verdulería | u
Albahaca | Verdulería | u
Limón | Verdulería | kg
Banana | Frutería | kg
Manzana roja | Frutería | kg
Manzana verde | Frutería | kg
Pera | Frutería | kg
Naranja | Frutería | kg
Mandarina | Frutería | kg
Pomelo | Frutería | kg
Durazno | Frutería | kg
Ciruela | Frutería | kg
Uva | Frutería | kg
Frutilla | Frutería | kg
Sandía | Frutería | kg
Melón | Frutería | kg
Kiwi | Frutería | kg
Palta | Frutería | u
Huevos x 12 | Almacén | u
`),
    },
    kiosco: {
      nombre: 'Kiosco',
      items: L(`
Gaseosa cola 500 ml | Bebidas | u
Gaseosa lima limón 500 ml | Bebidas | u
Gaseosa cola 1,5 L | Bebidas | u
Agua mineral 500 ml | Bebidas | u
Agua saborizada 500 ml | Bebidas | u
Bebida energizante lata | Bebidas | u
Cerveza lata 473 ml | Bebidas | u
Jugo en caja 200 ml | Bebidas | u
Alfajor simple | Golosinas | u
Alfajor triple | Golosinas | u
Chocolate 25 g | Golosinas | u
Chocolate 100 g | Golosinas | u
Caramelos sueltos | Golosinas | u
Chicles | Golosinas | u
Chupetín | Golosinas | u
Turrón | Golosinas | u
Barrita de cereal | Golosinas | u
Galletitas paquete chico | Golosinas | u
Papas fritas 80 g | Snacks | u
Palitos salados | Snacks | u
Maní salado | Snacks | u
Helado palito | Helados | u
Cigarrillos x 20 | Cigarrillos | u
Encendedor | Cigarrillos | u
Papel para armar | Cigarrillos | u
Pilas AA x 2 | Varios | u
Preservativos x 3 | Perfumería | u
Pañuelos descartables | Perfumería | u
Analgésico (blíster) | Perfumería | u
Carga virtual de celular | Servicios | u
Recarga de tarjeta de colectivo | Servicios | u
Cuaderno | Librería | u
Birome | Librería | u
Fotocopia | Servicios | u
`),
    },
    carniceria: {
      nombre: 'Carnicería y avícola',
      items: L(`
Asado | Vacuno | kg
Vacío | Vacuno | kg
Matambre | Vacuno | kg
Costilla | Vacuno | kg
Nalga | Vacuno | kg
Cuadrada | Vacuno | kg
Peceto | Vacuno | kg
Bola de lomo | Vacuno | kg
Paleta | Vacuno | kg
Roast beef | Vacuno | kg
Osobuco | Vacuno | kg
Carne picada común | Vacuno | kg
Carne picada especial | Vacuno | kg
Milanesa de nalga | Vacuno | kg
Hígado | Vacuno | kg
Chorizo | Embutidos | kg
Morcilla | Embutidos | kg
Salchicha parrillera | Embutidos | kg
Pollo entero | Avícola | kg
Pechuga | Avícola | kg
Pata y muslo | Avícola | kg
Alitas | Avícola | kg
Suprema | Avícola | kg
Milanesa de pollo | Avícola | kg
Menudos de pollo | Avícola | kg
Bondiola de cerdo | Cerdo | kg
Carré de cerdo | Cerdo | kg
Pechito de cerdo | Cerdo | kg
Huevos x 12 | Avícola | u
Huevos x 30 (maple) | Avícola | u
Carbón 4 kg | Varios | u
Pan rallado 500 g | Almacén | u
`),
    },
    panaderia: {
      nombre: 'Panadería',
      items: L(`
Pan francés | Pan | kg
Pan de molde | Pan | u
Pan casero | Pan | kg
Pan integral | Pan | kg
Pan de hamburguesa x 4 | Pan | u
Pan de pancho x 6 | Pan | u
Medialuna de manteca | Facturas | u
Medialuna de grasa | Facturas | u
Factura surtida | Facturas | u
Docena de facturas | Facturas | u
Bizcochos de grasa | Pan | kg
Criollitos | Pan | kg
Grisines | Pan | kg
Prepizza | Elaborados | u
Tapas de empanada x 12 | Elaborados | u
Tapas de tarta x 2 | Elaborados | u
Budín | Dulces | u
Alfajor de maicena | Dulces | u
Torta (porción) | Dulces | u
Pan dulce | Dulces | u
Leche entera 1 L | Lácteos | u
Gaseosa cola 1,5 L | Bebidas | u
`),
    },
  };
})();
