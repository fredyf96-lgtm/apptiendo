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
import type { BusinessVertical, InventoryItemType, MetodoPago, VentaItem } from '../types';

function isoDaysAgo(daysAgo: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() > Date.now()) {
    return new Date(Date.now() - 10 * 60 * 1000).toISOString();
  }
  return d.toISOString();
}

function dateYmdFromOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface DemoProductSeed {
  codigo: string;
  nombre: string;
  marca: string;
  proveedor: string;
  tipoItem: InventoryItemType;
  talla?: string;
  color?: string;
  categoria: string;
  tamano: string;
  precioVenta: number;
  precioCosto: number;
  stock: number;
  stockMinimo: number;
}

interface DemoClientSeed {
  nombre: string;
  whatsapp: string;
  apodoDireccion: string;
  limiteFiado: number;
  saldoDeuda: number;
  ultimoFiadoAt: string;
  ultimoAbonoAt: string;
  ultimoCobroWhatsappAt: string;
  separeProducto?: string;
  separeTotal?: number;
  separeAbonado?: number;
  separeFechaCompromiso?: string;
}

interface DemoMovSeed {
  clientIdx: number;
  tipo: 'fiado' | 'abono';
  monto: number;
  saldoResultante: number;
  metodo: 'fiado' | 'efectivo' | 'transferencia';
  detalle: string;
  daysAgo: number;
  hour: number;
}

interface VerticalDemoSpec {
  storeName: string;
  ownerName: string;
  city: string;
  metaDiaria: number;
  receiptFooter: string;
  allowCredit: boolean;
  products: DemoProductSeed[];
  clients: DemoClientSeed[];
  movs: DemoMovSeed[];
  saleNotes?: string[];
}

