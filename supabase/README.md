# Base de datos (Supabase)

Las migraciones de `migrations/` son la referencia de tablas, reglas de acceso y funciones.

| Archivo | Qué hace | Proyecto actual | Proyecto nuevo |
|---|---|---|---|
| `…000100_esquema_inicial.sql` | Esquema que ya estaba en producción | **No ejecutar** | 1.º |
| `…000200_pedidos_en_servidor.sql` | Precios, límite de pedidos y platos servidos en el servidor | 1.º | 2.º |
| `…000300_cerrar_via_antigua.sql` | Impide escribir pedidos a mano | 3.º | 3.º |
| `…000400_mesas_que_existen.sql` | Solo admite las mesas que tiene cada restaurante | 4.º | 4.º |
| `…000500_codigo_en_los_qr.sql` | Código secreto en el QR de cada mesa | 5.º | 5.º |
| `20261223000100_opciones_y_avisos.sql` | Opciones de plato y avisos al personal | 6.º | 6.º |

## Actualizar el proyecto actual (en este orden, fuera del horario de servicio)

1. Supabase › SQL Editor: ejecutar `…000200…`. La carta publicada sigue funcionando.
2. Publicar la carta nueva (`git push`) y comprobar que un pedido llega a cocina.
3. Supabase › SQL Editor: ejecutar `…000300…`.
4. Supabase › SQL Editor: ejecutar `…000400…` (antes o después de publicar, da igual).

5. Supabase › SQL Editor: ejecutar `…000500…` **antes** de publicar la carta que imprime los QR con código.
   Después, imprimir los QR (pantalla «Mesas»), ponerlos y activar «Pedir solo escaneando el QR» en el panel.

6. Supabase › SQL Editor: ejecutar `20261223000100_opciones_y_avisos.sql` **antes** de publicar la carta con opciones y avisos.

Los pasos 1 a 5 se hicieron el 22/12/2026 y el 6, el 23/12/2026. No repetir ninguno suelto: si se repite la 2 o la 4, hay que repetir
después la 5 y la 6 (quedarían dos versiones de `crear_pedido` y no se podría pedir); si se repite la 5, la 6.

Si se publica la carta antes del paso 1, no se podrá pedir hasta ejecutarlo.
Recarga la pantalla de cocina después del paso 2.

En un proyecto nuevo, añade después tu email a la tabla `admins` y cambia `config.js`.

## Idiomas de la carta

No necesitan migración: usan la columna `i18n` de `secciones` y `platos`, y `ajustes.i18n` del restaurante.
Los textos fijos están en `idiomas.js`. Las traducciones de la demo, en `traducciones/brasa-y-sal.json`:
se cargan desde el panel, en Idiomas › Pegar traducciones.

## Pruebas

`npm test` aplica estas migraciones en un Postgres local; nunca toca la base de datos real.
Los cambios futuros van en un archivo nuevo de `migrations/`, sin editar los ya ejecutados.
