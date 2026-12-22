# Base de datos (Supabase)

Las migraciones de `migrations/` son la referencia de tablas, reglas de acceso y funciones.

| Archivo | Qué hace | Proyecto actual | Proyecto nuevo |
|---|---|---|---|
| `…000100_esquema_inicial.sql` | Esquema que ya estaba en producción | **No ejecutar** | 1.º |
| `…000200_pedidos_en_servidor.sql` | Precios, límite de pedidos y platos servidos en el servidor | 1.º | 2.º |
| `…000300_cerrar_via_antigua.sql` | Impide escribir pedidos a mano | 3.º | 3.º |
| `…000400_mesas_que_existen.sql` | Solo admite las mesas que tiene cada restaurante | 4.º | 4.º |

## Actualizar el proyecto actual (en este orden, fuera del horario de servicio)

1. Supabase › SQL Editor: ejecutar `…000200…`. La carta publicada sigue funcionando.
2. Publicar la carta nueva (`git push`) y comprobar que un pedido llega a cocina.
3. Supabase › SQL Editor: ejecutar `…000300…`.
4. Supabase › SQL Editor: ejecutar `…000400…` (antes o después de publicar, da igual).

Los pasos 1 a 3 se hicieron el 22/12/2026. Si se repite la migración 2, hay que repetir después la 4.

Si se publica la carta antes del paso 1, no se podrá pedir hasta ejecutarlo.
Recarga la pantalla de cocina después del paso 2.

En un proyecto nuevo, añade después tu email a la tabla `admins` y cambia `config.js`.

## Pruebas

`npm test` aplica estas migraciones en un Postgres local; nunca toca la base de datos real.
Los cambios futuros van en un archivo nuevo de `migrations/`, sin editar los ya ejecutados.