function buildVerticalSpec(vertical: BusinessVertical): VerticalDemoSpec {
  if (vertical === 'moda') {
    return {
      storeName: 'Boutique Dulce Sueño',
      ownerName: 'Camila Torres',
      city: 'Medellín · Laureles',
      metaDiaria: 680000,
      receiptFooter: '¡Gracias por tu compra! Cambios con etiqueta en los próximos 8 días.',
      allowCredit: true,
      products: [
        // Estilo 1: Pijama Satín 2 Piezas Corta (S, M, L, XL)
        { codigo: 'M-PSAT-S', nombre: 'Pijama Satín 2 Piezas Corta', marca: 'Dulce Sueño', proveedor: 'Confecciones Medellín', tipoItem: 'producto', talla: 'S', color: 'Rosado', categoria: 'PIJAMAS', tamano: 'Talla S · Rosado', precioVenta: 58000, precioCosto: 33000, stock: 4, stockMinimo: 2 },
        { codigo: 'M-PSAT-M', nombre: 'Pijama Satín 2 Piezas Corta', marca: 'Dulce Sueño', proveedor: 'Confecciones Medellín', tipoItem: 'producto', talla: 'M', color: 'Rosado', categoria: 'PIJAMAS', tamano: 'Talla M · Rosado', precioVenta: 58000, precioCosto: 33000, stock: 1, stockMinimo: 3 },
        { codigo: 'M-PSAT-L', nombre: 'Pijama Satín 2 Piezas Corta', marca: 'Dulce Sueño', proveedor: 'Confecciones Medellín', tipoItem: 'producto', talla: 'L', color: 'Rosado', categoria: 'PIJAMAS', tamano: 'Talla L · Rosado', precioVenta: 58000, precioCosto: 33000, stock: 5, stockMinimo: 2 },
        { codigo: 'M-PSAT-XL', nombre: 'Pijama Satín 2 Piezas Corta', marca: 'Dulce Sueño', proveedor: 'Confecciones Medellín', tipoItem: 'producto', talla: 'XL', color: 'Rosado', categoria: 'PIJAMAS', tamano: 'Talla XL · Rosado', precioVenta: 58000, precioCosto: 33000, stock: 3, stockMinimo: 2 },

        // Estilo 2: Pijama Algodón Estampada Ositos (S, M, L)
        { codigo: 'M-PALG-S', nombre: 'Pijama Algodón Estampada Ositos', marca: 'Dulce Sueño', proveedor: 'Confecciones Medellín', tipoItem: 'producto', talla: 'S', color: 'Azul Cielo', categoria: 'PIJAMAS', tamano: 'Talla S · Azul Cielo', precioVenta: 48000, precioCosto: 27000, stock: 5, stockMinimo: 2 },
        { codigo: 'M-PALG-M', nombre: 'Pijama Algodón Estampada Ositos', marca: 'Dulce Sueño', proveedor: 'Confecciones Medellín', tipoItem: 'producto', talla: 'M', color: 'Azul Cielo', categoria: 'PIJAMAS', tamano: 'Talla M · Azul Cielo', precioVenta: 48000, precioCosto: 27000, stock: 2, stockMinimo: 3 },
        { codigo: 'M-PALG-L', nombre: 'Pijama Algodón Estampada Ositos', marca: 'Dulce Sueño', proveedor: 'Confecciones Medellín', tipoItem: 'producto', talla: 'L', color: 'Azul Cielo', categoria: 'PIJAMAS', tamano: 'Talla L · Azul Cielo', precioVenta: 48000, precioCosto: 27000, stock: 4, stockMinimo: 2 },

        // Estilo 3: Bata Levantadora Polar Suave (S, M, L)
        { codigo: 'M-BATA-S', nombre: 'Bata Levantadora Polar Suave', marca: 'Confort Home', proveedor: 'Textiles El Poblado', tipoItem: 'producto', talla: 'S', color: 'Beige', categoria: 'PIJAMAS', tamano: 'Talla S · Beige', precioVenta: 74000, precioCosto: 43000, stock: 3, stockMinimo: 2 },
        { codigo: 'M-BATA-M', nombre: 'Bata Levantadora Polar Suave', marca: 'Confort Home', proveedor: 'Textiles El Poblado', tipoItem: 'producto', talla: 'M', color: 'Beige', categoria: 'PIJAMAS', tamano: 'Talla M · Beige', precioVenta: 74000, precioCosto: 43000, stock: 1, stockMinimo: 2 },
        { codigo: 'M-BATA-L', nombre: 'Bata Levantadora Polar Suave', marca: 'Confort Home', proveedor: 'Textiles El Poblado', tipoItem: 'producto', talla: 'L', color: 'Beige', categoria: 'PIJAMAS', tamano: 'Talla L · Beige', precioVenta: 74000, precioCosto: 43000, stock: 4, stockMinimo: 2 },

        // Estilo 4: Conjunto Jogger Deportivo (S, M, L, XL)
        { codigo: 'M-JOG-S', nombre: 'Conjunto Jogger Deportivo', marca: 'Urban Fit', proveedor: 'Moda Urbana CO', tipoItem: 'producto', talla: 'S', color: 'Negro', categoria: 'CONJUNTOS', tamano: 'Talla S · Negro', precioVenta: 96000, precioCosto: 56000, stock: 3, stockMinimo: 2 },
        { codigo: 'M-JOG-M', nombre: 'Conjunto Jogger Deportivo', marca: 'Urban Fit', proveedor: 'Moda Urbana CO', tipoItem: 'producto', talla: 'M', color: 'Negro', categoria: 'CONJUNTOS', tamano: 'Talla M · Negro', precioVenta: 96000, precioCosto: 56000, stock: 2, stockMinimo: 3 },
        { codigo: 'M-JOG-L', nombre: 'Conjunto Jogger Deportivo', marca: 'Urban Fit', proveedor: 'Moda Urbana CO', tipoItem: 'producto', talla: 'L', color: 'Negro', categoria: 'CONJUNTOS', tamano: 'Talla L · Negro', precioVenta: 96000, precioCosto: 56000, stock: 4, stockMinimo: 2 },
        { codigo: 'M-JOG-XL', nombre: 'Conjunto Jogger Deportivo', marca: 'Urban Fit', proveedor: 'Moda Urbana CO', tipoItem: 'producto', talla: 'XL', color: 'Negro', categoria: 'CONJUNTOS', tamano: 'Talla XL · Negro', precioVenta: 96000, precioCosto: 56000, stock: 2, stockMinimo: 2 },

        // Estilo 5: Blusa Lino Manga Corta (S, M, L)
        { codigo: 'M-BLU-S', nombre: 'Blusa Lino Manga Corta', marca: 'Brisa', proveedor: 'Taller Moda Cali', tipoItem: 'producto', talla: 'S', color: 'Blanco', categoria: 'BLUSAS Y CAMISETAS', tamano: 'Talla S · Blanco', precioVenta: 45000, precioCosto: 25000, stock: 6, stockMinimo: 2 },
        { codigo: 'M-BLU-M', nombre: 'Blusa Lino Manga Corta', marca: 'Brisa', proveedor: 'Taller Moda Cali', tipoItem: 'producto', talla: 'M', color: 'Blanco', categoria: 'BLUSAS Y CAMISETAS', tamano: 'Talla M · Blanco', precioVenta: 45000, precioCosto: 25000, stock: 5, stockMinimo: 2 },
        { codigo: 'M-BLU-L', nombre: 'Blusa Lino Manga Corta', marca: 'Brisa', proveedor: 'Taller Moda Cali', tipoItem: 'producto', talla: 'L', color: 'Blanco', categoria: 'BLUSAS Y CAMISETAS', tamano: 'Talla L · Blanco', precioVenta: 45000, precioCosto: 25000, stock: 4, stockMinimo: 2 },

        // Estilo 6: Jean Levanta Cola Tiro Alto (8, 10, 12)
        { codigo: 'M-JEA-8', nombre: 'Jean Levanta Cola Tiro Alto', marca: 'Studio Denim', proveedor: 'Denim Colombia', tipoItem: 'producto', talla: '8', color: 'Azul Medio', categoria: 'PANTALONES Y JEANS', tamano: 'Talla 8 · Azul Medio', precioVenta: 115000, precioCosto: 68000, stock: 4, stockMinimo: 2 },
        { codigo: 'M-JEA-10', nombre: 'Jean Levanta Cola Tiro Alto', marca: 'Studio Denim', proveedor: 'Denim Colombia', tipoItem: 'producto', talla: '10', color: 'Azul Medio', categoria: 'PANTALONES Y JEANS', tamano: 'Talla 10 · Azul Medio', precioVenta: 115000, precioCosto: 68000, stock: 1, stockMinimo: 2 },
        { codigo: 'M-JEA-12', nombre: 'Jean Levanta Cola Tiro Alto', marca: 'Studio Denim', proveedor: 'Denim Colombia', tipoItem: 'producto', talla: '12', color: 'Azul Medio', categoria: 'PANTALONES Y JEANS', tamano: 'Talla 12 · Azul Medio', precioVenta: 115000, precioCosto: 68000, stock: 5, stockMinimo: 2 },

        // Estilo 7: Vestido Midi Floral (S, M)
        { codigo: 'M-VES-S', nombre: 'Vestido Midi Estampado Floral', marca: 'Brisa', proveedor: 'Taller Moda Cali', tipoItem: 'producto', talla: 'S', color: 'Lila', categoria: 'VESTIDOS', tamano: 'Talla S · Lila', precioVenta: 118000, precioCosto: 69000, stock: 4, stockMinimo: 2 },
        { codigo: 'M-VES-M', nombre: 'Vestido Midi Estampado Floral', marca: 'Brisa', proveedor: 'Taller Moda Cali', tipoItem: 'producto', talla: 'M', color: 'Lila', categoria: 'VESTIDOS', tamano: 'Talla M · Lila', precioVenta: 118000, precioCosto: 69000, stock: 6, stockMinimo: 2 },
      ],
      clients: [
        {
          nombre: 'Laura Valentina Gómez',
          whatsapp: '573104567890',
          apodoDireccion: 'Instagram @lauravg · Laureles',
          limiteFiado: 300000,
          saldoDeuda: 82000,
          ultimoFiadoAt: isoDaysAgo(10, 15, 20),
          ultimoAbonoAt: isoDaysAgo(4, 17, 10),
          ultimoCobroWhatsappAt: '',
          separeProducto: '1x Pijama Satín 2 Piezas Corta (Talla M · Rosado) + 1x Bata Polar (Talla M · Beige)',
          separeTotal: 132000,
          separeAbonado: 50000,
          separeFechaCompromiso: dateYmdFromOffset(-2), // vencido hace 2 días para seguimiento
        },
        {
          nombre: 'Carolina Restrepo',
          whatsapp: '573112233445',
          apodoDireccion: 'Edificio Mirador Apto 502',
          limiteFiado: 300000,
          saldoDeuda: 65000,
          ultimoFiadoAt: isoDaysAgo(6, 11, 30),
          ultimoAbonoAt: isoDaysAgo(6, 11, 31),
          ultimoCobroWhatsappAt: '',
          separeProducto: '1x Jean Levanta Cola Tiro Alto (Talla 10 · Azul Medio)',
          separeTotal: 115000,
          separeAbonado: 50000,
          separeFechaCompromiso: dateYmdFromOffset(5),
        },
        {
          nombre: 'Natalia Jiménez',
          whatsapp: '573156677889',
          apodoDireccion: 'Cliente frecuente · Belén',
          limiteFiado: 250000,
          saldoDeuda: 56000,
          ultimoFiadoAt: isoDaysAgo(4, 16, 45),
          ultimoAbonoAt: isoDaysAgo(4, 16, 46),
          ultimoCobroWhatsappAt: '',
          separeProducto: '1x Conjunto Jogger Deportivo (Talla M · Negro)',
          separeTotal: 96000,
          separeAbonado: 40000,
          separeFechaCompromiso: dateYmdFromOffset(9),
        },
        {
          nombre: 'Daniela Ospina',
          whatsapp: '573009988776',
          apodoDireccion: 'Oficina Centro Comercial',
          limiteFiado: 250000,
          saldoDeuda: 68000,
          ultimoFiadoAt: isoDaysAgo(2, 14, 10),
          ultimoAbonoAt: isoDaysAgo(2, 14, 11),
          ultimoCobroWhatsappAt: '',
          separeProducto: '1x Vestido Midi Estampado Floral (Talla S · Lila)',
          separeTotal: 118000,
          separeAbonado: 50000,
          separeFechaCompromiso: dateYmdFromOffset(12),
        },
        {
          nombre: 'Andrea Morales',
          whatsapp: '573203344556',
          apodoDireccion: 'WhatsApp catálogo · Envigado',
          limiteFiado: 200000,
          saldoDeuda: 28000,
          ultimoFiadoAt: isoDaysAgo(1, 18, 0),
          ultimoAbonoAt: isoDaysAgo(1, 18, 1),
          ultimoCobroWhatsappAt: '',
          separeProducto: '1x Pijama Algodón Estampada Ositos (Talla L · Azul Cielo)',
          separeTotal: 48000,
          separeAbonado: 20000,
          separeFechaCompromiso: dateYmdFromOffset(7),
        },
        {
          nombre: 'Sofía Bedoya',
          whatsapp: '573145566778',
          apodoDireccion: 'Cliente VIP · Poblado',
          limiteFiado: 300000,
          saldoDeuda: 0,
          ultimoFiadoAt: isoDaysAgo(9, 12, 0),
          ultimoAbonoAt: isoDaysAgo(0, 11, 20),
          ultimoCobroWhatsappAt: '',
          separeProducto: '1x Pijama Satín 2 Piezas Corta (Talla S · Rosado)',
          separeTotal: 58000,
          separeAbonado: 58000,
          separeFechaCompromiso: dateYmdFromOffset(0),
        },
        {
          nombre: 'Juliana Arango',
          whatsapp: '573016655443',
          apodoDireccion: 'Torre C Apto 301',
          limiteFiado: 250000,
          saldoDeuda: 0,
          ultimoFiadoAt: isoDaysAgo(7, 15, 0),
          ultimoAbonoAt: isoDaysAgo(0, 14, 30),
          ultimoCobroWhatsappAt: '',
          separeProducto: '1x Blusa Lino Manga Corta (Talla M · Blanco)',
          separeTotal: 45000,
          separeAbonado: 45000,
          separeFechaCompromiso: dateYmdFromOffset(0),
        },
      ],
      movs: [
        { clientIdx: 0, tipo: 'fiado', monto: 132000, saldoResultante: 132000, metodo: 'fiado', detalle: `Plan Separe: Pijama Satín (Talla M) + Bata Polar (Talla M) · Compromiso: ${dateYmdFromOffset(-2)}`, daysAgo: 10, hour: 15 },
        { clientIdx: 0, tipo: 'abono', monto: 30000, saldoResultante: 102000, metodo: 'transferencia', detalle: 'Abono inicial Plan Separe (Nequi / Transf.)', daysAgo: 10, hour: 15 },
        { clientIdx: 0, tipo: 'abono', monto: 20000, saldoResultante: 82000, metodo: 'efectivo', detalle: 'Abono Plan Separe (efectivo)', daysAgo: 4, hour: 17 },
        { clientIdx: 1, tipo: 'fiado', monto: 115000, saldoResultante: 115000, metodo: 'fiado', detalle: `Plan Separe: Jean Levanta Cola Tiro Alto (Talla 10) · Compromiso: ${dateYmdFromOffset(5)}`, daysAgo: 6, hour: 11 },
        { clientIdx: 1, tipo: 'abono', monto: 50000, saldoResultante: 65000, metodo: 'transferencia', detalle: 'Abono inicial Plan Separe (Nequi / Transf.)', daysAgo: 6, hour: 11 },
        { clientIdx: 2, tipo: 'fiado', monto: 96000, saldoResultante: 96000, metodo: 'fiado', detalle: `Plan Separe: Conjunto Jogger Deportivo (Talla M) · Compromiso: ${dateYmdFromOffset(9)}`, daysAgo: 4, hour: 16 },
        { clientIdx: 2, tipo: 'abono', monto: 40000, saldoResultante: 56000, metodo: 'efectivo', detalle: 'Abono inicial Plan Separe (Efectivo)', daysAgo: 4, hour: 16 },
        { clientIdx: 3, tipo: 'fiado', monto: 118000, saldoResultante: 118000, metodo: 'fiado', detalle: `Plan Separe: Vestido Midi Floral (Talla S) · Compromiso: ${dateYmdFromOffset(12)}`, daysAgo: 2, hour: 14 },
        { clientIdx: 3, tipo: 'abono', monto: 50000, saldoResultante: 68000, metodo: 'transferencia', detalle: 'Abono inicial Plan Separe (Nequi / Transf.)', daysAgo: 2, hour: 14 },
        { clientIdx: 4, tipo: 'fiado', monto: 48000, saldoResultante: 48000, metodo: 'fiado', detalle: `Plan Separe: Pijama Algodón Ositos (Talla L) · Compromiso: ${dateYmdFromOffset(7)}`, daysAgo: 1, hour: 18 },
        { clientIdx: 4, tipo: 'abono', monto: 20000, saldoResultante: 28000, metodo: 'efectivo', detalle: 'Abono inicial Plan Separe (Efectivo)', daysAgo: 1, hour: 18 },
        { clientIdx: 5, tipo: 'fiado', monto: 58000, saldoResultante: 58000, metodo: 'fiado', detalle: 'Plan Separe: Pijama Satín 2 Piezas Corta (Talla S)', daysAgo: 9, hour: 12 },
        { clientIdx: 5, tipo: 'abono', monto: 58000, saldoResultante: 0, metodo: 'transferencia', detalle: 'Saldo cancelado por Nequi — ¡Prenda entregada!', daysAgo: 0, hour: 11 },
        { clientIdx: 6, tipo: 'fiado', monto: 45000, saldoResultante: 45000, metodo: 'fiado', detalle: 'Plan Separe: Blusa Lino Manga Corta (Talla M)', daysAgo: 7, hour: 15 },
        { clientIdx: 6, tipo: 'abono', monto: 45000, saldoResultante: 0, metodo: 'efectivo', detalle: 'Saldo cancelado en efectivo — ¡Prenda entregada!', daysAgo: 0, hour: 14 },
      ],
    };
  }

  if (vertical === 'comidas_rapidas') {
    return {
      storeName: 'Burger & Perros El Punto',
      ownerName: 'Andrés Morales',
      city: 'Cali · San Antonio',
      metaDiaria: 720000,
      receiptFooter: '¡Gracias por tu pedido! Esperamos que lo disfrutes.',
      allowCredit: false,
      saleNotes: ['Turno #04 · En local', 'Turno #07 · Para llevar', 'Turno #11 · Domicilio', 'Turno #14 · En local · Sin cebolla'],
      products: [
        // MENÚ / PLATOS PARA VENDER (tipoItem: 'plato')
        { codigo: 'CR-H01', nombre: 'Hamburguesa Artesanal Clásica', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'HAMBURGUESAS', tamano: '150g + papas', precioVenta: 18500, precioCosto: 8200, stock: 50, stockMinimo: 5 },
        { codigo: 'CR-H02', nombre: 'Hamburguesa Doble Carne Tocineta', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'HAMBURGUESAS', tamano: '300g + queso', precioVenta: 25900, precioCosto: 11800, stock: 40, stockMinimo: 5 },
        { codigo: 'CR-H03', nombre: 'Hamburguesa Pollo Crispy', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'HAMBURGUESAS', tamano: 'Pechuga apanada', precioVenta: 19900, precioCosto: 8800, stock: 35, stockMinimo: 5 },
        { codigo: 'CR-P01', nombre: 'Perro Caliente Especial', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'PERROS CALIENTES', tamano: 'Salchicha americana', precioVenta: 14500, precioCosto: 6200, stock: 50, stockMinimo: 5 },
        { codigo: 'CR-S01', nombre: 'Salchipapa Gratinada Personal', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'SALCHIPAPAS', tamano: 'Personal', precioVenta: 16500, precioCosto: 7200, stock: 45, stockMinimo: 5 },
        { codigo: 'CR-S02', nombre: 'Salchipapa Mega Para 2', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'SALCHIPAPAS', tamano: 'Para compartir', precioVenta: 32000, precioCosto: 14500, stock: 30, stockMinimo: 5 },
        { codigo: 'CR-C01', nombre: 'Combo Burger + Papas + Gaseosa', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'COMBOS', tamano: 'Combo completo', precioVenta: 23900, precioCosto: 10500, stock: 40, stockMinimo: 5 },
        { codigo: 'CR-A01', nombre: 'Arepa Rellena Mixta', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'PIZZAS Y AREPAS', tamano: 'Carne + pollo + queso', precioVenta: 15500, precioCosto: 6800, stock: 35, stockMinimo: 5 },
        { codigo: 'CR-AD1', nombre: 'Porción Papas a la Francesa', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'ADICIONES', tamano: '200g', precioVenta: 7500, precioCosto: 2900, stock: 60, stockMinimo: 5 },
        { codigo: 'CR-B01', nombre: 'Coca-Cola Original 400ml', marca: 'Coca-Cola', proveedor: 'FEMSA Coca-Cola', tipoItem: 'plato', categoria: 'BEBIDAS', tamano: '400ml', precioVenta: 4200, precioCosto: 2600, stock: 48, stockMinimo: 12 },
        { codigo: 'CR-B02', nombre: 'Limonada Natural Vaso 16oz', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'BEBIDAS', tamano: '16 oz', precioVenta: 6500, precioCosto: 2100, stock: 50, stockMinimo: 5 },
        { codigo: 'CR-M01', nombre: 'Malteada de Oreo', marca: 'La Casa', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'POSTRES Y CAFÉ', tamano: '14 oz', precioVenta: 12900, precioCosto: 5100, stock: 25, stockMinimo: 5 },

        // INSUMOS DE COCINA PARA CONTAR (tipoItem: 'insumo')
        { codigo: 'INS-CAR01', nombre: 'Carne de Res Molida Artesanal', marca: 'La Fazenda', proveedor: 'Carnes La Fazenda', tipoItem: 'insumo', categoria: 'CARNES Y PROTEÍNAS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 26500, stock: 3, stockMinimo: 6 }, // bajo -> sugerir surtir
        { codigo: 'INS-TOC01', nombre: 'Tocineta Ahumada Tajada', marca: 'Zenú', proveedor: 'Distribuidora Zenú', tipoItem: 'insumo', categoria: 'CARNES Y PROTEÍNAS', tamano: 'Paquete 500g', precioVenta: 0, precioCosto: 18900, stock: 4, stockMinimo: 4 },
        { codigo: 'INS-SAL01', nombre: 'Salchicha Americana Perro', marca: 'Zenú', proveedor: 'Distribuidora Zenú', tipoItem: 'insumo', categoria: 'CARNES Y PROTEÍNAS', tamano: 'Paquete x10 uds', precioVenta: 0, precioCosto: 16500, stock: 8, stockMinimo: 4 },
        { codigo: 'INS-QUE01', nombre: 'Queso Cheddar Tajado', marca: 'Alpina', proveedor: 'Alpina Institucional', tipoItem: 'insumo', categoria: 'LÁCTEOS Y QUESOS', tamano: 'Bloque x24 tajadas', precioVenta: 0, precioCosto: 22400, stock: 2, stockMinimo: 5 }, // bajo
        { codigo: 'INS-QUE02', nombre: 'Queso Mozzarella Rallado', marca: 'Colanta', proveedor: 'Colanta Directo', tipoItem: 'insumo', categoria: 'LÁCTEOS Y QUESOS', tamano: 'Bolsa 1kg', precioVenta: 0, precioCosto: 24800, stock: 5, stockMinimo: 3 },
        { codigo: 'INS-PAN01', nombre: 'Pan Brioche Hamburguesa', marca: 'Bimbo', proveedor: 'Bimbo Foodservice', tipoItem: 'insumo', categoria: 'PAN Y HARINAS', tamano: 'Paquete x12 uds', precioVenta: 0, precioCosto: 14200, stock: 2, stockMinimo: 5 }, // bajo
        { codigo: 'INS-PAN02', nombre: 'Pan de Perro Caliente', marca: 'Bimbo', proveedor: 'Bimbo Foodservice', tipoItem: 'insumo', categoria: 'PAN Y HARINAS', tamano: 'Paquete x12 uds', precioVenta: 0, precioCosto: 11800, stock: 6, stockMinimo: 4 },
        { codigo: 'INS-PAP01', nombre: 'Papa a la Francesa Congelada', marca: 'McCain', proveedor: 'Congelados McCain', tipoItem: 'insumo', categoria: 'PAPAS Y CONGELADOS', tamano: 'Bolsa 2.5kg', precioVenta: 0, precioCosto: 27500, stock: 3, stockMinimo: 5 }, // bajo
        { codigo: 'INS-ACE01', nombre: 'Aceite Vegetal para Freír', marca: 'Premier', proveedor: 'Team Foods', tipoItem: 'insumo', categoria: 'SALSAS Y ACEITES', tamano: 'Galón 3L', precioVenta: 0, precioCosto: 31000, stock: 4, stockMinimo: 2 },
        { codigo: 'INS-TOM01', nombre: 'Salsa de Tomate Galón', marca: 'Fruco', proveedor: 'Unilever Food', tipoItem: 'insumo', categoria: 'SALSAS Y ACEITES', tamano: 'Galón 3.8kg', precioVenta: 0, precioCosto: 28900, stock: 3, stockMinimo: 2 },
        { codigo: 'INS-VER01', nombre: 'Tomate, Cebolla y Lechuga Fresca', marca: 'Plaza Local', proveedor: 'Plaza Santa Elena', tipoItem: 'insumo', categoria: 'VERDURAS Y FRUTAS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 6500, stock: 9, stockMinimo: 4 },
        { codigo: 'INS-EMP01', nombre: 'Cajas Cartón Hamburguesa', marca: 'Darnel', proveedor: 'Empaques Darnel', tipoItem: 'insumo', categoria: 'EMPAQUES', tamano: 'Paquete x50 uds', precioVenta: 0, precioCosto: 19500, stock: 3, stockMinimo: 3 },
      ],
      clients: [
        { nombre: 'Santiago Pérez', whatsapp: '573104567890', apodoDireccion: 'Cliente frecuente · Domicilio', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Valentina Cruz', whatsapp: '573112233445', apodoDireccion: 'Pide los viernes', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Mateo Londoño', whatsapp: '573156677889', apodoDireccion: 'Calle 5 #24-18', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Paula Andrea Díaz', whatsapp: '573009988776', apodoDireccion: 'Edificio Parque Central', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Cristian Rojas', whatsapp: '573203344556', apodoDireccion: 'Combos familiares', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Mariana Castro', whatsapp: '573145566778', apodoDireccion: 'WhatsApp pedidos', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
      ],
      movs: [],
    };
  }

  if (vertical === 'restaurante') {
    return {
      storeName: 'Restaurante Sabor Criollo',
      ownerName: 'Doña Lucía Mendoza',
      city: 'Bogotá · Chapinero',
      metaDiaria: 1150000,
      receiptFooter: '¡Gracias por visitarnos! Te esperamos pronto de vuelta.',
      allowCredit: false,
      saleNotes: ['Mesa 1 · En local', 'Mesa 3 · En local', 'Mesa 5 · En local', 'Barra · En local', 'Para llevar'],
      products: [
        // CARTA / PLATOS PARA VENDER (tipoItem: 'plato')
        { codigo: 'RS-M01', nombre: 'Almuerzo Ejecutivo Corrientazo', marca: 'Cocina Criolla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'MENÚ DEL DÍA', tamano: 'Sopa + seco + jugo', precioVenta: 16000, precioCosto: 7200, stock: 60, stockMinimo: 10 },
        { codigo: 'RS-P01', nombre: 'Bandeja Paisa Completa', marca: 'Cocina Criolla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'PLATOS FUERTES', tamano: 'Plato grande', precioVenta: 34000, precioCosto: 15800, stock: 30, stockMinimo: 5 },
        { codigo: 'RS-P02', nombre: 'Churrasco a la Parrilla 300g', marca: 'Parrilla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'PARRILLA Y ASADOS', tamano: '300g + papa + ensalada', precioVenta: 38000, precioCosto: 17500, stock: 25, stockMinimo: 5 },
        { codigo: 'RS-P03', nombre: 'Pechuga a la Plancha', marca: 'Parrilla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'PARRILLA Y ASADOS', tamano: '250g + arroz + patacón', precioVenta: 26000, precioCosto: 11200, stock: 35, stockMinimo: 5 },
        { codigo: 'RS-P04', nombre: 'Mojarra Frita con Patacón', marca: 'Cocina Criolla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'PLATOS FUERTES', tamano: '500g + arroz con coco', precioVenta: 33000, precioCosto: 15200, stock: 20, stockMinimo: 4 },
        { codigo: 'RS-P05', nombre: 'Ajiaco Santafereño', marca: 'Cocina Criolla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'PLATOS FUERTES', tamano: 'Con aguacate y arroz', precioVenta: 28000, precioCosto: 12000, stock: 30, stockMinimo: 5 },
        { codigo: 'RS-E01', nombre: 'Patacones con Hogao x4', marca: 'Cocina Criolla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'ENTRADAS', tamano: 'Entrada', precioVenta: 12500, precioCosto: 4400, stock: 40, stockMinimo: 5 },
        { codigo: 'RS-E02', nombre: 'Empanadas Criollas x5', marca: 'Cocina Criolla', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'ENTRADAS', tamano: 'Con ají casero', precioVenta: 11000, precioCosto: 3900, stock: 45, stockMinimo: 5 },
        { codigo: 'RS-B01', nombre: 'Limonada de Coco', marca: 'Barra', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'BEBIDAS Y JUGOS', tamano: '16 oz', precioVenta: 11500, precioCosto: 3600, stock: 45, stockMinimo: 5 },
        { codigo: 'RS-B02', nombre: 'Jugo Natural en Agua', marca: 'Barra', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'BEBIDAS Y JUGOS', tamano: 'Mora / Lulo / Mango', precioVenta: 7500, precioCosto: 2400, stock: 50, stockMinimo: 5 },
        { codigo: 'RS-C01', nombre: 'Cerveza Club Colombia Dorada', marca: 'Club Colombia', proveedor: 'Bavaria', tipoItem: 'plato', categoria: 'CERVEZAS Y COCTELES', tamano: '330ml', precioVenta: 7000, precioCosto: 3600, stock: 60, stockMinimo: 12 },
        { codigo: 'RS-D01', nombre: 'Postre de Tres Leches', marca: 'Repostería', proveedor: 'Cocina Interna', tipoItem: 'plato', categoria: 'POSTRES', tamano: 'Porción', precioVenta: 9500, precioCosto: 3800, stock: 22, stockMinimo: 4 },

        // INSUMOS / MATERIA PRIMA DE COCINA PARA CONTAR (tipoItem: 'insumo')
        { codigo: 'INS-ARR01', nombre: 'Arroz Blanco Bulto / Kg', marca: 'Diana', proveedor: 'Distribuidora Diana', tipoItem: 'insumo', categoria: 'ARROZ Y GRANOS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 4400, stock: 12, stockMinimo: 15 }, // bajo
        { codigo: 'INS-FRI01', nombre: 'Fríjol Bola Roja', marca: 'Diana', proveedor: 'Distribuidora Diana', tipoItem: 'insumo', categoria: 'ARROZ Y GRANOS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 10800, stock: 8, stockMinimo: 5 },
        { codigo: 'INS-CHU01', nombre: 'Carne de Res para Churrasco', marca: 'La Fazenda', proveedor: 'Carnes La Fazenda', tipoItem: 'insumo', categoria: 'CARNES Y PESCADOS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 34500, stock: 3, stockMinimo: 6 }, // bajo
        { codigo: 'INS-POL01', nombre: 'Pechuga de Pollo Fresca', marca: 'Mac Pollo', proveedor: 'Avícola Mac Pollo', tipoItem: 'insumo', categoria: 'CARNES Y PESCADOS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 17900, stock: 4, stockMinimo: 7 }, // bajo
        { codigo: 'INS-MOJ01', nombre: 'Mojarra Roja Fresca 500g', marca: 'Del Pacífico', proveedor: 'Pescadería Paloquemao', tipoItem: 'insumo', categoria: 'CARNES Y PESCADOS', tamano: 'Unidades (uds)', precioVenta: 0, precioCosto: 11200, stock: 6, stockMinimo: 10 }, // bajo
        { codigo: 'INS-QCA01', nombre: 'Queso Campesino Fresco', marca: 'Colanta', proveedor: 'Colanta Directo', tipoItem: 'insumo', categoria: 'LÁCTEOS Y QUESOS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 21500, stock: 4, stockMinimo: 3 },
        { codigo: 'INS-LEC01', nombre: 'Leche Entera Bolsa 1L', marca: 'Alquería', proveedor: 'Alquería Directo', tipoItem: 'insumo', categoria: 'LÁCTEOS Y QUESOS', tamano: 'Litros (L)', precioVenta: 0, precioCosto: 3800, stock: 10, stockMinimo: 6 },
        { codigo: 'INS-PAP02', nombre: 'Papa Criolla y Sabanera', marca: 'Plaza Local', proveedor: 'Plaza Paloquemao', tipoItem: 'insumo', categoria: 'VERDURAS Y FRUTAS', tamano: 'Kilogramos (kg)', precioVenta: 0, precioCosto: 4200, stock: 18, stockMinimo: 10 },
        { codigo: 'INS-AGU01', nombre: 'Aguacate Hass Maduro', marca: 'Plaza Local', proveedor: 'Plaza Paloquemao', tipoItem: 'insumo', categoria: 'VERDURAS Y FRUTAS', tamano: 'Unidades (uds)', precioVenta: 0, precioCosto: 2800, stock: 7, stockMinimo: 12 }, // bajo
        { codigo: 'INS-PLA01', nombre: 'Plátano Verde y Maduro', marca: 'Plaza Local', proveedor: 'Plaza Paloquemao', tipoItem: 'insumo', categoria: 'VERDURAS Y FRUTAS', tamano: 'Unidades (uds)', precioVenta: 0, precioCosto: 1900, stock: 20, stockMinimo: 10 },
        { codigo: 'INS-ACE02', nombre: 'Aceite Vegetal Cocina', marca: 'Gourmet', proveedor: 'Team Foods', tipoItem: 'insumo', categoria: 'ACEITES Y CONDIMENTOS', tamano: 'Galón 3L', precioVenta: 0, precioCosto: 33500, stock: 5, stockMinimo: 3 },
        { codigo: 'INS-CER01', nombre: 'Cerveza Club Colombia Canasta x30', marca: 'Club Colombia', proveedor: 'Bavaria', tipoItem: 'insumo', categoria: 'BEBIDAS Y LICORES', tamano: 'Canastas x30', precioVenta: 0, precioCosto: 96000, stock: 2, stockMinimo: 3 },
      ],
      clients: [
        { nombre: 'Dr. Roberto Sánchez', whatsapp: '573104567890', apodoDireccion: 'Almuerzos entre semana', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Marcela Quintero', whatsapp: '573112233445', apodoDireccion: 'Reserva domingos familia', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Felipe Gutiérrez', whatsapp: '573156677889', apodoDireccion: 'Oficina Calle 67', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Diana Patricia Mora', whatsapp: '573009988776', apodoDireccion: 'Cliente frecuente', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
        { nombre: 'Germán Velásquez', whatsapp: '573203344556', apodoDireccion: 'Mesa VIP fines de semana', limiteFiado: 0, saldoDeuda: 0, ultimoFiadoAt: '', ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
      ],
      movs: [],
    };
  }

  // Default: 'tienda' (Tienda de Barrio / Minimercado)
  return {
    storeName: 'Tienda La Esquina',
    ownerName: 'Don Fabián',
    city: 'Bogotá · Barrio Modelo',
    metaDiaria: 550000,
    receiptFooter: '¡Gracias por apoyar tu tienda de barrio!',
    allowCredit: true,
    products: [
      { codigo: 'D-ARR01', nombre: 'Arroz Blanco Diana 500g', marca: 'Diana', proveedor: 'Distribuidora Diana', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '500g', precioVenta: 2800, precioCosto: 2150, stock: 26, stockMinimo: 8 },
      { codigo: 'D-ARR02', nombre: 'Arroz Roa Fortificado 1kg', marca: 'Roa', proveedor: 'Molinos Roa', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '1kg', precioVenta: 5400, precioCosto: 4250, stock: 14, stockMinimo: 6 },
      { codigo: 'D-ACE01', nombre: 'Aceite Premier Vegetal 1L', marca: 'Premier', proveedor: 'Team Foods', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '1000ml', precioVenta: 11800, precioCosto: 9200, stock: 2, stockMinimo: 5 },
      { codigo: 'D-ACE02', nombre: 'Aceite Gourmet Girasol 1L', marca: 'Gourmet', proveedor: 'Team Foods', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '1000ml', precioVenta: 15900, precioCosto: 12600, stock: 7, stockMinimo: 3 },
      { codigo: 'D-ATU01', nombre: 'Atún Van Camps en Aceite 160g', marca: 'Van Camps', proveedor: 'Distribuidora Central', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '160g', precioVenta: 7200, precioCosto: 5500, stock: 3, stockMinimo: 6 },
      { codigo: 'D-PAS01', nombre: 'Pasta Doria Espagueti 250g', marca: 'Doria', proveedor: 'Grupo Nutresa', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '250g', precioVenta: 2600, precioCosto: 1950, stock: 19, stockMinimo: 6 },
      { codigo: 'D-FRI01', nombre: 'Fríjol Bola Roja Diana 500g', marca: 'Diana', proveedor: 'Distribuidora Diana', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '500g', precioVenta: 6400, precioCosto: 4950, stock: 11, stockMinimo: 4 },
      { codigo: 'D-LEN01', nombre: 'Lenteja Diana 500g', marca: 'Diana', proveedor: 'Distribuidora Diana', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '500g', precioVenta: 4200, precioCosto: 3200, stock: 13, stockMinimo: 4 },
      { codigo: 'D-HAR01', nombre: 'Harina P.A.N. Amarilla 1kg', marca: 'P.A.N.', proveedor: 'Alimentos Polar', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '1kg', precioVenta: 5200, precioCosto: 4050, stock: 15, stockMinimo: 5 },
      { codigo: 'D-SAL01', nombre: 'Salsa de Tomate Fruco 200g', marca: 'Fruco', proveedor: 'Unilever', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '200g', precioVenta: 4500, precioCosto: 3400, stock: 9, stockMinimo: 3 },
      { codigo: 'D-HUE01', nombre: 'Huevos AAA Cubeta x30', marca: 'Santa Reyes', proveedor: 'Avícola Santa Reyes', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '30 uds', precioVenta: 16500, precioCosto: 13300, stock: 8, stockMinimo: 4 },
      { codigo: 'D-HUE02', nombre: 'Huevos AA Docena x12', marca: 'Santa Reyes', proveedor: 'Avícola Santa Reyes', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '12 uds', precioVenta: 7200, precioCosto: 5700, stock: 14, stockMinimo: 5 },
      { codigo: 'D-LEC01', nombre: 'Leche Entera Colanta 1L', marca: 'Colanta', proveedor: 'Colanta Directo', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '1L', precioVenta: 4400, precioCosto: 3450, stock: 16, stockMinimo: 6 },
      { codigo: 'D-LEC02', nombre: 'Leche Deslactosada Alquería 1L', marca: 'Alquería', proveedor: 'Alquería Directo', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '1L', precioVenta: 4900, precioCosto: 3900, stock: 3, stockMinimo: 6 },
      { codigo: 'D-PAN01', nombre: 'Pan Tajado Bimbo Blanco 450g', marca: 'Bimbo', proveedor: 'Bimbo Colombia', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '450g', precioVenta: 6800, precioCosto: 5300, stock: 10, stockMinimo: 4 },
      { codigo: 'D-ARE01', nombre: 'Arepas Blancas Doña Paisa x5', marca: 'Doña Paisa', proveedor: 'Distribuidora Central', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '5 uds', precioVenta: 4200, precioCosto: 3100, stock: 12, stockMinimo: 4 },
      { codigo: 'D-CAF01', nombre: 'Café Sello Rojo Molido 250g', marca: 'Sello Rojo', proveedor: 'Grupo Nutresa', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '250g', precioVenta: 8900, precioCosto: 7000, stock: 9, stockMinimo: 3 },
      { codigo: 'D-CHO01', nombre: 'Chocolate Sol Tradicional 250g', marca: 'Sol', proveedor: 'Casa Luker', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '250g', precioVenta: 6900, precioCosto: 5300, stock: 11, stockMinimo: 4 },
      { codigo: 'D-QUE01', nombre: 'Queso Campesino Colanta 250g', marca: 'Colanta', proveedor: 'Colanta Directo', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '250g', precioVenta: 7500, precioCosto: 5800, stock: 2, stockMinimo: 5 },
      { codigo: 'D-COC01', nombre: 'Coca-Cola Original 1.5L', marca: 'Coca-Cola', proveedor: 'FEMSA Coca-Cola', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '1.5L', precioVenta: 5800, precioCosto: 4300, stock: 18, stockMinimo: 6 },
      { codigo: 'D-POS01', nombre: 'Gaseosa Postobón Manzana 1.5L', marca: 'Postobón', proveedor: 'Postobón S.A.', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '1.5L', precioVenta: 4800, precioCosto: 3500, stock: 14, stockMinimo: 6 },
      { codigo: 'D-CER01', nombre: 'Cerveza Poker Lata 330ml', marca: 'Bavaria', proveedor: 'Bavaria', tipoItem: 'producto', categoria: 'DESAYUNO', tamano: '330ml', precioVenta: 3400, precioCosto: 2550, stock: 36, stockMinimo: 12 },
      { codigo: 'D-PAP01', nombre: 'Papas Margarita Pollo 105g', marca: 'Margarita', proveedor: 'PepsiCo Colombia', tipoItem: 'producto', categoria: 'ABARROTES', tamano: '105g', precioVenta: 4200, precioCosto: 3100, stock: 2, stockMinimo: 6 },
      { codigo: 'D-PAP02', nombre: 'Papel Higiénico Familia x4', marca: 'Familia', proveedor: 'Grupo Familia', tipoItem: 'producto', categoria: 'LINEA HIGIENICA', tamano: '4 rollos', precioVenta: 7800, precioCosto: 5900, stock: 10, stockMinimo: 4 },
      { codigo: 'D-FAB01', nombre: 'Detergente Fab Limón 1kg', marca: 'Fab', proveedor: 'Unilever', tipoItem: 'producto', categoria: 'LINEA HOGAR', tamano: '1kg', precioVenta: 11500, precioCosto: 8800, stock: 2, stockMinimo: 4 },
      { codigo: 'D-SHA01', nombre: 'Shampoo Savital Sábila 510ml', marca: 'Savital', proveedor: 'Unilever', tipoItem: 'producto', categoria: 'ASEO PERSONAL', tamano: '510ml', precioVenta: 14900, precioCosto: 11200, stock: 9, stockMinimo: 3 },
    ],
    clients: [
      { nombre: 'Doña Marta Rodríguez', whatsapp: '573104567890', apodoDireccion: 'Casa esquina verde · Calle 14', limiteFiado: 120000, saldoDeuda: 64200, ultimoFiadoAt: isoDaysAgo(11, 10, 15), ultimoAbonoAt: isoDaysAgo(13, 17, 10), ultimoCobroWhatsappAt: '' },
      { nombre: 'Carlos Julio Mendoza', whatsapp: '573112233445', apodoDireccion: 'Taller de motos media cuadra', limiteFiado: 100000, saldoDeuda: 48600, ultimoFiadoAt: isoDaysAgo(10, 19, 30), ultimoAbonoAt: isoDaysAgo(8, 11, 0), ultimoCobroWhatsappAt: '' },
      { nombre: 'Sra. Lucía Benítez', whatsapp: '573156677889', apodoDireccion: 'Apto 202 frente al parque', limiteFiado: 150000, saldoDeuda: 41800, ultimoFiadoAt: isoDaysAgo(9, 13, 45), ultimoAbonoAt: isoDaysAgo(10, 19, 0), ultimoCobroWhatsappAt: '' },
      { nombre: 'Luis Fernando Gómez', whatsapp: '573009988776', apodoDireccion: 'Casa reja café', limiteFiado: 100000, saldoDeuda: 29400, ultimoFiadoAt: isoDaysAgo(5, 17, 20), ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
      { nombre: 'Doña Gloria Castro', whatsapp: '573203344556', apodoDireccion: 'Segundo piso peluquería', limiteFiado: 80000, saldoDeuda: 24500, ultimoFiadoAt: isoDaysAgo(4, 16, 10), ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
      { nombre: 'Sandra Milena Díaz', whatsapp: '573128899001', apodoDireccion: 'Calle 15 #8-22', limiteFiado: 120000, saldoDeuda: 18900, ultimoFiadoAt: isoDaysAgo(2, 11, 40), ultimoAbonoAt: '', ultimoCobroWhatsappAt: '' },
      { nombre: 'Don Jorge Quintero', whatsapp: '573187766554', apodoDireccion: 'Vigilante conjunto El Roble', limiteFiado: 100000, saldoDeuda: 15100, ultimoFiadoAt: isoDaysAgo(0, 9, 15), ultimoAbonoAt: isoDaysAgo(3, 18, 0), ultimoCobroWhatsappAt: '' },
      { nombre: 'Doña Rosa Herrera', whatsapp: '573145566778', apodoDireccion: 'Panadería de la cuadra', limiteFiado: 90000, saldoDeuda: 0, ultimoFiadoAt: isoDaysAgo(6, 13, 0), ultimoAbonoAt: isoDaysAgo(0, 11, 20), ultimoCobroWhatsappAt: '' },
    ],
    movs: [
      { clientIdx: 0, tipo: 'fiado', monto: 42000, saldoResultante: 42000, metodo: 'fiado', detalle: '2x Huevos AAA Cubeta, 3x Arroz Diana, 1x Leche Colanta', daysAgo: 14, hour: 9 },
      { clientIdx: 0, tipo: 'abono', monto: 15000, saldoResultante: 27000, metodo: 'efectivo', detalle: 'Abono recibido (efectivo)', daysAgo: 13, hour: 17 },
      { clientIdx: 0, tipo: 'fiado', monto: 37200, saldoResultante: 64200, metodo: 'fiado', detalle: '1x Aceite Premier, 2x Atún Van Camps, 2x Pan Bimbo', daysAgo: 11, hour: 10 },
      { clientIdx: 1, tipo: 'fiado', monto: 63600, saldoResultante: 63600, metodo: 'fiado', detalle: '8x Cerveza Poker, 2x Coca-Cola 1.5L, 2x Papas Margarita', daysAgo: 12, hour: 19 },
      { clientIdx: 1, tipo: 'abono', monto: 15000, saldoResultante: 48600, metodo: 'transferencia', detalle: 'Abono recibido por Nequi', daysAgo: 8, hour: 11 },
      { clientIdx: 2, tipo: 'fiado', monto: 56800, saldoResultante: 56800, metodo: 'fiado', detalle: 'Mercado semanal: Arroz Roa, Fríjol, Aceite Gourmet, Huevos', daysAgo: 11, hour: 13 },
      { clientIdx: 2, tipo: 'abono', monto: 15000, saldoResultante: 41800, metodo: 'efectivo', detalle: 'Abono recibido en tienda', daysAgo: 10, hour: 19 },
      { clientIdx: 3, tipo: 'fiado', monto: 29400, saldoResultante: 29400, metodo: 'fiado', detalle: '1x Detergente Fab, 1x Papel Familia, 2x Leche Alquería', daysAgo: 5, hour: 17 },
      { clientIdx: 4, tipo: 'fiado', monto: 24500, saldoResultante: 24500, metodo: 'fiado', detalle: '1x Aceite Premier, 2x Café Sello Rojo 250g', daysAgo: 4, hour: 16 },
      { clientIdx: 5, tipo: 'fiado', monto: 18900, saldoResultante: 18900, metodo: 'fiado', detalle: '1x Queso Campesino, 1x Chocolate Sol, 1x Pan Bimbo', daysAgo: 2, hour: 11 },
      { clientIdx: 6, tipo: 'fiado', monto: 15100, saldoResultante: 15100, metodo: 'fiado', detalle: '1x Café Sello Rojo, 1x Atún Van Camps', daysAgo: 0, hour: 9 },
      { clientIdx: 7, tipo: 'fiado', monto: 28000, saldoResultante: 28000, metodo: 'fiado', detalle: 'Leche, huevos y harinas', daysAgo: 6, hour: 13 },
      { clientIdx: 7, tipo: 'abono', monto: 28000, saldoResultante: 0, metodo: 'transferencia', detalle: 'Abono total por Nequi — ¡Cuenta al día!', daysAgo: 0, hour: 11 },
    ],
  };
}

async function commitInChunks<T>(
  items: T[],
  chunkSize: number,
  applyOp: (batch: ReturnType<typeof writeBatch>, item: T) => void,
  maxConcurrency = 5
): Promise<void> {
  if (items.length === 0) return;
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  for (let i = 0; i < chunks.length; i += maxConcurrency) {
    const wave = chunks.slice(i, i + maxConcurrency);
    await Promise.all(
      wave.map((slice) => {
        const batch = writeBatch(db);
        for (const item of slice) {
          applyOp(batch, item);
        }
        return batch.commit();
      })
    );
  }
}

export async function clearAdminDemoStore(uid: string): Promise<void> {
  const collections = [
    'inventario',
    'clientes',
    'ventas',
    'movimientos_cartera',
    'cierres_caja',
  ] as const;
  try {
    const snaps = await Promise.all(
      collections.map((colName) =>
        getDocs(query(collection(db, colName), where('ownerId', '==', uid)))
      )
    );
    const allRefs: DocumentReference[] = [];
    for (const snap of snaps) {
      for (const d of snap.docs) {
        allRefs.push(d.ref);
      }
    }
    // Delete up to 400 docs per batch in parallel (~40x faster than sequential deleteDoc)
    await commitInChunks(allRefs, 400, (batch, ref) => {
      batch.delete(ref);
    });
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
  const spec = buildVerticalSpec(vertical);

  // Pre-create document refs for inventory & clients
  const invRefs = spec.products.map((p) => ({
    ref: doc(collection(db, 'inventario')),
    ...p,
    ventasTotales: 0,
  }));

  // Only sellable items (not raw kitchen 'insumo') appear in sales!
  const sellableRefs = invRefs.filter((item) => item.tipoItem !== 'insumo');

  const clientRefs = spec.clients.map((c) => ({
    ref: doc(collection(db, 'clientes')),
    ...c,
  }));

  const basketTemplates: { hour: number; items: [number, number][] }[] = [
    { hour: 9, items: [[0, 1], [1, 1]] },
    { hour: 11, items: [[2, 1], [4, 2]] },
    { hour: 13, items: [[0, 2], [3, 1], [9, 1]] },
    { hour: 15, items: [[5, 1], [6, 1]] },
    { hour: 17, items: [[1, 1], [7, 1], [10, 1]] },
    { hour: 19, items: [[0, 1], [8, 2], [11, 1]] },
    { hour: 20, items: [[2, 1], [3, 1], [10, 2]] },
  ];

  interface BuiltSale {
    ref: ReturnType<typeof doc>;
    daysAgo: number;
    hour: number;
    minute: number;
    metodoPago: MetodoPago;
    clientIdx: number | null;
    items: VentaItem[];
    total: number;
    utilidadEstimada: number;
    nota: string;
  }

  const builtSales: BuiltSale[] = [];

  for (let daysAgo = 14; daysAgo >= 0; daysAgo--) {
    const isWeekend = (14 - daysAgo) % 7 >= 5;
    const isToday = daysAgo === 0;
    const countForDay = isToday ? 5 : isWeekend ? 7 : 6;
    const offset = (daysAgo * 3) % basketTemplates.length;

    for (let t = 0; t < countForDay; t++) {
      const tpl = basketTemplates[(offset + t) % basketTemplates.length];
      const items: VentaItem[] = [];
      let total = 0;
      let utilidadEstimada = 0;

      for (const [rawIdx, qty] of tpl.items) {
        const prod = sellableRefs[(rawIdx + daysAgo) % sellableRefs.length];
        const qtyScale = vertical === 'moda' ? 1 : qty;
        const sub = prod.precioVenta * qtyScale;
        const util = Math.max(0, (prod.precioVenta - prod.precioCosto) * qtyScale);
        total += sub;
        utilidadEstimada += util;
        prod.ventasTotales += qtyScale;

        const labelNombre =
          vertical === 'moda' && prod.tamano && !prod.nombre.includes(prod.tamano)
            ? `${prod.nombre} (${prod.tamano})`
            : prod.nombre;

        items.push({
          codigo: prod.codigo,
          nombre: labelNombre,
          marca: prod.marca,
          proveedor: prod.proveedor,
          ...(prod.talla ? { talla: prod.talla } : {}),
          cantidad: qtyScale,
          precioUnitario: prod.precioVenta,
          costoUnitario: prod.precioCosto,
          subtotal: sub,
          inventarioId: prod.ref.id,
        });
      }

      let metodoPago: MetodoPago = 'efectivo';
      let clientIdx: number | null = null;
      const mod = (daysAgo * 7 + t) % 10;
      if (mod === 2 || mod === 5 || mod === 9) {
        metodoPago = 'transferencia';
        clientIdx = (daysAgo + t) % clientRefs.length;
      } else if (spec.allowCredit && mod === 4) {
        metodoPago = 'fiado';
        clientIdx = (daysAgo + t) % Math.max(1, clientRefs.length - 1);
      } else if (mod === 0 || mod === 7) {
        clientIdx = (daysAgo + t) % clientRefs.length;
      }

      if (spec.allowCredit && isToday && t === 1) {
        metodoPago = 'fiado';
        clientIdx = 0;
      }

      const saleNote = spec.saleNotes
        ? spec.saleNotes[(daysAgo + t) % spec.saleNotes.length]
        : vertical === 'moda' && metodoPago === 'fiado'
        ? 'Plan Separe · Abono registrado'
        : '';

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
        nota: saleNote,
      });
    }
  }

  try {
    // Phase 1: Commit store config, inventory, and clients first (0 cross-doc rule lookups)
    const baseBatch = writeBatch(db);

    baseBatch.set(doc(db, 'tiendas', uid), {
      ownerId: uid,
      rubro: vertical,
      nombreNegocio: spec.storeName,
      nombrePropietario: spec.ownerName,
      whatsappTienda: '573132739519',
      whatsappDueno: '573132739519',
      pinDueno: '',
      cajeros: [
        { id: 'caj-1', nombre: 'María (Turno Mañana)', activo: true },
        { id: 'caj-2', nombre: 'Jhon (Turno Tarde)', activo: true },
      ],
      ciudad: spec.city,
      metaDiaria: spec.metaDiaria,
      mensajePieRecibo: spec.receiptFooter,
      updatedAt: now,
    });

    for (const p of invRefs) {
      baseBatch.set(p.ref, {
        ownerId: uid,
        codigo: p.codigo,
        nombre: p.nombre,
        marca: p.marca,
        proveedor: p.proveedor,
        tipoItem: p.tipoItem,
        ...(p.talla ? { talla: p.talla } : {}),
        ...(p.color ? { color: p.color } : {}),
        categoria: p.categoria,
        tamano: p.tamano,
        precioVenta: p.precioVenta,
        precioCosto: p.precioCosto,
        stock: p.stock,
        stockMinimo: p.stockMinimo,
        ventasTotales: p.ventasTotales,
        updatedAt: now,
      });
    }

    for (const c of clientRefs) {
      baseBatch.set(c.ref, {
        ownerId: uid,
        nombre: c.nombre,
        whatsapp: c.whatsapp,
        apodoDireccion: c.apodoDireccion,
        limiteFiado: c.limiteFiado,
        saldoDeuda: c.saldoDeuda,
        ultimoFiadoAt: c.ultimoFiadoAt,
        ultimoAbonoAt: c.ultimoAbonoAt,
        ultimoCobroWhatsappAt: c.ultimoCobroWhatsappAt,
        aceptaPromos: true,
        ...(c.separeProducto ? { separeProducto: c.separeProducto } : {}),
        ...(typeof c.separeTotal === 'number' ? { separeTotal: c.separeTotal } : {}),
        ...(typeof c.separeAbonado === 'number' ? { separeAbonado: c.separeAbonado } : {}),
        ...(c.separeFechaCompromiso ? { separeFechaCompromiso: c.separeFechaCompromiso } : {}),
        updatedAt: now,
      });
    }

    await baseBatch.commit();

    // Phase 2: Commit sales + credit/separe movements in small parallel batches
    // so Firestore security-rules lookup limit (20 existsAfter/getAfter per batch) is never exceeded.
    type PendingWrite = { ref: DocumentReference; data: Record<string, unknown> };
    const dependentWrites: PendingWrite[] = [];

    for (let idx = 0; idx < builtSales.length; idx++) {
      const s = builtSales[idx];
      const cli = s.clientIdx !== null ? clientRefs[s.clientIdx] : null;
      const isAfternoonShift = s.hour >= 14;
      const opNombre =
        idx % 5 === 0
          ? spec.ownerName
          : isAfternoonShift
          ? 'Jhon (Turno Tarde)'
          : 'María (Turno Mañana)';
      const opRol = idx % 5 === 0 ? 'dueno' : 'cajero';

      dependentWrites.push({
        ref: s.ref,
        data: {
          ownerId: uid,
          items: s.items,
          total: s.total,
          utilidadEstimada: s.utilidadEstimada,
          metodoPago: s.metodoPago,
          clienteId: cli ? cli.ref.id : '',
          clienteNombre: cli ? cli.nombre : 'Cliente mostrador',
          clienteWhatsapp: cli ? cli.whatsapp : '',
          whatsappEnviado: Boolean(cli),
          nota: s.nota,
          operadorNombre: opNombre,
          operadorRol: opRol,
          createdAt: isoDaysAgo(s.daysAgo, s.hour, s.minute),
        },
      });
    }

    for (const m of spec.movs) {
      const cli = clientRefs[m.clientIdx];
      if (!cli) continue;
      dependentWrites.push({
        ref: doc(collection(db, 'movimientos_cartera')),
        data: {
          ownerId: uid,
          clienteId: cli.ref.id,
          clienteNombre: cli.nombre,
          clienteWhatsapp: cli.whatsapp,
          tipo: m.tipo,
          monto: m.monto,
          saldoResultante: m.saldoResultante,
          metodo: m.metodo,
          detalle: m.detalle,
          ventaId: '',
          operadorNombre: spec.ownerName,
          operadorRol: 'dueno',
          createdAt: isoDaysAgo(m.daysAgo, m.hour, 15),
        },
      });
    }

    // Max 4 docs per batch keeps security-rule getAfter/existsAfter calls strictly <= 16 (< 20 limit)
    await commitInChunks(dependentWrites, 4, (batch, w) => {
      batch.set(w.ref, w.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'demo_seed');
  }
}
