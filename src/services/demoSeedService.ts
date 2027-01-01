import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { BusinessVertical } from '../types';

interface DemoProductSeed {
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  tamano: string;
  precioVenta: number;
  precioCosto: number;
  stock: number;
  stockMinimo: number;
}

const VERTICAL_DEMO_CONFIG: Record<
  Exclude<BusinessVertical, 'tienda'>,
  {
    nombreNegocio: string;
    metaDiaria: number;
    mensajePieRecibo: string;
    products: DemoProductSeed[];
  }
> = {
  moda: {
    nombreNegocio: 'Boutique Dulce Sueño · Ropa y Pijamas',
    metaDiaria: 850000,
    mensajePieRecibo: '¡Gracias por tu compra! Cambios con etiqueta en los próximos 8 días.',
    products: [
      { codigo: 'M-PIJ01', nombre: 'Pijama Satín 2 Piezas Corta', marca: 'Dulce Sueño', categoria: 'PIJAMAS', tamano: 'Talla M · Rosado', precioVenta: 58000, precioCosto: 34000, stock: 9, stockMinimo: 3 },
      { codigo: 'M-PIJ02', nombre: 'Pijama Satín 2 Piezas Larga', marca: 'Dulce Sueño', categoria: 'PIJAMAS', tamano: 'Talla L · Vino Tinto', precioVenta: 68000, precioCosto: 40000, stock: 6, stockMinimo: 3 },
      { codigo: 'M-PIJ03', nombre: 'Pijama Algodón Estampada Ositos', marca: 'Nube Soft', categoria: 'PIJAMAS', tamano: 'Talla S · Lila', precioVenta: 48000, precioCosto: 28000, stock: 2, stockMinimo: 4 },
      { codigo: 'M-PIJ04', nombre: 'Pijama Pantalón y Camiseta Hombre', marca: 'Comfort Wear', categoria: 'PIJAMAS', tamano: 'Talla L · Azul Oscuro', precioVenta: 62000, precioCosto: 36000, stock: 7, stockMinimo: 3 },
      { codigo: 'M-PIJ05', nombre: 'Bata Levantadora en Peluche', marca: 'Dulce Sueño', categoria: 'PIJAMAS', tamano: 'Talla Única · Beige', precioVenta: 79000, precioCosto: 46000, stock: 4, stockMinimo: 2 },
      { codigo: 'M-BLU01', nombre: 'Blusa Crop Top Rib Acanalada', marca: 'Urban Chic', categoria: 'BLUSAS Y CAMISETAS', tamano: 'Talla M · Negro', precioVenta: 32000, precioCosto: 18000, stock: 12, stockMinimo: 4 },
      { codigo: 'M-BLU02', nombre: 'Camiseta Oversize Algodón Peinado', marca: 'Basic Co.', categoria: 'BLUSAS Y CAMISETAS', tamano: 'Talla L · Blanco', precioVenta: 38000, precioCosto: 21000, stock: 10, stockMinimo: 4 },
      { codigo: 'M-CON01', nombre: 'Conjunto Deportivo Licra + Top', marca: 'Fit Colombia', categoria: 'CONJUNTOS', tamano: 'Talla M · Verde Esmeralda', precioVenta: 85000, precioCosto: 51000, stock: 2, stockMinimo: 4 },
      { codigo: 'M-CON02', nombre: 'Conjunto Sudadera Jogger Unisex', marca: 'Urban Chic', categoria: 'CONJUNTOS', tamano: 'Talla M · Gris Jaspe', precioVenta: 95000, precioCosto: 58000, stock: 5, stockMinimo: 2 },
      { codigo: 'M-JEA01', nombre: 'Jean Levanta Cola Tiro Alto', marca: 'Denim Medellín', categoria: 'PANTALONES Y JEANS', tamano: 'Talla 10 · Azul Medio', precioVenta: 89000, precioCosto: 54000, stock: 8, stockMinimo: 3 },
      { codigo: 'M-JEA02', nombre: 'Jean Mom Fit Clásico', marca: 'Denim Medellín', categoria: 'PANTALONES Y JEANS', tamano: 'Talla 8 · Azul Claro', precioVenta: 92000, precioCosto: 55000, stock: 2, stockMinimo: 3 },
      { codigo: 'M-VES01', nombre: 'Vestido Casual Largo Floral', marca: 'Brisa Latina', categoria: 'VESTIDOS', tamano: 'Talla S · Flores Rosa', precioVenta: 78000, precioCosto: 45000, stock: 6, stockMinimo: 2 },
      { codigo: 'M-INT01', nombre: 'Set Brasier + Panty Encaje', marca: 'Lencería Bella', categoria: 'ROPA INTERIOR', tamano: 'Talla 34B · Negro', precioVenta: 42000, precioCosto: 24000, stock: 11, stockMinimo: 4 },
      { codigo: 'M-CAL01', nombre: 'Tenis Urbanos Plataforma Blancos', marca: 'Paso Firme', categoria: 'CALZADO', tamano: 'Talla 37 · Blanco', precioVenta: 115000, precioCosto: 72000, stock: 5, stockMinimo: 2 },
      { codigo: 'M-CAL02', nombre: 'Pantuflas Peluche Suaves', marca: 'Dulce Sueño', categoria: 'CALZADO', tamano: 'Talla 38 · Rosado', precioVenta: 28000, precioCosto: 15000, stock: 14, stockMinimo: 4 },
      { codigo: 'M-ACC01', nombre: 'Bolso Manos Libres Cuero Sintético', marca: 'Moda Studio', categoria: 'ACCESORIOS', tamano: 'Única · Camel', precioVenta: 65000, precioCosto: 38000, stock: 7, stockMinimo: 2 },
    ],
  },
  comidas_rapidas: {
    nombreNegocio: 'El Punto Burger & Perros',
    metaDiaria: 920000,
    mensajePieRecibo: '¡Gracias por tu pedido! Recién salido de la plancha.',
    products: [
      { codigo: 'F-HAM01', nombre: 'Hamburguesa Artesanal Clásica', marca: 'Cocina', categoria: 'HAMBURGUESAS', tamano: 'Con papas', precioVenta: 18500, precioCosto: 9200, stock: 45, stockMinimo: 10 },
      { codigo: 'F-HAM02', nombre: 'Hamburguesa Doble Carne Tocineta', marca: 'Cocina', categoria: 'HAMBURGUESAS', tamano: 'Con papas', precioVenta: 24500, precioCosto: 12500, stock: 30, stockMinimo: 8 },
      { codigo: 'F-HAM03', nombre: 'Hamburguesa Crispy Pollo BBQ', marca: 'Cocina', categoria: 'HAMBURGUESAS', tamano: 'Personal', precioVenta: 17000, precioCosto: 8400, stock: 25, stockMinimo: 8 },
      { codigo: 'F-PER01', nombre: 'Perro Caliente Especial Gratinado', marca: 'Cocina', categoria: 'PERROS CALIENTES', tamano: 'Salchicha americana', precioVenta: 13500, precioCosto: 6400, stock: 40, stockMinimo: 10 },
      { codigo: 'F-PER02', nombre: 'Perro Suizo con Tocineta', marca: 'Cocina', categoria: 'PERROS CALIENTES', tamano: 'Personal', precioVenta: 16500, precioCosto: 7900, stock: 24, stockMinimo: 8 },
      { codigo: 'F-SAL01', nombre: 'Salchipapa Clásica Personal', marca: 'Cocina', categoria: 'SALCHIPAPAS', tamano: 'Personal', precioVenta: 14000, precioCosto: 6500, stock: 35, stockMinimo: 10 },
      { codigo: 'F-SAL02', nombre: 'Salchipapa Especial para 2', marca: 'Cocina', categoria: 'SALCHIPAPAS', tamano: 'Para 2 personas', precioVenta: 28000, precioCosto: 13800, stock: 22, stockMinimo: 6 },
      { codigo: 'F-ARE01', nombre: 'Arepa Rellena Carne Desmechada', marca: 'Cocina', categoria: 'PIZZAS Y AREPAS', tamano: 'Con queso', precioVenta: 12000, precioCosto: 5500, stock: 28, stockMinimo: 8 },
      { codigo: 'F-PIZ01', nombre: 'Porción Pizza Hawaiana / Pollo', marca: 'Cocina', categoria: 'PIZZAS Y AREPAS', tamano: 'Porción grande', precioVenta: 9500, precioCosto: 4300, stock: 18, stockMinimo: 6 },
      { codigo: 'F-COM01', nombre: 'Combo Pareja (2 Burgers + Papas + 2 Gaseosas)', marca: 'Cocina', categoria: 'COMBOS', tamano: 'Para 2', precioVenta: 42000, precioCosto: 21500, stock: 20, stockMinimo: 5 },
      { codigo: 'F-ADI01', nombre: 'Adición Queso Cheddar / Tocineta', marca: 'Cocina', categoria: 'ADICIONES', tamano: 'Porción', precioVenta: 4500, precioCosto: 1900, stock: 50, stockMinimo: 10 },
      { codigo: 'F-ADI02', nombre: 'Porción Papas a la Francesa', marca: 'Cocina', categoria: 'ADICIONES', tamano: 'Mediana', precioVenta: 6500, precioCosto: 2600, stock: 38, stockMinimo: 10 },
      { codigo: 'F-BEB01', nombre: 'Gaseosa Coca-Cola 400ml', marca: 'Coca-Cola', categoria: 'BEBIDAS', tamano: '400ml', precioVenta: 4500, precioCosto: 2600, stock: 4, stockMinimo: 12 },
      { codigo: 'F-BEB02', nombre: 'Limonada Natural / Cerezada', marca: 'Barra', categoria: 'BEBIDAS', tamano: 'Vaso 16oz', precioVenta: 6500, precioCosto: 2100, stock: 42, stockMinimo: 10 },
      { codigo: 'F-BEB03', nombre: 'Jugo Hit Botella 500ml', marca: 'Hit', categoria: 'BEBIDAS', tamano: '500ml', precioVenta: 4000, precioCosto: 2400, stock: 26, stockMinimo: 8 },
      { codigo: 'F-POS01', nombre: 'Malteada Oreo / Brownie', marca: 'Barra', categoria: 'POSTRES Y CAFÉ', tamano: 'Vaso 14oz', precioVenta: 11500, precioCosto: 4800, stock: 16, stockMinimo: 5 },
    ],
  },
  restaurante: {
    nombreNegocio: 'Restaurante & Parrilla La Fogata',
    metaDiaria: 1250000,
    mensajePieRecibo: '¡Gracias por visitarnos! Te esperamos pronto de vuelta.',
    products: [
      { codigo: 'R-DIA01', nombre: 'Almuerzo Ejecutivo / Corrientazo', marca: 'Cocina', categoria: 'MENÚ DEL DÍA', tamano: 'Sopa + Seco + Jugo', precioVenta: 16000, precioCosto: 8200, stock: 60, stockMinimo: 12 },
      { codigo: 'R-FUE01', nombre: 'Bandeja Paisa Tradicional', marca: 'Cocina', categoria: 'PLATOS FUERTES', tamano: 'Plato completo', precioVenta: 34000, precioCosto: 17500, stock: 25, stockMinimo: 6 },
      { codigo: 'R-FUE02', nombre: 'Pechuga a la Plancha Gratinada', marca: 'Cocina', categoria: 'PLATOS FUERTES', tamano: '250g + Ensalada', precioVenta: 26000, precioCosto: 12800, stock: 28, stockMinimo: 6 },
      { codigo: 'R-FUE03', nombre: 'Mojarra Frita con Patacón y Arroz de Coco', marca: 'Cocina', categoria: 'PLATOS FUERTES', tamano: '450g', precioVenta: 36000, precioCosto: 18500, stock: 14, stockMinimo: 4 },
      { codigo: 'R-PAR01', nombre: 'Churrasco a la Parrilla 300g', marca: 'Parrilla', categoria: 'PARRILLA Y ASADOS', tamano: '300g + Papa salada', precioVenta: 39000, precioCosto: 20500, stock: 18, stockMinimo: 5 },
      { codigo: 'R-PAR02', nombre: 'Costillas BBQ a la Brasa', marca: 'Parrilla', categoria: 'PARRILLA Y ASADOS', tamano: '350g', precioVenta: 37000, precioCosto: 19000, stock: 16, stockMinimo: 5 },
      { codigo: 'R-PAR03', nombre: 'Picada Familiar La Fogata', marca: 'Parrilla', categoria: 'PARRILLA Y ASADOS', tamano: 'Para 4 personas', precioVenta: 68000, precioCosto: 36000, stock: 12, stockMinimo: 3 },
      { codigo: 'R-ENT01', nombre: 'Patacones con Hogao y Guacamole', marca: 'Cocina', categoria: 'ENTRADAS', tamano: 'x4 unidades', precioVenta: 13000, precioCosto: 5200, stock: 30, stockMinimo: 8 },
      { codigo: 'R-ENT02', nombre: 'Empanadas Criollas con Ají', marca: 'Cocina', categoria: 'ENTRADAS', tamano: 'Porción x5', precioVenta: 12500, precioCosto: 4900, stock: 32, stockMinimo: 8 },
      { codigo: 'R-BEB01', nombre: 'Jugo Natural en Agua / Leche', marca: 'Barra', categoria: 'BEBIDAS Y JUGOS', tamano: 'Vaso 16oz', precioVenta: 7500, precioCosto: 2600, stock: 50, stockMinimo: 10 },
      { codigo: 'R-BEB02', nombre: 'Jarra de Limonada de Coco', marca: 'Barra', categoria: 'BEBIDAS Y JUGOS', tamano: '1 Litro', precioVenta: 19000, precioCosto: 6800, stock: 22, stockMinimo: 5 },
      { codigo: 'R-CER01', nombre: 'Cerveza Club Colombia Dorada', marca: 'Club Colombia', categoria: 'CERVEZAS Y COCTELES', tamano: '330ml', precioVenta: 7500, precioCosto: 3800, stock: 36, stockMinimo: 12 },
      { codigo: 'R-CER02', nombre: 'Cerveza Poker / Águila Botella', marca: 'Poker', categoria: 'CERVEZAS Y COCTELES', tamano: '330ml', precioVenta: 6000, precioCosto: 3100, stock: 5, stockMinimo: 12 },
      { codigo: 'R-CER03', nombre: 'Michelada Clásica / Mango Biche', marca: 'Barra', categoria: 'CERVEZAS Y COCTELES', tamano: 'Vaso 16oz', precioVenta: 14000, precioCosto: 5800, stock: 24, stockMinimo: 6 },
      { codigo: 'R-POS01', nombre: 'Postre Tres Leches / Maracuyá', marca: 'Cocina', categoria: 'POSTRES', tamano: 'Porción', precioVenta: 11000, precioCosto: 4400, stock: 16, stockMinimo: 4 },
      { codigo: 'R-ADI01', nombre: 'Porción Adicional Aguacate / Arroz', marca: 'Cocina', categoria: 'ADICIONES', tamano: 'Porción', precioVenta: 5500, precioCosto: 2000, stock: 30, stockMinimo: 8 },
    ],
  },
  general: {
    nombreNegocio: 'Miscelánea y Papelería Central',
    metaDiaria: 480000,
    mensajePieRecibo: '¡Gracias por tu compra! Vuelve pronto.',
    products: [
      { codigo: 'G-PAP01', nombre: 'Cuaderno Argollado Norma 100 Hojas', marca: 'Norma', categoria: 'PAPELERÍA', tamano: 'Grande', precioVenta: 8900, precioCosto: 5600, stock: 24, stockMinimo: 6 },
      { codigo: 'G-PAP02', nombre: 'Resma Papel Carta Reprograf 500h', marca: 'Reprograf', categoria: 'PAPELERÍA', tamano: '500 hojas', precioVenta: 21500, precioCosto: 16200, stock: 12, stockMinimo: 4 },
      { codigo: 'G-PAP03', nombre: 'Caja Colores Prismacolor x12', marca: 'Prismacolor', categoria: 'PAPELERÍA', tamano: '12 uds', precioVenta: 16500, precioCosto: 11000, stock: 15, stockMinimo: 4 },
      { codigo: 'G-PAP04', nombre: 'Esfero Kilométrico Negro / Azul', marca: 'Paper Mate', categoria: 'PAPELERÍA', tamano: 'Unidad', precioVenta: 1800, precioCosto: 950, stock: 48, stockMinimo: 12 },
      { codigo: 'G-FER01', nombre: 'Bombillo LED 12W Luz Blanca', marca: 'Sylvania', categoria: 'FERRETERÍA', tamano: '12W E27', precioVenta: 7500, precioCosto: 4300, stock: 20, stockMinimo: 6 },
      { codigo: 'G-FER02', nombre: 'Cinta Aislante Negra 3M', marca: '3M', categoria: 'FERRETERÍA', tamano: '18m', precioVenta: 5200, precioCosto: 3100, stock: 18, stockMinimo: 5 },
      { codigo: 'G-FER03', nombre: 'Pegante Súper Bonde Loctite', marca: 'Loctite', categoria: 'FERRETERÍA', tamano: '3g', precioVenta: 6800, precioCosto: 4100, stock: 3, stockMinimo: 6 },
      { codigo: 'G-HOG01', nombre: 'Termo Acero Inoxidable 500ml', marca: 'Hogar Plus', categoria: 'HOGAR Y REGALOS', tamano: '500ml', precioVenta: 34000, precioCosto: 20500, stock: 8, stockMinimo: 3 },
      { codigo: 'G-HOG02', nombre: 'Bolsa de Regalo Grande + Moño', marca: 'Detalle', categoria: 'HOGAR Y REGALOS', tamano: 'Grande', precioVenta: 6500, precioCosto: 3200, stock: 25, stockMinimo: 6 },
      { codigo: 'G-TEC01', nombre: 'Cable Cargador Tipo C Carga Rápida', marca: 'Tech Pro', categoria: 'TECNOLOGÍA', tamano: '1 metro', precioVenta: 18000, precioCosto: 9500, stock: 14, stockMinimo: 4 },
      { codigo: 'G-TEC02', nombre: 'Audífonos Inalámbricos Bluetooth', marca: 'SoundGo', categoria: 'TECNOLOGÍA', tamano: 'Estuche carga', precioVenta: 49000, precioCosto: 28000, stock: 6, stockMinimo: 2 },
      { codigo: 'G-SER01', nombre: 'Impresión a Color / Fotocopia', marca: 'Local', categoria: 'SERVICIOS', tamano: 'Hoja carta', precioVenta: 1200, precioCosto: 300, stock: 200, stockMinimo: 20 },
    ],
  },
};

