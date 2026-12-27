# APPTIENDO

Plataforma ágil de punto de venta (POS), inventario automático, cartera de fiados y seguimiento por WhatsApp diseñada para tenderos de barrio en Colombia.

## Características principales

- **Venta Rápida (POS):** búsqueda instantánea en el inventario propio y en el catálogo maestro precargado de **20,250 productos colombianos** (`data/catalogo_maestro.json`), con cobro en **Efectivo**, **Transferencia / Nequi** o **Fiado** y descuento automático de inventario.
- **Comprobantes y Cobros por WhatsApp:** con solo ingresar el número de WhatsApp del cliente (`+57`), autocompleta su perfil y saldo, genera el recibo detallado de venta o abono y ofrece recordatorios de cartera en 3 tonos (amable, con detalle o formal).
- **Gestión de Cartera y Fiados:** control de clientes con saldo pendiente, alertas de mora (+7 días), cupo de fiado, abonos parciales o totales e historial completo de movimientos.
- **Inventario Inteligente:** alertas de stock bajo, reposición rápida (`+1`, `+6`, `+12`), cálculo de margen y activación en un clic desde los 20,250 artículos del catálogo maestro.
- **Indicadores para el Tendero:** ventas por período (hoy, 7 días, 30 días), meta diaria, ganancia estimada, ticket promedio, distribución por medio de pago y top productos más vendidos.

## Desarrollo local

```bash
bun install
npm run build
npm start
```

La aplicación queda disponible en `http://localhost:8080`.
