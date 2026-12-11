# Control IoT

Aplicación web de **CONTROL** y **MONITOREO** para un vehículo IoT (Excavadora IoT). Es un frontend estático
(HTML5, CSS3, Bootstrap 5 y JavaScript con módulos nativos) publicado en GitHub Pages. Envía las órdenes
a la API FastAPI desplegada en AWS (REST por HTTPS) y mantiene una sesión WebSocket (WSS) para recibir
los eventos que publica el backend.

- Página publicada: https://a-common-person.github.io/control-iot/
- API (Swagger): https://vehiculo-iot-erik.duckdns.org/docs

Control y Monitoreo comparten una página y se comunican con FastAPI. La rama 4.3 incorpora
Administración, clientes y selección de unidades por sesión en el ensayo local.

## Ensayo de Administración 4.3

Arranca FastAPI con el script `probar_administracion.ps1` del backend y mantenlo abierto.
Desde otra terminal, ubicada en la raíz de este frontend, sirve los archivos con Python.

```powershell
python .\assets\scripts\servir_local.py
```

Abre [Administración local](http://127.0.0.1:5500/?modo=administracion).

En GitHub Pages, la rama 4.3 abre Administración y Exhibición con la API HTTPS del
proyecto. Publica primero el backend 4.3 siguiendo la guía `docs/publicacion-4.3.md`
del repositorio de la API. El parámetro `?modo=clasico` abre la interfaz anterior y
requiere un backend configurado para esas rutas.
Con una cuenta Administrador puedes registrar compradores, buscar unidades en el
inventario y asignar o liberar una unidad. **Modelos comerciales** permite crear y
editar el catálogo. Al seleccionar un modelo puedes cambiar sus **Comandos
habilitados**. La unidad debe tener esos comandos activos para poder usarlos.
En **Unidades físicas** puedes registrar o editar una unidad y
guardarla como inactiva conservando su historial. Para cambiar el modelo o el estado
de una unidad asignada, libérala primero. La bitácora muestra los últimos cambios. Con una cuenta
Comprador, **Mis vehículos** lista las unidades asignadas y **Monitoreo** abre el
WebSocket autorizado de la selección. Al perder la asignación, el canal se cierra y
la página actualiza la lista. El token se conserva en memoria mientras dura la página.

El ensayo usa FastAPI en el puerto 8001 y la copia de RDS. En **Control**, el
sketch actualizado mantiene el movimiento mientras sostienes el joystick.
El joystick se habilita cuando el ESP8266 anuncia el modo continuo. La
dirección se mantiene activa sin temporizador y se apaga al soltar o al
detectar una desconexión.
Suelta la palanca, pulsa **DETENER** o usa **Escape** para parar. Luz, sonido
y velocidad se accionan con toques individuales. La preparación del
dispositivo está en el README del backend. La URL
habitual de GitHub Pages ejecuta el modo compatible de Control y Monitoreo.

En Administración, **Demos de empresa** permite seleccionar una unidad y crear
sus secuencias. En Control, **Mis demos** muestra el editor del comprador para la
unidad seleccionada. Puedes agregar, quitar o reordenar pasos, indicar duración y
pausa, y cambiar el estado de la demo. **Cancelar cambios** recupera la última
versión cargada. En **Control → Secuencia DEMO** se pueden ejecutar las demos
activas de empresa y las privadas de la unidad. Si el selector no permite
iniciar, comprueba que el ESP8266 tenga el sketch actualizado y que el canal
de Monitoreo esté conectado. **Cancelar**, **DETENER** y **Escape** interrumpen
la demo. Monitoreo muestra sus pasos y el estado final con las confirmaciones
del ESP8266.

En el acceso de Administración, **Entrar como invitado** muestra el catálogo
público. En **Modelos comerciales → Comandos habilitados**, el administrador
puede habilitar avance y giros para visitantes. En **Unidades físicas** puede
marcar una unidad libre como **En exhibición**. Las pruebas ofrecen una reserva
exclusiva de 45 s, cuenta regresiva, DETENER y **Finalizar prueba**. Un toque
activa el movimiento hasta 2 s. DETENER interrumpe el movimiento en curso.

## Qué hace

- **Mueve el vehículo** con dos joysticks virtuales (táctiles o con mouse) y con botones.
- **Detiene el vehículo** con prioridad sobre cualquier otra acción (botón DETENER o tecla Esc).
- **Ejecuta y cancela DEMO** que ya existen en la API. El orden, la duración y la pausa los respeta el backend.
- **Monitorea en tiempo real** el último movimiento y los 10 movimientos individuales más recientes (vista Monitoreo).
- **Muestra tres indicadores independientes** de conexión: WebSocket, API AWS y Amazon RDS, visibles en las dos vistas.
- **Muestra cada acción** como «Solicitado», «Aceptado por la API» y «evento recibido», sin afirmar nunca que el vehículo se movió.
- **Pantalla completa:** el botón junto al nombre del vehículo activa y quita la pantalla completa (oculta la barra del navegador). En Safari de iPhone el navegador no lo permite y el botón se oculta; allí sirve «Compartir → Añadir a pantalla de inicio».
- **Se adapta** a celular (vertical y horizontal, sin desplazamiento), tableta y escritorio.

## Controles y movimientos

Los comandos salen del catálogo real del vehículo en la API; la aplicación no inventa nombres ni códigos.

### Joystick izquierdo: avance y giro (se mantiene mientras se presiona)

| Dirección | Comando           | ID  | Código | Qué hace                         |
| --------- | ----------------- | --- | ------ | -------------------------------- |
| Arriba    | Avanzar           | 1   | 1      | Mueve el vehículo hacia adelante |
| Abajo     | Retroceder        | 2   | 2      | Mueve el vehículo hacia atrás    |
| Izquierda | Girar a Izquierda | 4   | 4      | Giro hacia la izquierda          |
| Derecha   | Girar a Derecha   | 3   | 3      | Giro hacia la derecha            |

### Joystick derecho: brazo y orugas (se mantiene mientras se presiona)

| Dirección | Comando            | ID  | Código | Qué hace                               |
| --------- | ------------------ | --- | ------ | -------------------------------------- |
| Arriba    | Subir Brazo        | 5   | 5      | Eleva el brazo                         |
| Abajo     | Bajar Brazo        | 6   | 6      | Desciende el brazo                     |
| Izquierda | Diagonal Izquierda | 12  | 10     | Gira con las orugas hacia la izquierda |
| Derecha   | Diagonal Derecha   | 13  | 11     | Gira con las orugas hacia la derecha   |

### Botones

| Botón        | Comando   | ID  | Código | Qué hace                                                                                            |
| ------------ | --------- | --- | ------ | --------------------------------------------------------------------------------------------------- |
| DETENER      | Detener   | 9   | 9      | Detiene cualquier movimiento. Si hay una DEMO en marcha, también la cancela                         |
| Luz          | Luz       | 17  | 15     | Enciende o apaga la luz. Inicia en **ON** y cambia a OFF/ON en pantalla al aceptarse cada orden     |
| Sonido       | Sonido    | 15  | 13     | Activa o silencia el sonido. Inicia en **ON** y cambia a OFF/ON en pantalla al aceptarse cada orden |
| Velocidad    | Velocidad | 14  | 12     | Cambia la velocidad                                                                                 |
| Demo carrito | Demo      | 16  | 14     | Ejecuta la demo integrada del control del carrito                                                   |

El estado ON/OFF de Luz y Sonido es el que se supone según las órdenes aceptadas por la API desde esta página;
no confirma el estado físico del vehículo.

### Selector DEMO

Lista las DEMO activas del vehículo (por ejemplo «Demo principal» y «Demo2»). **Ejecutar** inicia la elegida y
**Cancelar** detiene la que está en marcha. Mientras corre una DEMO no se aceptan movimientos manuales ni una segunda DEMO.
La página muestra el progreso con los eventos recibidos (`demo_inicio`, `demo_movimiento`, `demo_fin`, `demo_cancelada`).

### Reglas de operación

- Se envía una orden solo cuando **cambia la dirección** del joystick, nunca por cada movimiento.
- Al soltar el joystick, perder el gesto o volver al centro se solicita DETENER.
- Solo un control de movimiento puede estar activo a la vez; el segundo se ignora hasta soltar el primero.
- Teclado: con un joystick enfocado (Tab), las flechas lo mueven; Esc detiene.

## Estructura

```
control-iot/
├─ index.html           Página única con las vistas Control y Monitoreo
├─ README.md
└─ assets/
   ├─ css/styles.css    Estilos propios sobre Bootstrap 5
   ├─ img/favicon.svg   Favicon y logotipo
   └─ js/
      ├─ app.js          Arranque y conexión entre módulos (una sola sesión WSS compartida)
      ├─ config.js       URLs públicas y configuración (incluida la zona horaria)
      ├─ router.js       Navegación Control / Monitoreo por hash (#control, #monitoreo)
      ├─ fullscreen.js   Botón de pantalla completa (entrar y salir)
      ├─ api.js          Cliente REST único (fetch, timeout, errores)
      ├─ errors.js       Errores y mensajes amigables
      ├─ state.js        Datos del vehículo, catálogo, estado de DEMO y de Luz/Sonido
      ├─ websocket.js    Sesión WSS real y reconexión
      ├─ health.js       Comprobación periódica de /health (API y RDS)
      ├─ commands.js     CONTROL: única vía de envío de comandos (prioridad de DETENER)
      ├─ joystick.js     CONTROL: joystick con Pointer Events y teclado
      ├─ demo.js         CONTROL: iniciar y cancelar DEMO
      ├─ monitor.js      MONITOREO: carga inicial, eventos en vivo y sincronización
      ├─ monitor-view.js MONITOREO: tarjeta y tabla (único código que toca su DOM)
      ├─ utils.js        Nombres legibles y formato de fecha y hora
      └─ ui.js           CONTROL e indicadores: único módulo que modifica su DOM
```

## Monitoreo (actividad 4.2)

La vista **Monitoreo** amplía Control sin reemplazarlo: comparte cabecera, indicadores, conexión WebSocket, cliente REST
y diseño. Se abre desde las pestañas «Control» y «Monitoreo» (`#control` y `#monitoreo`).

- **Último movimiento:** tarjeta con el nombre, la fecha, la hora, el código y el origen, solo si la API o el evento los traen.
  Muestra «Cargando…», «Sin movimientos» o «Sin datos actualizados» (último valor conocido) según el caso.
  Es el último movimiento _reportado_; no confirma ejecución física.
- **Tabla de 10 movimientos:** los movimientos individuales más recientes guardados en Amazon RDS, del más nuevo al más antiguo,
  con `#`, Movimiento, Fecha y Hora (y Código e ID en pantallas anchas). El número de fila es solo visual. Los pasos de una DEMO
  no se guardan en el historial, así que no aparecen.
- **Línea de DEMO:** indica inicio, fin o cancelación de una DEMO con los eventos recibidos.

### Contratos usados (reales, del `openapi.json`)

| Uso                    | Método y ruta                    | Datos que se usan                                                                                    |
| ---------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Último estado guardado | `GET /vehiculos/{id}/estado`     | `vehiculo`, `comando`, `codigo`, `fecha_actualizacion` (puede ser `null`)                            |
| Historial individual   | `GET /vehiculos/{id}/historial`  | máximo 10, del más nuevo al más antiguo: `id_historial`, `comando`, `codigo`, `fecha_hora`, `origen` |
| Eventos en vivo        | `wss://<host>/ws/vehiculos/{id}` | `movimiento`, `demo_inicio`, `demo_movimiento`, `demo_fin`, `demo_cancelada`, `estado_actual`        |

### Cómo se mantiene actualizado

1. **Carga inicial (REST):** al abrir Monitoreo se consultan el último estado y el historial.
2. **Evento `movimiento` (WSS):** actualiza la tarjeta al instante y dispara una resincronización del historial por REST.
   No hay polling. Si el registro persistido aún no aparece, se reintenta dos veces de forma acotada.
3. **Pasos de DEMO (`demo_movimiento`):** actualizan solo la tarjeta; no se consulta ni se modifica el historial.
4. **`estado_actual`:** su marca de tiempo es la de la conexión, no la del movimiento, así que no se muestra; se consulta el estado real por REST.
5. **Reconexión del WSS o volver a Monitoreo:** se vuelve a consultar el estado y el historial para recuperar lo perdido.
6. **Orden, duplicados y respuestas atrasadas:**
   - Se ignoran los eventos de otro vehículo, los duplicados exactos y los eventos más viejos que el último aplicado.
   - Una respuesta REST nunca sustituye a un evento que llegó después de pedirla.
   - La tabla se reconstruye desde la respuesta confirmada, sin duplicados por `id_historial`, y se limita a 10 filas.

### Fecha y hora

Los eventos traen la hora en UTC (`+00:00`). `fecha_hora` y `fecha_actualizacion` de la base llegan sin zona y se interpretan
según `DB_NAIVE_TIME_ZONE` en `assets/js/config.js` (por defecto `UTC`). Todo se muestra en `DISPLAY_TIME_ZONE`
(`America/Mexico_City`). Si las horas de la tabla no coinciden con las de la tarjeta para el mismo movimiento, cambia `DB_NAIVE_TIME_ZONE` a `'local'`.

### Cómo comprobarlo

1. **Carga inicial:** abre `#monitoreo`; deben verse el último estado y hasta 10 filas con fecha y hora.
2. **En vivo desde Control:** envía Avanzar, Girar a Derecha y Detener; la tarjeta cambia al instante y la tabla se actualiza sin recargar.
3. **Origen externo:** con Monitoreo abierto, envía un movimiento desde otra pestaña, Postmate o Swagger (`POST /vehiculos/1/movimientos`).
4. **Más de 10:** genera más de 10 movimientos; la tabla muestra exactamente los 10 más recientes, sin repetidos.
5. **Reconexión:** corta y restablece la red (o `nssm stop/start` en el servidor); el WebSocket pasa a «Reconectando…», la tarjeta indica «Sin datos actualizados» y, al volver, se consulta de nuevo.
6. **DEMO:** ejecuta una DEMO; la tarjeta muestra cada paso y la tabla no cambia.

## Requisitos

- Navegador moderno (Chrome, Edge, Firefox o Safari) con JavaScript activado.
- Para ejecutar en local: Python 3 (solo para el servidor de archivos estáticos).
- Los orígenes permitidos por CORS en el backend son `https://a-common-person.github.io` y `http://localhost:5500`.

## Ejecución local

Los módulos ES no funcionan abriendo el archivo con doble clic. Desde la carpeta del proyecto:

```
python -m http.server 5500
```

y abre `http://localhost:5500`. Si el navegador rechaza los módulos por tipo MIME (Windows), usa:

```
python -c "import http.server as h; h.SimpleHTTPRequestHandler.extensions_map['.js']='text/javascript'; h.test(HandlerClass=h.SimpleHTTPRequestHandler, port=5500)"
```

Si usas un bloqueador de anuncios (por ejemplo Brave Shields), desactívalo para el sitio: puede bloquear el WebSocket.

## Publicación en GitHub Pages

En el repositorio: Settings → Pages → «Deploy from a branch» → rama `main`, carpeta `/ (root)`.
Todas las rutas son relativas, por lo que funcionan en la subruta `/control-iot/`.

## Integración con la API

Los contratos se tomaron del `openapi.json` real. Nada está inventado.

| Uso                       | Método y ruta                                                         |
| ------------------------- | --------------------------------------------------------------------- |
| Vehículo, comandos y DEMO | `GET /vehiculos/{id}`                                                 |
| Movimiento individual     | `POST /vehiculos/{id}/movimientos` con `{"id_comando": N}`            |
| Iniciar DEMO              | `POST /vehiculos/{id}/demos/{id_demo}/iniciar` (requiere `X-API-Key`) |
| Cancelar DEMO             | `POST /vehiculos/{id}/demos/cancelar` (requiere `X-API-Key`)          |
| Salud de la API y de RDS  | `GET /health` → `{"api": "ok", "database": "ok" \| "error"}`          |
| WebSocket                 | `wss://<host>/ws/vehiculos/{id}`                                      |

Eventos WebSocket: `estado_actual` (al conectar), `movimiento`, `demo_inicio`, `demo_movimiento`, `demo_fin`, `demo_cancelada`.

## Indicadores de conexión

- **WebSocket WSS:** estado de la sesión del navegador con el servidor. No demuestra que el vehículo físico esté conectado.
- **API AWS · 21 servicios:** resultado de `/health`. No confirma que las 21 rutas funcionen.
- **Amazon RDS:** solo según el campo `database` de `/health`; si la API no responde queda «Sin verificar».

## Verificación independiente del WebSocket

1. Abre una sesión WSS en Postmate, Thunder Client o una extensión de Chrome hacia `wss://<host>/ws/vehiculos/1`.
2. Acciona un control en la página. Debe llegar un evento `movimiento` con el mismo comando y código.
3. Inicia una DEMO: deben llegar `demo_inicio`, los `demo_movimiento` en orden y `demo_fin` (o `demo_cancelada`).

Un evento WebSocket confirma que el backend lo publicó, no que los motores se movieron.

## Seguridad

- En el modo clásico, introduce la clave de operador en el panel DEMO únicamente cuando el backend clásico esté habilitado. Para Administración, la web utiliza la sesión iniciada con correo y contraseña.
- Los datos remotos se insertan en el DOM solo con `textContent`.
- CORS en el backend limitado a los orígenes de la aplicación, a los métodos `GET` y `POST` y a las cabeceras `Content-Type` y `X-API-Key`.

## Prácticas integradas en Control

Entra como comprador, selecciona una unidad asignada y abre Control. La segunda barra permite alternar entre el joystick y las tres prácticas. Las pantallas y sus recursos se sirven desde este repositorio, en `assets/practicas/`.

- **Visión (5.1).** Incluye cuatro modos de manos, calibración, guía, pruebas guiadas y registro. Usa **Conectar al carrito** para enviar órdenes físicas. Los desplazamientos y el brazo utilizan el canal autenticado de pulsos cuando el servidor lo anuncia. Para un gesto nuevo también está disponible la API HTTP. Un pulso cuyo acuse se pierde nunca se reenvía automáticamente.
- **Sensores (5.2).** Incluye orientación, aceleración, control del brazo y simulador de escritorio. Selecciona **Carrito asignado**, activa los sensores del teléfono, calibra en neutral y mantén presionada la habilitación.
- **IA (5.3).** Incluye grabación, interpretación de texto, propuestas y conversación con Alexa. Elige ensayo local o carrito asignado. El servicio de Gemini recibe la unidad seleccionada. Cada movimiento físico finaliza con una parada confirmada.

Cambiar de unidad o salir de la vista cierra la práctica activa. El servidor valida sesión, asignación, enlace del dispositivo y código en cada movimiento físico. Para el despliegue de los servicios existentes, el router de la API corresponde a la revisión 1326c1b de api_vehiculo_iot, y el intérprete a la revisión 8277294 de practica-5-3-ia-iot.


## Práctica 5.4 · Gemelo digital 970 TOP

En Administración → Inventario, **Probar unidad** abre las cuatro modalidades y el gemelo en DEMO. REAL requiere una unidad disponible o de exhibición sin propietario y el canal de prueba autorizado por el servidor. **Probar en DEMO** permite ensayar con el modelo de una unidad asignada.

En Control, selecciona una unidad asignada. El destino inicial es **DEMO · Solo virtual**. Joystick, Visión, Sensores e IA comparten el visor. En DEMO el navegador resuelve los movimientos localmente. Para enviar órdenes físicas selecciona **REAL · Carrito y modelo** con el ESP autenticado y ambos canales conectados. El modelo reacciona al evento WSS de movimiento de esa unidad. DETENER, cambiar de modalidad y perder el enlace interrumpen la animación. Al cambiar de unidad o salir de Control se vuelve a DEMO.

Arrastra para orbitar, usa dos dedos o la rueda para acercarte y pulsa Restablecer vista para centrar la cámara. El tiempo mostrado mide de la recepción del evento al renderizado local. La pose es estimada. Los eventos externos sin duración se representan con una ventana de 800 ms. Un mando continuo de esta sesión acompaña al gesto hasta su liberación o pérdida de conexión.

El modelo usa grupos articulados Three.js r180, con licencia incluida en assets/vendor/three. La ficha de tamaño de la excavadora indica 17 cm de largo, 4,5 cm de ancho y 8 cm de alto. La caja envolvente del modelo en la pose inicial reproduce esas tres medidas. Los pivotes, el límite de cabina de ±165° y las velocidades siguen pendientes de calibración sobre la unidad física. La geometría, la cinemática, el visor y la sincronización están en assets/gemelo. Se reutilizan la API y el WSS de CONTROL.
Para comprobar la caja envolvente, las articulaciones, los auxiliares y la parada en Node 24, ejecuta `node tests/gemelo.mjs`.