function isoDaysAgo(daysAgo: number, hour: number, minute = 15): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export async function clearAdminDemoStore(uid: string): Promise<void> {
  const collectionsToClear = [
    'cierres_caja',
    'movimientos_cartera',
    'ventas',
    'clientes',
    'inventario',
  ] as const;

  try {
    const refs: DocumentReference[] = [];
    for (const colName of collectionsToClear) {
      const snap = await getDocs(
        query(collection(db, colName), where('ownerId', '==', uid))
      );
      snap.docs.forEach((d) => refs.push(d.ref));
    }

    // Delete in safe chunks of 400 (Firestore batch limit is 500)
    for (let i = 0; i < refs.length; i += 400) {
      const chunk = refs.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((r) => batch.delete(r));
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'demo_reset');
  }
}

export async function seedAdminDemoStore(
  uid: string,
  vertical: BusinessVertical = 'tienda'
): Promise<void> {
  await clearAdminDemoStore(uid);

  const now = new Date().toISOString();

  // 1. Realistic Colombian catalog for the selected business vertical
  const tiendaProducts: DemoProductSeed[] = [
    // ABARROTES (0..10)
    { codigo: 'D-ARR01', nombre: 'Arroz Blanco Diana 500g', marca: 'Diana', categoria: 'ABARROTES', tamano: '500g', precioVenta: 2800, precioCosto: 2150, stock: 26, stockMinimo: 8 },
    { codigo: 'D-ARR02', nombre: 'Arroz Roa Fortificado 1kg', marca: 'Roa', categoria: 'ABARROTES', tamano: '1kg', precioVenta: 5400, precioCosto: 4250, stock: 14, stockMinimo: 6 },
    { codigo: 'D-ACE01', nombre: 'Aceite Premier Vegetal 1L', marca: 'Premier', categoria: 'ABARROTES', tamano: '1000ml', precioVenta: 11800, precioCosto: 9200, stock: 2, stockMinimo: 5 }, // stock bajo
    { codigo: 'D-ACE02', nombre: 'Aceite Gourmet Girasol 1L', marca: 'Gourmet', categoria: 'ABARROTES', tamano: '1000ml', precioVenta: 15900, precioCosto: 12600, stock: 7, stockMinimo: 3 },
    { codigo: 'D-ATU01', nombre: 'Atún Van Camps en Aceite 160g', marca: 'Van Camps', categoria: 'ABARROTES', tamano: '160g', precioVenta: 7200, precioCosto: 5500, stock: 3, stockMinimo: 6 }, // stock bajo
    { codigo: 'D-PAS01', nombre: 'Pasta Doria Espagueti 250g', marca: 'Doria', categoria: 'ABARROTES', tamano: '250g', precioVenta: 2600, precioCosto: 1950, stock: 19, stockMinimo: 6 },
    { codigo: 'D-FRI01', nombre: 'Fríjol Bola Roja Diana 500g', marca: 'Diana', categoria: 'ABARROTES', tamano: '500g', precioVenta: 6400, precioCosto: 4950, stock: 11, stockMinimo: 4 },
    { codigo: 'D-LEN01', nombre: 'Lenteja Diana 500g', marca: 'Diana', categoria: 'ABARROTES', tamano: '500g', precioVenta: 4200, precioCosto: 3200, stock: 13, stockMinimo: 4 },
    { codigo: 'D-HAR01', nombre: 'Harina P.A.N. Amarilla 1kg', marca: 'P.A.N.', categoria: 'ABARROTES', tamano: '1kg', precioVenta: 5200, precioCosto: 4050, stock: 15, stockMinimo: 5 },
    { codigo: 'D-SAL01', nombre: 'Salsa de Tomate Fruco 200g', marca: 'Fruco', categoria: 'ABARROTES', tamano: '200g', precioVenta: 4500, precioCosto: 3400, stock: 9, stockMinimo: 3 },
    { codigo: 'D-REF01', nombre: 'Sal Refisal 500g', marca: 'Refisal', categoria: 'ABARROTES', tamano: '500g', precioVenta: 1500, precioCosto: 1050, stock: 20, stockMinimo: 6 },

    // DESAYUNO & LÁCTEOS (11..20)
    { codigo: 'D-HUE01', nombre: 'Huevos AAA Cubeta x30', marca: 'Santa Reyes', categoria: 'DESAYUNO', tamano: '30 uds', precioVenta: 16500, precioCosto: 13300, stock: 8, stockMinimo: 4 },
    { codigo: 'D-HUE02', nombre: 'Huevos AAA Docena x12', marca: 'Kikes', categoria: 'DESAYUNO', tamano: '12 uds', precioVenta: 7200, precioCosto: 5700, stock: 11, stockMinimo: 4 },
    { codigo: 'D-LEC01', nombre: 'Leche Entera Colanta 1L', marca: 'Colanta', categoria: 'DESAYUNO', tamano: '1000ml', precioVenta: 4500, precioCosto: 3500, stock: 16, stockMinimo: 8 },
    { codigo: 'D-LEC02', nombre: 'Leche Deslactosada Alquería 1L', marca: 'Alqueria', categoria: 'DESAYUNO', tamano: '1000ml', precioVenta: 5200, precioCosto: 4050, stock: 10, stockMinimo: 5 },
    { codigo: 'D-PAN01', nombre: 'Pan Tajado Blanco Bimbo', marca: 'Bimbo', categoria: 'DESAYUNO', tamano: '450g', precioVenta: 5600, precioCosto: 4300, stock: 1, stockMinimo: 4 }, // stock bajo
    { codigo: 'D-ARE01', nombre: 'Arepa Blanca Paisa x5', marca: 'Don Maíz', categoria: 'DESAYUNO', tamano: '5 uds', precioVenta: 3600, precioCosto: 2650, stock: 2, stockMinimo: 5 }, // stock bajo
    { codigo: 'D-CAF01', nombre: 'Café Colcafé Clásico 50g', marca: 'Colcafe', categoria: 'DESAYUNO', tamano: '50g', precioVenta: 7900, precioCosto: 6150, stock: 9, stockMinimo: 4 },
    { codigo: 'D-CHO01', nombre: 'Chocolate Sol Tradicional 250g', marca: 'Sol', categoria: 'DESAYUNO', tamano: '250g', precioVenta: 6800, precioCosto: 5300, stock: 11, stockMinimo: 4 },
    { codigo: 'D-AZU01', nombre: 'Azúcar Blanca Riopaila 1kg', marca: 'Riopaila', categoria: 'DESAYUNO', tamano: '1kg', precioVenta: 4900, precioCosto: 3800, stock: 14, stockMinimo: 5 },
    { codigo: 'D-QUE01', nombre: 'Queso Campesino Colanta 250g', marca: 'Colanta', categoria: 'DESAYUNO', tamano: '250g', precioVenta: 7600, precioCosto: 5800, stock: 6, stockMinimo: 3 },

    // BEBIDAS & MECATO (21..25)
    { codigo: 'D-POK01', nombre: 'Cerveza Poker Lata 330ml', marca: 'Bavaria', categoria: 'ABARROTES', tamano: '330ml', precioVenta: 3300, precioCosto: 2450, stock: 36, stockMinimo: 12 },
    { codigo: 'D-COC01', nombre: 'Gaseosa Coca-Cola 1.5L', marca: 'Coca Cola', categoria: 'ABARROTES', tamano: '1.5L', precioVenta: 6500, precioCosto: 4900, stock: 14, stockMinimo: 6 },
    { codigo: 'D-POS01', nombre: 'Gaseosa Postobón Manzana 1.5L', marca: 'Postobon', categoria: 'ABARROTES', tamano: '1.5L', precioVenta: 4800, precioCosto: 3550, stock: 12, stockMinimo: 6 },
    { codigo: 'D-PON01', nombre: 'Pony Malta PET 330ml', marca: 'Bavaria', categoria: 'DESAYUNO', tamano: '330ml', precioVenta: 2500, precioCosto: 1800, stock: 18, stockMinimo: 6 },
    { codigo: 'D-PAP01', nombre: 'Papas Margarita Pollo 105g', marca: 'Margarita', categoria: 'ABARROTES', tamano: '105g', precioVenta: 4200, precioCosto: 3100, stock: 2, stockMinimo: 6 }, // stock bajo

    // ASEO, HOGAR & DROGUERÍA (26..31)
    { codigo: 'D-PAP02', nombre: 'Papel Higiénico Familia x4', marca: 'Familia', categoria: 'LINEA HIGIENICA', tamano: '4 rollos', precioVenta: 7800, precioCosto: 5900, stock: 10, stockMinimo: 4 },
    { codigo: 'D-REY01', nombre: 'Jabón Rey Barra 300g', marca: 'Rey', categoria: 'LINEA HOGAR', tamano: '300g', precioVenta: 2900, precioCosto: 2150, stock: 15, stockMinimo: 5 },
    { codigo: 'D-FAB01', nombre: 'Detergente Fab Limón 1kg', marca: 'Fab', categoria: 'LINEA HOGAR', tamano: '1kg', precioVenta: 11500, precioCosto: 8800, stock: 2, stockMinimo: 4 }, // stock bajo
    { codigo: 'D-ACE03', nombre: 'Acetaminofén Genfar Sobre x10', marca: 'Genfar', categoria: 'DROGUERIA', tamano: '10 tabs', precioVenta: 3500, precioCosto: 2100, stock: 16, stockMinimo: 5 },
    // Slow-moving products (0 ventas — highlighted in Pro reports!)
    { codigo: 'D-PRO01', nombre: 'Jabón Líquido Protex Avena 500ml', marca: 'Protex', categoria: 'ASEO PERSONAL', tamano: '500ml', precioVenta: 14500, precioCosto: 10900, stock: 8, stockMinimo: 2 },
    { codigo: 'D-ROS01', nombre: 'Toallas de Cocina Rosal x3', marca: 'Rosal', categoria: 'LINEA HOGAR', tamano: '3 rollos', precioVenta: 11900, precioCosto: 8900, stock: 9, stockMinimo: 3 },
  ];

  const verticalCfg = vertical === 'tienda' ? null : VERTICAL_DEMO_CONFIG[vertical];
  const productsSeed = verticalCfg ? verticalCfg.products : tiendaProducts;

  // Pre-create document refs for inventory & clients so sales can reference their IDs accurately
  const invRefs = productsSeed.map((p) => ({
    ref: doc(collection(db, 'inventario')),
    ...p,
    ventasTotales: 0,
  }));

  // 2. 9 Realistic Neighborhood Clients across aging buckets (15 days of activity)
  const clientsSeed = [
    {
      nombre: 'Doña Marta Rodríguez',
      whatsapp: '573104567890',
      apodoDireccion: 'Casa esquina verde · Calle 14',
      limiteFiado: 120000,
      saldoDeuda: 64200,
      ultimoFiadoAt: isoDaysAgo(11, 10, 15),
      ultimoAbonoAt: isoDaysAgo(13, 17, 10),
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Don Carlos Méndez',
      whatsapp: '573158901234',
      apodoDireccion: 'Taller de motos frente al parque',
      limiteFiado: 100000,
      saldoDeuda: 48600,
      ultimoFiadoAt: isoDaysAgo(9, 18, 25),
      ultimoAbonoAt: isoDaysAgo(8, 11, 0),
      ultimoCobroWhatsappAt: isoDaysAgo(2, 9, 30),
    },
    {
      nombre: 'Familia Pardo',
      whatsapp: '573187712345',
      apodoDireccion: 'Casa reja blanca · 2 cuadras abajo',
      limiteFiado: 150000,
      saldoDeuda: 41800,
      ultimoFiadoAt: isoDaysAgo(7, 13, 40),
      ultimoAbonoAt: isoDaysAgo(10, 19, 0),
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Laura Gómez',
      whatsapp: '573207654321',
      apodoDireccion: 'Edificio Mirador Apto 201',
      limiteFiado: 120000,
      saldoDeuda: 29400,
      ultimoFiadoAt: isoDaysAgo(5, 17, 50),
      ultimoAbonoAt: isoDaysAgo(12, 10, 0),
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Don Álvaro Castro',
      whatsapp: '573129988776',
      apodoDireccion: 'Ferretería de la esquina',
      limiteFiado: 100000,
      saldoDeuda: 24500,
      ultimoFiadoAt: isoDaysAgo(4, 16, 15),
      ultimoAbonoAt: '',
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Sandra Milena Ruiz',
      whatsapp: '573164433221',
      apodoDireccion: 'Salón de belleza Bella Vida',
      limiteFiado: 80000,
      saldoDeuda: 18900,
      ultimoFiadoAt: isoDaysAgo(2, 11, 30),
      ultimoAbonoAt: isoDaysAgo(6, 15, 20),
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Don Jorge Restrepo',
      whatsapp: '573112233445',
      apodoDireccion: 'Segundo piso sobre la droguería',
      limiteFiado: 100000,
      saldoDeuda: 15100,
      ultimoFiadoAt: isoDaysAgo(0, 9, 15),
      ultimoAbonoAt: isoDaysAgo(3, 18, 0),
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Doña Rosa Herrera',
      whatsapp: '573145566778',
      apodoDireccion: 'Panadería de la cuadra',
      limiteFiado: 90000,
      saldoDeuda: 0,
      ultimoFiadoAt: isoDaysAgo(6, 13, 0),
      ultimoAbonoAt: isoDaysAgo(0, 11, 20),
      ultimoCobroWhatsappAt: '',
    },
    {
      nombre: 'Andrés Felipe Vargas',
      whatsapp: '573016655443',
      apodoDireccion: 'Torre B Apto 404',
      limiteFiado: 100000,
      saldoDeuda: 0,
      ultimoFiadoAt: isoDaysAgo(4, 20, 10),
      ultimoAbonoAt: isoDaysAgo(0, 14, 15),
      ultimoCobroWhatsappAt: '',
    },
  ];

  const clientRefs = clientsSeed.map((c) => ({
    ref: doc(collection(db, 'clientes')),
    ...c,
  }));

  // 3. Generate 15 FULL DAYS of realistic sales (daysAgo = 14 down to 0 -> ~98 sales!)
  // Realistic baskets representing Colombian breakfast, lunch prep, afternoon snack, and evening drinks
  const basketTemplates: { hour: number; items: [number, number][] }[] = [
    // Morning breakfast (7am-10am): Huevos, Leche, Pan, Arepa, Café, Chocolate, Queso
    { hour: 7, items: [[11, 1], [13, 2], [15, 1], [16, 1]] },
    { hour: 8, items: [[12, 1], [14, 2], [17, 1], [19, 1], [20, 1]] },
    { hour: 9, items: [[11, 2], [13, 3], [18, 1], [15, 1]] },
    { hour: 10, items: [[0, 3], [2, 1], [4, 2], [5, 2], [10, 1]] },
    // Midday lunch prep (12m-2pm): Arroz, Aceite, Fríjol, Lenteja, Atún, Harina, Salsa, Gaseosa
    { hour: 12, items: [[0, 4], [1, 1], [6, 1], [9, 1], [22, 1]] },
    { hour: 13, items: [[0, 2], [3, 1], [7, 2], [8, 1], [23, 1]] },
    { hour: 14, items: [[1, 2], [4, 2], [5, 2], [24, 2], [29, 1]] },
    // Afternoon onces & aseo (4pm-6pm): Pan, Leche, Papas, Pony, Papel, Jabón, Detergente
    { hour: 16, items: [[13, 2], [15, 1], [25, 2], [26, 1], [27, 2]] },
    { hour: 17, items: [[0, 3], [11, 1], [17, 1], [28, 1], [20, 1]] },
    { hour: 18, items: [[16, 2], [13, 2], [18, 1], [22, 2], [25, 2]] },
    // Evening / dinner & drinks (7pm-9pm): Poker, Coca-Cola, Postobón, Papas, Huevos, Arepa
    { hour: 19, items: [[21, 6], [22, 2], [25, 2], [4, 1]] },
    { hour: 20, items: [[21, 8], [23, 2], [12, 1], [16, 2]] },
  ];

  interface BuiltSale {
    ref: DocumentReference;
    daysAgo: number;
    hour: number;
    minute: number;
    metodoPago: 'efectivo' | 'transferencia' | 'fiado';
    clientIdx: number | null;
    items: {
      codigo: string;
      nombre: string;
      cantidad: number;
      precioUnitario: number;
      costoUnitario: number;
      subtotal: number;
      inventarioId: string;
    }[];
    total: number;
    utilidadEstimada: number;
  }

  const builtSales: BuiltSale[] = [];

  for (let daysAgo = 14; daysAgo >= 0; daysAgo--) {
    const refDate = new Date();
    refDate.setDate(refDate.getDate() - daysAgo);
    const dow = refDate.getDay(); // 0=Sun, 6=Sat
    const isWeekend = dow === 0 || dow === 6 || daysAgo === 14 || daysAgo === 0;
    const ticketsToday = daysAgo === 0 ? 7 : isWeekend ? 8 : 6;

    for (let t = 0; t < ticketsToday; t++) {
      const tpl = basketTemplates[(daysAgo * 5 + t * 3) % basketTemplates.length];
      // Slight deterministic quantity boost on weekends/quincena for natural chart variation
      const qtyMult = isWeekend && t % 3 === 0 ? 2 : 1;

      const items = tpl.items.map(([prodIdx, baseQty]) => {
        const p = invRefs[prodIdx % invRefs.length];
        const qty = vertical === 'moda' ? 1 : baseQty * qtyMult;
        p.ventasTotales += qty;
        return {
          codigo: p.codigo,
          nombre: p.nombre,
          cantidad: qty,
          precioUnitario: p.precioVenta,
          costoUnitario: p.precioCosto,
          subtotal: p.precioVenta * qty,
          inventarioId: p.ref.id,
        };
      });

      const total = items.reduce((acc, it) => acc + it.subtotal, 0);
      const utilidadEstimada = items.reduce(
        (acc, it) => acc + Math.max(0, (it.precioUnitario - it.costoUnitario) * it.cantidad),
        0
      );

      // Realistic payment distribution: ~57% efectivo, ~27% transferencia, ~16% fiado
      let metodoPago: 'efectivo' | 'transferencia' | 'fiado' = 'efectivo';
      let clientIdx: number | null = null;
      const mod = (daysAgo * 7 + t) % 10;
      if (mod === 2 || mod === 6 || mod === 9) {
        metodoPago = 'transferencia';
      } else if (mod === 4) {
        metodoPago = 'fiado';
        clientIdx = (daysAgo + t) % 7; // one of the 7 active fiado clients
      }

      // Ensure today has a clean fiado for Don Jorge (clientIdx 6)
      if (daysAgo === 0 && t === 1) {
        metodoPago = 'fiado';
        clientIdx = 6;
      }

      builtSales.push({
        ref: doc(collection(db, 'ventas')),
        daysAgo,
        hour: tpl.hour,
        minute: 10 + ((t * 13) % 45),
        metodoPago,
        clientIdx,
        items,
        total,
        utilidadEstimada,
      });
    }
  }

  // 4. Cartera ledger history across the 15 days (fiados + abonos, including 2 abonos today!)
  const movsSeed: {
    clientIdx: number;
    tipo: 'fiado' | 'abono';
    monto: number;
    saldoResultante: number;
    metodo: 'fiado' | 'efectivo' | 'transferencia';
    detalle: string;
    daysAgo: number;
    hour: number;
  }[] = [
    { clientIdx: 0, tipo: 'fiado', monto: 42000, saldoResultante: 42000, metodo: 'fiado', detalle: '2x Huevos AAA Cubeta, 3x Arroz Diana, 1x Leche Colanta', daysAgo: 14, hour: 9 },
    { clientIdx: 0, tipo: 'abono', monto: 15000, saldoResultante: 27000, metodo: 'efectivo', detalle: 'Abono recibido (efectivo)', daysAgo: 13, hour: 17 },
    { clientIdx: 0, tipo: 'fiado', monto: 37200, saldoResultante: 64200, metodo: 'fiado', detalle: '1x Aceite Premier, 2x Atún Van Camps, 2x Pan Bimbo', daysAgo: 11, hour: 10 },

    { clientIdx: 1, tipo: 'fiado', monto: 63600, saldoResultante: 63600, metodo: 'fiado', detalle: '8x Cerveza Poker, 2x Coca-Cola 1.5L, 2x Papas Margarita', daysAgo: 12, hour: 19 },
    { clientIdx: 1, tipo: 'abono', monto: 15000, saldoResultante: 48600, metodo: 'transferencia', detalle: 'Abono recibido por Nequi', daysAgo: 8, hour: 11 },

    { clientIdx: 2, tipo: 'fiado', monto: 56800, saldoResultante: 56800, metodo: 'fiado', detalle: 'Mercado semanal: Arroz Roa, Fríjol, Aceite Gourmet, Huevos', daysAgo: 11, hour: 13 },
    { clientIdx: 2, tipo: 'abono', monto: 15000, saldoResultante: 41800, metodo: 'efectivo', detalle: 'Abono recibido en tienda', daysAgo: 10, hour: 19 },

    { clientIdx: 3, tipo: 'fiado', monto: 29400, saldoResultante: 29400, metodo: 'fiado', detalle: '1x Detergente Fab, 1x Papel Familia, 2x Leche Alquería', daysAgo: 5, hour: 17 },
    { clientIdx: 4, tipo: 'fiado', monto: 24500, saldoResultante: 24500, metodo: 'fiado', detalle: '1x Aceite Premier, 2x Café Colcafé 50g', daysAgo: 4, hour: 16 },
    { clientIdx: 5, tipo: 'fiado', monto: 18900, saldoResultante: 18900, metodo: 'fiado', detalle: '1x Queso Campesino, 1x Chocolate Sol, 1x Pan Bimbo', daysAgo: 2, hour: 11 },

    { clientIdx: 6, tipo: 'fiado', monto: 20000, saldoResultante: 20000, metodo: 'fiado', detalle: 'Desayuno y abarrotes varios', daysAgo: 6, hour: 8 },
    { clientIdx: 6, tipo: 'abono', monto: 20000, saldoResultante: 0, metodo: 'efectivo', detalle: 'Abono total en efectivo', daysAgo: 3, hour: 18 },
    { clientIdx: 6, tipo: 'fiado', monto: 15100, saldoResultante: 15100, metodo: 'fiado', detalle: '1x Café Colcafé 50g, 1x Atún Van Camps', daysAgo: 0, hour: 9 },

    { clientIdx: 7, tipo: 'fiado', monto: 28000, saldoResultante: 28000, metodo: 'fiado', detalle: 'Leche, huevos y azúcar para panadería', daysAgo: 6, hour: 13 },
    { clientIdx: 7, tipo: 'abono', monto: 28000, saldoResultante: 0, metodo: 'transferencia', detalle: 'Abono total por Nequi — ¡Cuenta al día!', daysAgo: 0, hour: 11 },

    { clientIdx: 8, tipo: 'fiado', monto: 22500, saldoResultante: 22500, metodo: 'fiado', detalle: 'Bebidas y mecato fin de semana', daysAgo: 4, hour: 20 },
    { clientIdx: 8, tipo: 'abono', monto: 22500, saldoResultante: 0, metodo: 'efectivo', detalle: 'Abono total en efectivo — ¡Cuenta al día!', daysAgo: 0, hour: 14 },
  ];

  // Commit everything atomically in one batch (~158 docs, well under Firestore's 500 limit!)
  const batch = writeBatch(db);

  batch.set(doc(db, 'tiendas', uid), {
    ownerId: uid,
    rubro: vertical,
    nombreNegocio: verticalCfg?.nombreNegocio || 'Tienda La Esquina del Barrio',
    nombrePropietario: 'Don Fabián',
    whatsappTienda: '573132739519',
    ciudad: 'Bogotá · Barrio Modelo',
    metaDiaria: verticalCfg?.metaDiaria || 520000,
    mensajePieRecibo:
      verticalCfg?.mensajePieRecibo || '¡Gracias vecino por apoyar tu tienda de barrio!',
    updatedAt: now,
  });

  for (const inv of invRefs) {
    batch.set(inv.ref, {
      ownerId: uid,
      codigo: inv.codigo,
      nombre: inv.nombre,
      marca: inv.marca,
      categoria: inv.categoria,
      tamano: inv.tamano,
      precioVenta: inv.precioVenta,
      precioCosto: inv.precioCosto,
      stock: inv.stock,
      stockMinimo: inv.stockMinimo,
      ventasTotales: inv.ventasTotales,
      updatedAt: now,
    });
  }

  for (const c of clientRefs) {
    batch.set(c.ref, {
      ownerId: uid,
      nombre: c.nombre,
      whatsapp: c.whatsapp,
      apodoDireccion: c.apodoDireccion,
      limiteFiado: c.limiteFiado,
      saldoDeuda: c.saldoDeuda,
      ultimoFiadoAt: c.ultimoFiadoAt,
      ultimoAbonoAt: c.ultimoAbonoAt,
      ultimoCobroWhatsappAt: c.ultimoCobroWhatsappAt,
      updatedAt: now,
    });
  }

  for (const s of builtSales) {
    const client = typeof s.clientIdx === 'number' ? clientRefs[s.clientIdx] : null;
    batch.set(s.ref, {
      ownerId: uid,
      items: s.items,
      total: s.total,
      utilidadEstimada: s.utilidadEstimada,
      metodoPago: s.metodoPago,
      clienteId: client ? client.ref.id : '',
      clienteNombre: client ? client.nombre : 'Cliente mostrador',
      clienteWhatsapp: client ? client.whatsapp : '',
      whatsappEnviado: Boolean(client),
      nota: '',
      operadorNombre: s.hour < 14 ? 'Marta' : 'Dueño',
      operadorRol: s.hour < 14 ? 'cajero' : 'dueno',
      createdAt: isoDaysAgo(s.daysAgo, s.hour, s.minute),
    });
  }

  for (const m of movsSeed) {
    const c = clientRefs[m.clientIdx];
    const movRef = doc(collection(db, 'movimientos_cartera'));
    batch.set(movRef, {
      ownerId: uid,
      clienteId: c.ref.id,
      clienteNombre: c.nombre,
      clienteWhatsapp: c.whatsapp,
      tipo: m.tipo,
      monto: m.monto,
      saldoResultante: m.saldoResultante,
      metodo: m.metodo,
      detalle: m.detalle,
      ventaId: '',
      createdAt: isoDaysAgo(m.daysAgo, m.hour, 25),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'demo_seed');
  }
}
