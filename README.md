# Familia Rodríguez Chávez

Portal personal de la familia. La pantalla de inicio es oscura, muestra cada día un versículo bíblico sobre las finanzas en la Nueva Traducción Viviente (NTV) y el menú abre **Control de Gastos**, una libreta para anotar ingresos, escanear facturas y ver en qué se va el mes. **Crear lista del supermercado** abre la lista de la compra, con los productos de siempre y el cotejo en vivo. **Comparacion SM** abre la comparación de supermercados del Distrito Nacional. Adentro el título es Comparacion de supermercados, y los precios se actualizan cada semana. **Consultar Versiones Biblicas** abre Consultar Biblia, con el índice de libros, la búsqueda y el texto de Bible Gateway. **Planificación de metas anual** abre las metas de Sonia y de Luis, con fecha, responsable y estatus. **Plan de Vuelos** abre la búsqueda de vuelos reales: origen, destino, fecha, pasajeros y compra de vista.

## Cómo usarlo

1. Abre el portal y entra por el botón de tres líneas, al lado del título: **Portales → Control de Gastos**. Ese mismo menú, fuera de la libreta, abre **Comparacion SM**.
2. En cada teléfono escribe los dos nombres y **la misma frase familiar**.
3. Anota el ingreso a mano.
4. Para un gasto, pulsa **Escanear factura**, toma la foto y confirma el monto. También puedes anotarlo sin foto.
5. En **Registros**, **Modificar** abre el movimiento y **Eliminar** lo borra después de confirmar.
6. El tablero muestra el disponible y el gasto por Combustible, Comida, Transporte, Compras, Mesada, Préstamo, Propina, Regalo, Ofrendas y las demás categorías. Si un registro quedó mal clasificado, **Modificar** permite cambiar la categoría y el gráfico se ajusta.
7. **Este mes** mira un mes. **Todo el año** suma enero a diciembre. Cambiar de mes no borra los registros.
8. **Analisis** abre la lectura de la casa: tasa de ahorro, ritmo del año, esencial contra discrecional y dónde apretar.
9. **Crear lista del supermercado** carga huevos, avena, mantequilla, leche, mayonesa, tomates, zanahoria, cilantro, repollo, suavizante de bebé, papel higiénico, carne molida de res 95/5, pimientos, plátanos y yuca. También se puede agregar otro artículo. Quien va al súper marca lo comprado, y el otro teléfono lo ve en vivo.
10. **Comparacion SM** muestra la canasta y, en Precio por producto, leche, huevos, carne de res molida, pechuga de pollo, mantequilla Sosúa, manzana, bananas y tomates en La Sirena, Nacional, Jumbo, Olé, Plaza Lama y Bravo. Esa lista se actualiza cada semana.
11. **Planificación de metas anual** anota cada tarea con fecha, para quién es y si está pendiente o realizada. Debajo de Tiempo juntos está el bloque Iglesia, con la asistencia de martes y domingos. Los bloques se pueden cambiar o agregar, por ejemplo Ejercicio.
12. **Plan de Vuelos** busca vuelos reales de origen a destino. Se elige origen, destino, fecha y pasajeros, se marca un vuelo y se pulsa Comprar. La reserva es de demostración y no cobra.

La foto se queda en el teléfono que la tomó. El registro sí se comparte en vivo entre los dos celulares cuando ambos usan la misma frase.

## Abrirlo en este computador

Sirve la carpeta por HTTP. La cámara del navegador solo funciona en `localhost` o en HTTPS.

```bash
npm install
npm start
```

Luego abre `http://127.0.0.1:8877/`. La libreta compartida vive en el servidor de la app, no en un servicio público.

En Windows también puedes usar `servir.ps1`.

## Publicarlo

La app se publica con su propio servidor y su base de datos, para que los dos teléfonos vean los mismos registros.
