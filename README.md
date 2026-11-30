# Backend Safe Path Twin

Un solo backend (NestJS + TypeScript) con **arquitectura hexagonal** y **BFF**, dividido en dos productos.
Hoy incluye el **login de demostración** del dashboard, los **endpoints de cada tarjeta y gráfica del tablero** los **endpoints de la app móvil** (registro y login con JWT, reportes ciudadanos, rutas segura, equilibrada y rápida, botón de pánico y viajes en bicicleta) y un endpoint de **ciclovías por zona del mapa** que comparten el dashboard y la app móvil. Todo lee de una base de datos **PostgreSQL local**.

## 1. Qué es el backend

| Producto | Qué es | Quién se encarga |
|---|---|---|
| **Dashboard** | Tablero institucional que usa el personal de la entidad. | `src/dashboard/`, con su puerta HTTP en `/api/dashboard/v1`. |
| **App móvil** | App ciudadana: registro y login, reportes, rutas, botón de pánico, viajes y ciclovías. | `src/mobile/`, con su puerta HTTP en `/api/mobile/v1`. |
| **Común** | Negocio que leen los dos productos (hoy, las ciclovías). No tiene puerta HTTP propia. | `src/common/`; cada producto lo expone desde su BFF. |

Ambos viajan en la misma aplicación y en la misma imagen Docker, pero no se importan entre sí.

## 2. Primeros pasos: clonar y correr

### Requisitos

| Herramienta | Para qué | Cómo verificar | Dónde descargar |
|---|---|---|---|
| Git | Clonar el repositorio | `git --version` | https://git-scm.com/downloads |
| Docker con Docker Compose | Opción A (no necesitas Node) | `docker --version` y `docker compose version` | https://www.docker.com/products/docker-desktop/ |
| Node.js 26 LTS o superior (trae npm) | Opción B y las pruebas | `node -v` (debe decir `v26` o más) y `npm -v` | https://nodejs.org/ |

Necesitas **Git** y al menos **una** de las otras dos opciones.

### Clonar

Reemplaza `<URL-DEL-REPO>` por el enlace que te compartieron:

```bash
git clone <URL-DEL-REPO>
cd BackNDEX
```

(Si la carpeta que se creó tiene otro nombre, entra a esa).

### Configurar

Crea tu archivo `.env` a partir del ejemplo:

```bash
cp .env.example .env        # macOS, Linux o Git Bash
copy .env.example .env      # Windows (CMD o PowerShell)
```

`.env` guarda la configuración de tu máquina y **no se sube al repositorio**. Los valores por defecto sirven tal cual (puerto `3001` para la API, `5432` para PostgreSQL y `8081` para Adminer, con usuario, contraseña y base `safepath`), **salvo `JWT_SECRET`, que es obligatorio**: sin él, o con menos de 32 caracteres, la API no arranca y `docker compose` muestra *Falta JWT_SECRET*. Genera uno propio y pégalo en `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Si no tienes Node, en PowerShell sirve `[Convert]::ToBase64String((1..48 | % { Get-Random -Max 256 }))`. Usa un secreto distinto en cada entorno y nunca el de otra persona. Al cambiarlo, los tokens ya emitidos dejan de servir y hay que volver a iniciar sesión.

**Primer administrador del dashboard.** La base no trae usuarios: al arrancar, si no existe ningún administrador, la API crea uno con `ADMIN_CORREO` y `ADMIN_CONTRASENA` (la contraseña con las reglas de siempre: 8 a 72 caracteres, mayúscula, minúscula y número). En su primer ingreso debe cambiarla. Si ya existe un administrador no hace nada, así que reiniciar la API no lo duplica. Si las variables tienen un formato inválido (correo mal escrito o contraseña débil) o falta una de las dos, la API no arranca y dice por qué, aunque ya exista un administrador; si faltan las dos, arranca y deja una advertencia. En AWS van en Secrets Manager, igual que `JWT_SECRET`.

`DASHBOARD_URL` es opcional: la dirección del frontend del dashboard (por ejemplo `http://localhost:5173`) para armar el enlace de restablecer la contraseña.

**Conexión cifrada a la base (TLS).** La API se conecta a PostgreSQL con TLS y verificando el certificado del servidor, salvo que `DATABASE_SSL=false`:

| Variable | Local (Docker) | RDS | Para qué |
|---|---|---|---|
| `DATABASE_SSL` | `false` (ya viene así en `.env.example` y en `docker-compose.yml`) | Sin definir | `false` desactiva TLS. Solo para el PostgreSQL local, que no tiene TLS |
| `DATABASE_SSL_CA` | Vacía | Ya viene definida en la imagen Docker (`/app/certs/global-bundle.pem`) | Certificado de la autoridad que firmó el de la base. Node no trae el de RDS, así que sin él la conexión a RDS falla con `self-signed certificate in certificate chain` |

El `Dockerfile` descarga el `global-bundle.pem` público de AWS al construir la imagen y define `DATABASE_SSL_CA`, así que en ECS no hay que configurar nada para TLS (construir la imagen necesita internet). No pongas `sslmode` en `DATABASE_URL`: la configuración de TLS sale solo de estas dos variables. Si `DATABASE_SSL_CA` apunta a un archivo que no existe, la API no arranca.

**Límite de intentos.** Para frenar la fuerza bruta y la creación masiva de cuentas, estos endpoints cuentan las peticiones por IP con `@nestjs/throttler` y al pasarse responden `429` con `{"codigo":"DEMASIADOS_INTENTOS","mensaje":"Demasiados intentos, espera un momento y vuelve a intentarlo"}`:

| Endpoint | Límite por IP |
|---|---|
| `POST /dashboard/v1/auth/login` y `POST /mobile/v1/auth/login` | 5 por minuto |
| `POST /mobile/v1/auth/register` | 3 por hora |
| Los que envían o revisan un código o enlace del correo: `POST /dashboard/v1/auth/restablecer-contrasena/solicitar` y `/confirmar`, y en la app `verify-email`, `resend-code`, `forgot-password` y `reset-password` | 5 por minuto |

Los contadores viven en memoria (la API corre en una sola instancia) y se reinician al reiniciarla. La IP sale del último salto de `X-Forwarded-For` (`trust proxy 1`) porque en AWS la API queda detrás del balanceador (ALB); por eso el puerto de la API **solo debe ser accesible desde el ALB** (grupo de seguridad), si no un cliente podría inventar la cabecera y saltarse el límite.

### Opción A: con Docker (la más fácil)

Abre Docker Desktop y espera a que diga que está corriendo. Luego:

```bash
docker compose up -d --build     # construye la imagen y arranca api, postgres y adminer
docker compose ps                # api y postgres deben decir "(healthy)" (tarda unos segundos)
docker compose logs -f api       # ver los logs (Ctrl + C para salir)
docker compose down              # apagarlo cuando termines (los datos se conservan)
```

La primera vez, PostgreSQL crea las tablas y carga solo los datos del **Anuario de Siniestralidad Vial 2025** (scripts de `infra/postgres/`). El primer administrador lo crea la API con `ADMIN_CORREO` y `ADMIN_CONTRASENA`.

### Opción B: sin Docker para la API

La API necesita una base de datos PostgreSQL. Lo más fácil es levantar solo esa parte con Docker:

```bash
docker compose up -d postgres adminer
npm install
npm run start:dev
```

Para firmar los tokens de la app móvil la API necesita `JWT_SECRET`: ya viene en `.env.example`, así que basta con copiarlo a `.env`. En producción debe ser largo y distinto para cada entorno.

Si prefieres tu propio PostgreSQL instalado, crea la base y carga los scripts (ajusta `DATABASE_URL` en `.env` si usas otro usuario):

```bash
psql -U postgres -c "CREATE USER safepath PASSWORD 'safepath'" -c "CREATE DATABASE safepath OWNER safepath"
psql -U safepath -d safepath -f infra/postgres/01-esquema.sql
psql -U safepath -d safepath -v carpeta=infra/postgres -f infra/postgres/02-datos.sql
psql -U safepath -d safepath -v carpeta=infra/postgres -f infra/postgres/03-ciclovias.sql
npm install
npm run start:dev
```

Está listo cuando la consola muestra `Nest application successfully started`. Déjala abierta y usa otra terminal para probar.

### Comprobar que funciona

Funciona igual con la opción A o la B (puerto 3001).

```bash
curl http://localhost:3001/api/health
```

Respuesta esperada: `{"status":"ok"}`

```bash
curl.exe -X POST http://localhost:3001/api/dashboard/v1/auth/login -H "Content-Type: application/json" -d "{\`"email\`":\`"<ADMIN_CORREO>\`",\`"password\`":\`"<ADMIN_CONTRASENA>\`"}"
```

Respuesta esperada (la primera vez `debe_cambiar_contrasena` es `true`: cambia la contraseña con `PATCH /auth/me/contrasena` antes de usar el resto del dashboard):

```json
{"access_token":"eyJhbGciOiJIUzI1NiIs...","user":{"id":"1","full_name":"Administrador","email":"<ADMIN_CORREO>","role":"admin","entidad":null,"debe_cambiar_contrasena":true}}
```

Con una contraseña errónea:

```bash
curl.exe -X POST http://localhost:3001/api/dashboard/v1/auth/login -H "Content-Type: application/json" -d "{\`"email\`":\`"<ADMIN_CORREO>\`",\`"password\`":\`"incorrecta\`"}"
```

Respuesta esperada (código `401`): `{"codigo":"CREDENCIALES_INVALIDAS","mensaje":"Correo o contraseña incorrectos"}`

**Desde PowerShell** (allí `curl` es otro comando; usa `Invoke-RestMethod`):

```powershell
Invoke-RestMethod http://localhost:3001/api/health
Invoke-RestMethod -Method Post -Uri http://localhost:3001/api/dashboard/v1/auth/login -ContentType "application/json" -Body '{"email":"<ADMIN_CORREO>","password":"<ADMIN_CONTRASENA>"}'
```

Un endpoint del tablero (pide el `access_token` del login en la cabecera `Authorization`):

```bash
curl -H "Authorization: Bearer <access_token>" "http://localhost:3001/api/dashboard/v1/tablero/tarjetas/siniestros?mes_desde=2025-10&mes_hasta=2025-12"
```

Respuesta esperada (siniestros del último trimestre del anuario 2025 comparados con el trimestre anterior; la serie semanal viene recortada):

```json
{"valor":2832,"valor_periodo_anterior":2958,"variacion_porcentual":-4.3,"serie_semanal":[{"semana":"2025-09-29","total":169}]}
```

**Con Swagger (en el navegador)**: abre http://localhost:3001/api/docs. Ahí están los 39 endpoints agrupados en este orden: compartidos, dashboard y app móvil; en cada uno pulsa *Try it out* y luego *Execute*. Primero haz login y pega el `access_token` en el botón *Authorize* (el del dashboard o el de la app según lo que vayas a probar). Los parámetros y cuerpos ya traen ejemplos; para ver cifras del anuario en el tablero usa `mes_desde=2025-01` y `mes_hasta=2025-12`. El documento en JSON (para importarlo en Postman o en el frontend) está en http://localhost:3001/api/docs-json.

**Con `demo.http`**: ábrelo en VS Code con la extensión *REST Client* y pulsa *Send Request* sobre cada petición. Incluye todas las del tablero.

### Usuarios del dashboard

El login usa la tabla real `dashboard.usuarios` (contraseñas cifradas con scrypt). La base **no trae usuarios de prueba**: el primer administrador sale de `ADMIN_CORREO` y `ADMIN_CONTRASENA` (ver *Configurar*) y los demás los crea un administrador desde el tablero.

| Rol | Puede |
|---|---|
| Administrador (`admin`) | Todo: ver el tablero, exportar a Excel y gestionar usuarios |
| Usuario (`lector`) | Solo ver el tablero, las ciclovías y su propio perfil |

Un usuario creado desde el tablero (`POST /usuarios`) entra con la `contrasena` que se le puso al crearlo (es obligatoria). Las contraseñas que se crean o cambian deben tener de 8 a 72 caracteres con al menos una mayúscula, una minúscula y un número (las letras con tilde y la ñ cuentan); si no, `400` con `La contraseña debe tener entre 8 y 72 caracteres, una mayúscula, una minúscula y un número`.

**Cambio de contraseña obligatorio.** Cuando la contraseña la puso otra persona, el usuario debe cambiarla antes de usar el dashboard:

| Se activa (`debe_cambiar_contrasena: true`) | Se quita |
|---|---|
| El administrador inicial que crea la API | El usuario cambia su contraseña (`PATCH /auth/me/contrasena`) |
| Un administrador crea un usuario (`POST /usuarios`) | El usuario la restablece con el enlace del correo |
| Un administrador le pone contraseña a **otro** usuario (`PATCH /usuarios/:id`); a sí mismo no | |

El login y `GET /auth/me` traen el campo `debe_cambiar_contrasena`. Mientras sea `true`, todos los endpoints del dashboard responden `403` con `{"codigo":"CAMBIO_CONTRASENA_REQUERIDO","mensaje":"Debes cambiar tu contraseña antes de continuar"}`, menos `GET /auth/me` y `PATCH /auth/me/contrasena`. Al cambiarla, el mismo token sirve sin volver a iniciar sesión.

**Errores de datos en español.** Todos los `400` del dashboard tienen la forma `{"codigo","mensaje"}`. Los de formato (campo que falta o sobra, correo mal escrito, mes inválido…) usan `codigo: DATOS_INVALIDOS`, por ejemplo `{"codigo":"DATOS_INVALIDOS","mensaje":"El campo telefono no existe"}`.

**Permisos del dashboard.** El login devuelve un `access_token` (JWT firmado con `JWT_SECRET`, dura 7 días) que lleva el rol. Todos los endpoints del dashboard, menos el login, lo piden en la cabecera `Authorization: Bearer <access_token>`:

- Sin token, con un token inválido o vencido, o con un token de la app móvil → `401` `{"codigo":"TOKEN_INVALIDO","mensaje":"Falta el token o no es valido"}`.
- `GET /tablero/exportar` y todo `/usuarios` son **solo del Administrador**: con el rol Usuario → `403` `{"codigo":"ACCESO_DENEGADO","mensaje":"Tu rol no tiene permiso para esta accion: solo el Administrador puede usarla"}`.
- El token del dashboard tampoco sirve en la app móvil (`401`).

### Perfil y contraseña (dashboard)

Cuelgan de `http://localhost:3001/api/dashboard/v1/auth` y usan los mismos nombres que el `user` del login.

| Método y ruta | Token | Para qué | Datos |
|---|---|---|---|
| `GET /auth/me` | Sí (cualquier rol) | Ver el propio perfil | Responde `id`, `full_name`, `email`, `role`, `entidad` |
| `PATCH /auth/me` | Sí (cualquier rol) | Editar el propio perfil (solo los campos que se envíen) | Cuerpo: cualquiera de `full_name`, `email`, `entidad` (texto vacío la borra). El rol no se puede cambiar aquí (`400`); un correo de otro usuario da `409` |
| `PATCH /auth/me/contrasena` | Sí (cualquier rol) | Cambiar mi contraseña | Cuerpo: `contrasena_actual`, `contrasena_nueva`. `204` si quedó; `401` `CREDENCIALES_INVALIDAS` si la actual no coincide; `400` `CONTRASENA_INVALIDA` si la nueva no cumple las reglas |
| `POST /auth/restablecer-contrasena/solicitar` | No | Pedir el enlace para restablecer la contraseña | Cuerpo: `email`. Siempre responde `202` con el mismo mensaje, exista o no el correo |
| `POST /auth/restablecer-contrasena/confirmar` | No | Poner la contraseña nueva con el token del enlace | Cuerpo: `token`, `password` (con las reglas de contraseña). `204` si quedó; `400` `RESTABLECIMIENTO_INVALIDO` si el token no existe, ya se usó o venció |

El enlace dura **1 hora**, sirve **una sola vez** (y al usarlo se anulan los demás que haya pedido ese usuario), y en la base solo se guarda el hash del token. Tiene la forma `<DASHBOARD_URL>/restablecer-contrasena?token=...`: el frontend lee el `token` de la URL y lo manda a `/confirmar`.

**Envío del correo.** El enlace llega por correo cuando en `.env` se configura el servidor SMTP de la entidad:

| Variable | Ejemplo | Qué es |
|---|---|---|
| `SMTP_HOST` | `smtp.office365.com` | Servidor de correo. **Sin él no se envía nada** y el enlace queda en el registro de la API (`docker compose logs api`, línea `Enlace para <correo> ...`), útil para trabajar en local |
| `SMTP_PORT` | `587` | Puerto (587 con STARTTLS, 465 con SSL) |
| `SMTP_SECURE` | `false` | `true` solo con el puerto 465 |
| `SMTP_USER`, `SMTP_PASSWORD` | | Cuenta que envía (la contraseña va solo en `.env`) |
| `SMTP_FROM` | `SafePath Twin <no-responder@entidad.gov.co>` | Remitente que ve el usuario |
| `GOOGLE_MAPS_API_KEY` | | Llave de Google con Routes API para trazar `/routes` por calles reales. Vacía deja solo la red de ciclovías |

Si el servidor de correo falla, la API lo escribe en su registro pero igual responde `202`, para no revelar si el correo existe. Se probó de punta a punta con un servidor SMTP de prueba (Mailpit): el correo llegó y con su enlace se cambió la contraseña.

### Correr las pruebas

Necesita Node (opción B instalada con `npm install`):

```bash
npm run test
```

### Problemas comunes

| Síntoma | Solución |
|---|---|
| `EADDRINUSE` o "port is already allocated" (puerto 3001 ocupado) | Cambia `PORT` en `.env` (por ejemplo `PORT=3002`), vuelve a arrancar y usa ese puerto en los `curl`. |
| `Cannot connect to the Docker daemon` o `failed to connect to the docker API` | Docker no está corriendo: abre Docker Desktop y espera a que inicie. |
| `npm install` avisa `EBADENGINE` o la app no arranca | Node es muy viejo: `node -v` debe ser `v26` o más. Instala la versión LTS (26). |
| Cambiaste `PORT` pero la API sigue en el 3001 | Falta `.env` (o editaste `.env.example`): créalo con `cp .env.example .env` (o `copy` en Windows) y cambia el puerto ahí. |
| Cambiaste código y en Docker no se ve | Reconstruye la imagen: `docker compose up -d --build`. |
| "port is already allocated" en el `5432` o el `8081` | Ya tienes otro PostgreSQL o servicio en ese puerto: cambia `POSTGRES_PORT` o `ADMINER_PORT` en `.env` (y el puerto de `DATABASE_URL` si corres la API sin Docker). |
| El login responde `401` con los usuarios `@demo.local` | La base ya no trae usuarios de prueba. Define `ADMIN_CORREO` y `ADMIN_CONTRASENA` en `.env` y vuelve a crear la base con `docker compose down -v` y `docker compose up -d` (el esquema también cambió). |
| La API no conecta a la base con `The server does not support SSL connections` | Tu `.env` es anterior a `DATABASE_SSL`: agrega `DATABASE_SSL=false` para el PostgreSQL local (ver *Conexión cifrada a la base*). |
| Los endpoints del tablero responden `500` | La API no llega a la base: revisa que `postgres` esté `(healthy)` en `docker compose ps` y, sin Docker, que `DATABASE_URL` en `.env` sea correcta. |
| El tablero sale vacío o con meses sin datos | Los datos se generan hasta el día en que se creó la base. Vuelve a crearla con `docker compose down -v` y `docker compose up -d`. |

## 3. Base de datos

PostgreSQL corre en su propio contenedor (`postgres`) y guarda los datos en el volumen `postgres-data`. Por eso los datos sobreviven a un `docker compose down`.

**Cómo verla en el navegador (Adminer):** abre http://localhost:8081 e inicia sesión con:

| Campo | Valor |
|---|---|
| Sistema | PostgreSQL |
| Servidor | `postgres` |
| Usuario / Contraseña | `safepath` / `safepath` |
| Base de datos | `safepath` |

**Desde la terminal:** `docker compose exec postgres psql -U safepath -d safepath`.
**Desde un cliente de escritorio** (DBeaver, TablePlus, extensión de VS Code): `localhost:5432` con el mismo usuario.

Es **una sola base** (`safepath`) dividida en **tres esquemas** según quién usa cada tabla. En Adminer se cambia de esquema con el selector *Schema*.

```
            APP MÓVIL                                   DASHBOARD
  escribe reportes, activaciones y viajes      lee esas mismas tablas para sus gráficas
               │                                            │
               ▼                                            ▼
   ┌──────────────────────── compartido ────────────────────────┐
   │ reportes  activaciones_panico  viajes_ciudadanos (vista)     │
   │ subcategorias_reporte  localidades  lugares  ciclovias       │
   └─────────────────────────────────────────────────────────────┘
        movil (solo la app)                 dashboard (solo el tablero)
        usuarios (ciudadanos)               usuarios, siniestros, actores_viales
```

**`compartido`**: lo que usan los dos productos.

| Tabla | Qué guarda |
|---|---|
| `compartido.reportes` | **Tabla maestra** de reportes ciudadanos: la app los crea y el dashboard los lee. Autor (`usuario_id` → `movil.usuarios`; queda en `NULL` si el ciudadano elimina su cuenta), lugar, `categoria` principal y `subcategoria` (la base no acepta una subcategoría de otra categoría), descripción, coordenadas, `estado` (`recibido`, `en_revision`, `resuelto`, `descartado`) y fecha. Un reporte `descartado` es un **falso positivo** y siempre lleva su `motivo_falso_positivo`: la base no acepta uno sin el otro. |
| `compartido.activaciones_panico` | **Tabla maestra** del botón de pánico: la app las crea y el dashboard las lee. Autor (queda en `NULL` si el ciudadano elimina su cuenta), lugar, coordenadas, `estado` (`activa`, `atendida`, `cancelada`) y fecha. |
| `compartido.viajes_ciudadanos` | **Vista** (no guarda datos) de los viajes reales de la app (`movil.viajes`) para el dashboard: ciudadano, `tipo_vehiculo`, fecha de inicio y la localidad del lugar más cercano al punto de salida. De aquí salen la tarjeta *Usuarios* y *Usuarios por tipo*. |
| `compartido.subcategorias_reporte` | Catálogo de las categorías y subcategorías de reporte que muestra la app (tabla siguiente). |
| `compartido.localidades` | Las 20 localidades de Bogotá del filtro *Localidad*. El `id` es el código oficial (1 Usaquén … 8 Kennedy … 20 Sumapaz). |
| `compartido.lugares` | Las 8.608 direcciones del anuario, con su localidad y el punto medio de sus siniestros. Sirven para ubicar siniestros, reportes y activaciones. |
| `compartido.ciclovias_fuente` | El JSON de OpenStreetMap completo, tal cual, con su fecha de corte. |
| `compartido.ciclovias` | Una fila por vía (2.448): `tipo` (`ciclovia` o `cruce`), nombre, etiquetas de OpenStreetMap, nodos, coordenadas, `riesgo` (vacío hasta calcularlo) y el rectángulo que la contiene (`min_lat`, `min_lon`, `max_lat`, `max_lon`). |

**`dashboard`**: solo del tablero.

| Tabla | Qué guarda |
|---|---|
| `dashboard.usuarios` | Usuarios del dashboard y los que inician sesión: nombre, correo (único, en minúsculas), `rol` (`admin` administra usuarios, `lector` solo consulta), `entidad` (opcional) `contrasena_cifrada` (scrypt; vacía = no puede entrar todavía) y `debe_cambiar_contrasena` (`true` si la contraseña la puso otra persona). Empieza vacía: el primer administrador lo crea la API. |
| `dashboard.restablecimientos_contrasena` | Enlaces para restablecer la contraseña: usuario, hash del token, vencimiento y cuándo se usó. |
| `dashboard.siniestros` | Los 11.573 siniestros del anuario 2025: código del anuario como `id`, fecha y hora, lugar (dirección), localidad, coordenadas, gravedad, clase y tipo de vehículo. |
| `dashboard.actores_viales` | Las 28.029 personas de esos siniestros: condición (`conductor`, `motociclista`, `ciclista`, `pasajero`, `peaton`), gravedad (`ileso`, `herido`, `muerto`), sexo y edad. |

**`movil`**: solo de la app.

| Tabla | Qué guarda |
|---|---|
| `movil.usuarios` | Ciudadanos de la app (nombre, correo único, `fecha_nacimiento`, `genero` y `contrasena_cifrada`). Son los autores de los reportes, activaciones y viajes. Al eliminar la cuenta (`DELETE /me`) la base borra en cascada sus datos personales (viajes con su recorrido GPS, preferencias, contactos, respuestas, códigos, constancias y sesiones cerradas) y deja sin autor sus reportes y activaciones (`ON DELETE SET NULL`). La contraseña se guarda cifrada con scrypt y nunca en texto plano. **Vacía**: no hay ciudadanos de prueba, se crean con `POST /auth/register`. |
| `movil.preferencias` | Lo que el ciudadano configura en la app (tema, avatar, avisos de reportes cercanos, voz y notificaciones de ruta), una fila por ciudadano, para que al entrar desde otro celular todo quede igual. Los sí o no van como el texto `'true'`/`'false'`. Se borra junto con su ciudadano. |
| `movil.contactos_emergencia` | Contactos de emergencia del ciudadano (máximo 3): `nombre`, `parentesco`, `telefono` (celular colombiano solo con números), `correo`, `estado` (`pendiente`, `aceptado` o `rechazado`), `color` (0, 1 o 2), `orden` y su invitación por correo (`invitacion_hash`, solo el hash del enlace; `invitacion_enviada_en`, `invitacion_vence_en`, `respondido_en`). Se borran junto con su ciudadano. |
| `movil.respuestas_reporte` | Respuestas a "¿sigue ahí?" sobre reportes de otras personas: `reporte_id` (→ `compartido.reportes`), `usuario_id`, `respuesta` (`sigue_ahi` o `ya_no_esta`) y `respondido_en`; una por ciudadano y reporte. Se borran junto con su reporte o su ciudadano. |
| `movil.sesiones_cerradas` | Hash de los tokens de la app de las sesiones que el ciudadano cerró (`POST /auth/logout`) y cuándo vence cada token; esas filas se limpian al vencer. |
| `movil.viajes` | Viajes del ciudadano: `tipo_vehiculo` (`bicicleta`, `bicicleta_electrica`, `patineta_electrica`, `patineta` u `otro`), `estado` (`en_curso` o `finalizado`), fechas de inicio y de fin, y lo que se calcula al finalizar: `distancia_m` (metros recorridos), `duracion_s` (segundos que duró) y `cantidad_reportes` (reportes que el ciudadano envió durante el viaje). Un índice único en la base garantiza **un solo viaje en curso por ciudadano**. |
| `movil.puntos_viaje` | Puntos GPS del recorrido de cada viaje; el primero es la salida. Se borran junto con su viaje. |

**Cómo se ubica un evento de la app.** La app solo manda latitud y longitud. Al guardar, la base le asigna el **lugar conocido más cercano** (función `compartido.lugar_mas_cercano`), y ese lugar trae su localidad. Así el dashboard puede filtrar por localidad y agrupar el botón de pánico por ubicación.

Cada producto lee y escribe con sus propios adaptadores (`infrastructure/`); ninguno importa código del otro. Todos usan la misma conexión (`DATABASE_URL`) y escriben el esquema delante de cada tabla (por ejemplo `compartido.reportes`).

Los scripts están en `infra/postgres/` y solo se ejecutan cuando el volumen está vacío:

- **`01-esquema.sql`** crea los tres esquemas, sus tablas, restricciones e índices.
- **`02-datos.sql`** carga las 20 localidades y el **Anuario de Siniestralidad Vial 2025** desde `datos/anuario-siniestros.csv` y `datos/anuario-actores-viales.csv`, y crea los 3 usuarios del dashboard (los únicos datos de prueba, para el login). No hay datos inventados: **reportes, botón de pánico, falsos positivos, viajes (usuarios de micromovilidad) y ciudadanos de la app quedan en cero** hasta que existan datos reales.

**Datos del anuario.** Los dos CSV son las columnas que usa la base, copiadas tal cual del Excel del anuario (hojas *Siniestros* y *Actor vial*); `02-datos.sql` hace la conversión:

| Anuario | Base |
|---|---|
| `Codigo_Siniestro`, `Fecha_Siniestro` + `Hora_Siniestro` + `Min_Siniestro` | `siniestros.id`, `ocurrido_en` |
| `Localidad` (`KENNEDY`, `ENGATIVÁ`…) | `localidad_id` con el código oficial (un siniestro del anuario no trae localidad y sale como *Sin localidad*) |
| `Latitud`, `Longitud` con coma decimal | `latitud`, `longitud` |
| `Gravedad_indicador_30d`: `Con Muertos`, `Con Heridos` | `gravedad`: `con_muertos`, `con_heridos` |
| `Clase_Siniestro`: `Choque`, `Atropello`, `Caida de ocupante`, `Volcamiento`, `Otro` | `clase`: `choque`, `atropello`, `caida`, `volcamiento`, `otro` |
| `Con_Bicicleta` = `SI` | `tipo_vehiculo` = `bicicleta`; los demás quedan en `otro` (el anuario no distingue bicicleta eléctrica ni patinetas, así que esos tipos dan cero) |
| *Actor vial*: `Condicion`, `Gravedad_Indicador_30d`, `Sexo`, `Edad` | `actores_viales`; la gráfica de sexo y edad cuenta los heridos y muertos que traen sexo y edad |

Para cargar un anuario nuevo, exporta esas mismas columnas a los dos CSV y vuelve a crear la base (`docker compose down -v`).
- **`03-ciclovias.sql`** carga `datos/ciclovias-osm.json`.

Para **borrar todo y volver a cargarlo**: `docker compose down -v` y luego `docker compose up -d`.

**Actualizar las ciclovías con un JSON nuevo** (sin tocar los demás datos): reemplaza `infra/postgres/datos/ciclovias-osm.json` por el nuevo export de Overpass (con `out geom`, para que traiga `bounds` y `geometry`) y corre:

```bash
docker compose exec postgres psql -U safepath -d safepath -f /docker-entrypoint-initdb.d/03-ciclovias.sql
```

## 4. Endpoints del tablero

Todos son `GET`, cuelgan de `http://localhost:3001/api/dashboard/v1/tablero` y responden JSON en `snake_case`. Piden el token del login (cualquiera de los dos roles).

**Filtros** (query string, todos opcionales; los mismos para cualquier endpoint):

| Parámetro | Ejemplo | Qué hace |
|---|---|---|
| `mes_desde`, `mes_hasta` | `2025-01`, `2025-12` | Rango de meses (formato `AAAA-MM`). Sin ellos: los últimos 3 meses **hasta el último mes que tiene datos** en las fuentes elegidas (hoy, octubre a diciembre de 2025), así el tablero nunca abre vacío. Si llega solo `mes_desde`, el final es el mes actual. |
| `localidad_id` | `8` o `8,10` | Una o varias localidades (los ids salen de `/filtros`). |
| `tipo_vehiculo` | `bicicleta` o `bicicleta,patineta` | Uno o varios de: `bicicleta`, `bicicleta_electrica`, `patineta_electrica`, `patineta`, `otro`. Aplica a siniestros, usuarios, reportes, falsos positivos y botón de pánico. |
| `fuente` | `anuario` o `anuario,app` | Una o las dos: `anuario` (Anuario de Siniestralidad de la Secretaría de Movilidad) y `app` (app móvil). Cada gráfica tiene su fuente: **anuario** → tarjeta de siniestros, mapa, lugares, horas, tendencia y sexo y edad; **app** → usuarios, reportes, botón de pánico y falsos positivos. Las gráficas de una fuente no elegida responden en cero. Sin `fuente`, o con las dos, salen todas combinadas. |

**Varios valores en un filtro.** `localidad_id`, `tipo_vehiculo` y `fuente` aceptan uno o varios valores, repetidos o separados por comas (también se pueden mezclar):

```
?tipo_vehiculo=bicicleta&tipo_vehiculo=patineta&localidad_id=8,10
```

- Dentro de un filtro los valores se suman (**o**): `bicicleta,patineta` trae siniestros de bicicleta **o** de patineta.
- Entre filtros distintos se combinan (**y**): el ejemplo trae los de las localidades 8 **o** 10, y de esas, los de bicicleta **o** patineta.
- Un solo valor funciona igual que siempre.
- Los **meses** son un rango continuo (`mes_desde` a `mes_hasta`): para ver dos meses seguidos, `mes_desde=2025-08&mes_hasta=2025-09`.
- Los mismos filtros sirven en `/tablero/exportar`, donde la hoja *Filtros aplicados* los muestra separados por coma.

Un filtro mal escrito responde `400` con el motivo, y basta con que **uno** de los valores de la lista sea inválido.

| Parte del mockup | Endpoint | Qué devuelve |
|---|---|---|
| Selectores de filtros | `/filtros` | `localidades` (`id`, `nombre`), `tipos_vehiculo`, `fuentes`, `primer_mes` / `ultimo_mes` (`AAAA-MM`, el rango con datos de todas las fuentes) y `periodos` con ese mismo rango por fuente: `{"anuario":{"primer_mes","ultimo_mes"},"app":{...}}` (`null` si una fuente no tiene datos) |
| Tarjeta Siniestros | `/tarjetas/siniestros` | `valor`, `valor_periodo_anterior`, `variacion_porcentual`, `serie_semanal` (para la minigráfica) |
| Tarjeta Usuarios de micromovilidad | `/tarjetas/usuarios` | igual que la anterior |
| Tarjeta Reportes | `/tarjetas/reportes` | igual que la anterior |
| Tarjeta Botón de pánico | `/tarjetas/boton-panico` | igual que la anterior |
| Tarjeta Falsos positivos | `/tarjetas/falsos-positivos` | igual que la anterior, más `porcentaje_de_reportes` |
| Mapa de siniestros | `/mapa-siniestros` | `siniestros` (puntos con `gravedad`, `clase`, `tipo_vehiculo`, `ocurrido_en`). Las ciclovías del mapa salen de `/api/dashboard/v1/ciclovias` (ver sección 5). |
| Lugares con más siniestros | `/lugares-con-mas-siniestros` | Top 5: `posicion`, `lugar`, `localidad`, `franja_pico`, `total` |
| Siniestros por hora del día | `/siniestros-por-hora` | 24 barras: `hora`, `franja`, `total` |
| Tendencia mensual | `/tendencia-mensual` | `anio_actual`, `anio_anterior`, `meses_filtrados` y 12 `meses` y `serie` con un `{mes, total}` por **cada mes del rango pedido** aunque abarque varios años (en `0` los meses sin datos), además de los 12 `meses` con `total_anio_actual` y `total_anio_anterior` (`null` si el mes aún no tiene datos) |
| Siniestros por sexo y edad | `/siniestros-por-sexo-y-edad` | `total_mujer`, `total_hombre` y `rangos` (`0-17` … `60+`) con `mujer` y `hombre` |
| Usuarios por tipo | `/usuarios-por-tipo` | `total` y `tipos` (`tipo_vehiculo`, `total`). Cuenta los **ciudadanos distintos que hicieron al menos un viaje en la app** con ese vehículo en el periodo (si alguien usó dos vehículos cuenta en cada uno). La tarjeta *Usuarios* (`/tarjetas/usuarios`) usa el mismo conteo, así que su `valor` es igual a este `total`. |
| Top 5 alertas | `/top-alertas` | `total_alertas` (todas las del periodo y filtros) y `top`: hasta 5 `{subcategoria, categoria, total, porcentaje}` de mayor a menor (`porcentaje` sobre `total_alertas`, 1 decimal). Sin alertas: `total_alertas: 0` y `top: []` |
| Botón de pánico | `/boton-panico` | `total`, `lugares` (círculos del mapa con coordenadas y `total`) y `top_ubicaciones` (las 5 primeras) |
| Reportes | `/reportes` | `total`, `puntos` (mapa) y `por_categoria` |
| Falsos positivos | `/falsos-positivos` | `total`, `porcentaje_de_reportes`, `por_motivo` (`motivo`, `total`, `porcentaje`) y `evolucion_mensual` (12 meses) |
| Créditos de los datos | `/creditos` | `fuentes`: una por fuente externa (`anuario` y `ciclovias`) con `nombre`, `entidad`, `enlace` oficial, `licencia`, `enlace_licencia` y `fecha_corte` (`AAAA-MM-DD`, último dato cargado) |

Las franjas horarias son `madrugada` (0–6), `manana` (6–12), `tarde` (12–18) y `noche` (18–24).
La API acepta peticiones desde otro origen (CORS), así que el frontend puede llamarla desde su propio puerto. Para limitarlo a una sola dirección, pon `CORS_ORIGIN=http://localhost:5173` (o la que corresponda) en `.env`.

### Exportar KPIs a Excel (botón *Exportar*)

`GET /api/dashboard/v1/tablero/exportar` descarga un archivo `.xlsx` con los KPIs que el usuario elija. Usa los **mismos filtros** que el resto del tablero (`mes_desde`, `mes_hasta`, `localidad_id`, `tipo_vehiculo`, `fuente`) y los mismos casos de uso, así que las cifras del Excel son exactamente las de la pantalla.

El parámetro `kpis` es obligatorio y se puede mandar repetido (`?kpis=a&kpis=b`) o separado por comas (`?kpis=a,b`):

| KPI (`kpis=`) | Hoja que genera | Qué trae |
|---|---|---|
| `tarjeta_siniestros` | Tarjeta Siniestros | Valor, período anterior, variación y serie semanal |
| `tarjeta_usuarios` | Tarjeta Usuarios | Igual que la anterior |
| `tarjeta_reportes` | Tarjeta Reportes | Igual que la anterior |
| `tarjeta_boton_panico` | Tarjeta Botón de pánico | Igual que la anterior |
| `tarjeta_falsos_positivos` | Tarjeta Falsos positivos | Igual que la anterior más el % de los reportes |
| `mapa_siniestros` | Mapa de siniestros | Un siniestro por fila: fecha, coordenadas, gravedad, clase y vehículo |
| `lugares_con_mas_siniestros` | Lugares con más siniestros | Top 5 con su franja pico |
| `siniestros_por_hora` | Siniestros por hora | Las 24 horas con su franja |
| `tendencia_mensual` | Tendencia mensual | Los 12 meses del año actual contra el anterior |
| `siniestros_por_sexo_y_edad` | Siniestros por sexo y edad | Totales y por rango de edad |
| `usuarios_por_tipo` | Usuarios por tipo | Total y por tipo de vehículo |
| `top_alertas` | Top 5 alertas | Total de alertas y las 5 subcategorías más reportadas (posición, subcategoría, categoría, total y porcentaje) |
| `boton_panico` | Botón de pánico | Total y activaciones por lugar |
| `reportes` | Reportes | Total, por categoría y cada reporte del mapa |
| `falsos_positivos` | Falsos positivos | Total, por motivo y evolución mensual |

El archivo siempre trae una primera hoja **Filtros aplicados** (período, localidad, vehículo y fuente usados, y las hojas incluidas), y después una hoja por KPI, en el orden de la tabla anterior aunque se pidan desordenados. Se llama `kpis_<mes desde>_<mes hasta>.xlsx`.

**Solo el Administrador puede exportar** (`403` con el rol Usuario, `401` sin token válido).

**Columnas de los filtros en cada hoja**, para saber a qué localidad, vehículo o fuente corresponde cada número:

- **Hojas de registros uno por uno** (*Mapa de siniestros* y la sección *Reportes en el mapa*): cada fila trae `Localidad`, `Tipo de vehículo` y `Fuente` (la fuente se llama *Secretaría Distrital de Movilidad* o *App*, también en *Filtros aplicados*). Los reportes traen también `Mes`; en los siniestros el mes ya está en la fecha y hora.
- **Hojas agregadas** (tarjetas, *Lugares con más siniestros*, *Siniestros por hora*, *Tendencia mensual*, *Siniestros por sexo y edad*, *Usuarios por tipo*, *Botón de pánico*, *Falsos positivos* y las secciones agregadas de *Reportes*): si un filtro tiene **más de un valor**, los resultados se calculan por separado para cada valor y se agrega su columna al principio (`Localidad`, `Tipo de vehículo` y/o `Fuente`). Por ejemplo, con Chapinero y Ciudad Bolívar sale una fila por localidad y rango de edad. Con varios filtros de varios valores sale una fila por cada combinación. Si la sección ya trae esa columna (como `Localidad` en *Lugares con más siniestros*), no se repite.
- Con **0 o 1 valor** en un filtro, las hojas agregadas quedan igual que antes (ese valor ya aparece en *Filtros aplicados*).

```bash
curl -H "Authorization: Bearer <access_token del Administrador>" -o kpis.xlsx "http://localhost:3001/api/dashboard/v1/tablero/exportar?kpis=tarjeta_siniestros&kpis=siniestros_por_hora&mes_desde=2025-08&mes_hasta=2025-10"
```

Errores: `401` sin token válido, `403` con el rol Usuario y `400` si falta `kpis`, algún KPI no existe, un filtro es inválido o el rango de meses está al revés. La API expone la cabecera `Content-Disposition` por CORS, así que el frontend puede leer el nombre del archivo; si hace `fetch`, recibe el archivo con `respuesta.blob()`. En Swagger el resultado aparece como un enlace *Download file*.

### Usuarios del dashboard

Cuelgan de `http://localhost:3001/api/dashboard/v1/usuarios` y responden en `snake_case`. **Solo el Administrador** puede usarlos: `401` sin token válido y `403` con el rol Usuario.

| Método y ruta | Para qué | Datos que recibe |
|---|---|---|
| `GET /usuarios` | Listar usuarios (cada uno con `entidad` y `ultimo_ingreso`, la fecha de su último inicio de sesión o `null`) | Opcional: `?rol=admin` o `?rol=lector` |
| `GET /usuarios/:id` | Ver un usuario | — |
| `POST /usuarios` | Crear un usuario (`201`) | Cuerpo: `nombre_completo`, `correo`, `rol`, `contrasena` (obligatoria, con las reglas de contraseña) y opcional `entidad` |
| `PATCH /usuarios/:id` | Editar nombre, correo, rol, entidad o asignar una contraseña (solo los campos que se envíen) | Cuerpo: cualquiera de `nombre_completo`, `correo`, `rol`, `entidad`, `contrasena` |
| `DELETE /usuarios/:id` | Eliminar un usuario (`204`, sin cuerpo) | — |

Errores: datos inválidos o `PATCH` sin campos responden `400`; un id que no existe, `404`; un correo que ya usa otro usuario, `409` con `{"codigo":"CORREO_DUPLICADO",...}`.

## 5. Endpoint de ciclovías (dashboard y app móvil)

Un mismo caso de uso (`src/common/modules/ciclovias/`) con una puerta en cada BFF. Devuelve solo las vías que tocan la parte del mapa que el usuario ve en pantalla, para no mandar la ciudad completa en cada petición.

| Producto | Endpoint | Parámetros |
|---|---|---|
| Dashboard | `GET /api/dashboard/v1/ciclovias` | `min_lat`, `min_lon`, `max_lat`, `max_lon` (obligatorios) y `tipo` (opcional) |
| App móvil | `GET /api/mobile/v1/ciclovias` | `minLat`, `minLon`, `maxLat`, `maxLon` (obligatorios) y `tipo` (opcional) |

- Las cuatro esquinas son las del mapa visible (en Leaflet, `map.getBounds()`); se pide de nuevo cada vez que el usuario mueve el mapa o cambia el zoom.
- `tipo`: `ciclovia` o `cruce`. Sin él llegan los dos; cada vía trae su `tipo` para dibujar los cruces con otro estilo.
- Esquinas fuera del planeta, mínimo mayor que el máximo o parámetros de más responden `400`.

```bash
curl "http://localhost:3001/api/mobile/v1/ciclovias?minLat=4.66&minLon=-74.06&maxLat=4.68&maxLon=-74.04"
```

Respuesta (recortada):

```json
{"total":34,"ciclovias":[{"id":24437178,"tipo":"ciclovia","nombre":null,"riesgo":null,"nodos":[265596896,12596010822],"coordenadas":[[4.6729127,-74.0539053],[4.6728981,-74.0538459]]}]}
```

| Campo | Qué es |
|---|---|
| `total` | Cuántas vías tocan la zona. |
| `id` | Id de la vía en OpenStreetMap. |
| `tipo` | `ciclovia` o `cruce`. |
| `nombre` | Nombre de la vía; `null` si OpenStreetMap no lo tiene (la mayoría). |
| `riesgo` | `null` hasta que se calcule (luego `bajo`, `medio` o `alto`). |
| `nodos` | Ids de OpenStreetMap de cada punto; un mismo id en dos vías significa que se conectan. |
| `coordenadas` | Puntos de la línea como `[latitud, longitud]`, en el mismo orden que `nodos` (se dibujan directo con `L.polyline`). |

Los datos son de © OpenStreetMap (licencia ODbL): el mapa debe mostrar ese crédito.

## 6. Endpoints de la app móvil

Todos cuelgan de `http://localhost:3001/api/mobile/v1` y responden en `camelCase`. Los reportes y activaciones se guardan en las tablas maestras del esquema `compartido`, así que **aparecen de inmediato en las gráficas del dashboard**.

**Sesión y token.** `POST /auth/register` y `POST /auth/login` entregan un `accessToken` (JWT firmado con `JWT_SECRET`, dura 7 días). Todas las rutas de `/reports`, `/sos` y `/trips` lo piden en el encabezado `Authorization: Bearer <token>` y **el ciudadano sale del token**: ya no se manda `usuarioId` en el cuerpo ni en la url, y cada ciudadano ve y modifica solo lo suyo. Sin token, o con uno inválido o vencido, responde `401` con `TOKEN_INVALIDO`. `/auth/*` y `/ciclovias` no piden token. `/routes` sí lo pide, igual que `/trips`. **No hay ciudadanos de prueba**: crea uno con `/auth/register`.

| Método y ruta | Para qué | Datos que recibe |
|---|---|---|
| `POST /auth/register` | Crear la cuenta del ciudadano y dejarlo con sesión abierta (201) | Cuerpo: `nombreCompleto`, `correo`, `contrasena` (8 a 72 caracteres), `fechaNacimiento` (`AAAA-MM-DD`, mayor de 18 años) `genero` (`femenino`, `masculino`, `no_binario` o `prefiero_no_decirlo`) y `aceptaTerminos` (debe ser `true`; sin aceptar los términos y condiciones responde `400` y no crea la cuenta). Ya no existe `telefono` y mandarlo responde `400` |
| `POST /auth/login` | Iniciar sesión (200) | Cuerpo: `correo` y `contrasena` |
| `POST /auth/verify-email` | Verificar el correo con el **código de 4 dígitos** que llegó al registrarse; devuelve la sesión (200) | Cuerpo: `correo` y `codigo` |
| `POST /auth/resend-code` | Reenviar el código de verificación; no se envía otro antes de un minuto (202, responde igual exista o no el correo) | Cuerpo: `correo` |
| `POST /auth/forgot-password` | Pedir el **código de 4 dígitos** para restablecer la contraseña; llega al correo y dura 15 minutos (202, responde igual exista o no el correo) | Cuerpo: `correo` |
| `POST /auth/reset-password` | Cambiar la contraseña con el código del correo; el código sirve una sola vez (200) | Cuerpo: `correo`, `codigo` (4 dígitos) y `contrasenaNueva` (8 a 72 caracteres) |
| `POST /auth/logout` 🔒 | **Cerrar sesión en el servidor**: ese token deja de servir (204); las sesiones de otros celulares siguen abiertas | — |
| `GET /me` 🔒 | **Mi perfil**: nombre, correo, fecha de nacimiento, género, si verificó el correo y el **número real de reportes** | — |
| `PATCH /me` 🔒 | Cambiar el **nombre** en la cuenta; responde el perfil como quedó | Cuerpo: `nombreCompleto` |
| `DELETE /me` 🔒 | **Eliminar la cuenta** y los datos personales (204, no se puede deshacer) | — |
| `GET /semaforos` 🔒 | **Semáforos de las ciclorrutas** de la zona visible del mapa, listos para dibujar | Obligatorios: `?minLat=4.66&minLon=-74.07&maxLat=4.68&maxLon=-74.04` |
| `GET /mapa-calor` 🔒 | **Mapa de calor** de toda la ciudad con los siniestros del anuario y los reportes de los últimos 90 días, listo para dibujar | — |
| `GET /noticias` 🔒 | **Noticias reales de micromovilidad** de medios de Colombia (últimos 30 días), clasificadas en seguridad, movilidad u otras | Opcional: `?categoria=seguridad` |
| `GET /me/preferencias` 🔒 | **Preferencias** guardadas en la cuenta del ciudadano (o las de por defecto si nunca guardó nada) | — |
| `PATCH /me/preferencias` 🔒 | Cambiar **solo** las preferencias que se mandan; responde todas como quedaron | Cuerpo: cualquiera de `tema`, `avatar`, `alertas`, `voz`, `notificacionesRuta` |
| `GET /me/contactos` 🔒 | **Contactos de emergencia** de la cuenta en su orden | — |
| `POST /me/contactos` 🔒 | Agregar un contacto (queda `pendiente`, con el primer color libre y al final; máximo 3) y **enviarle la invitación por correo** (201) | Cuerpo: `nombre`, `telefono`, `correo` y `parentesco` opcional |
| `PATCH /me/contactos/:id` 🔒 | Cambiar solo los datos que se mandan de un contacto; si cambia el correo se le envía una invitación nueva | Cuerpo: cualquiera de `nombre`, `parentesco`, `telefono`, `correo` |
| `POST /me/contactos/:id/reenviar` 🔒 | Volver a enviar la invitación a un contacto que no ha contestado (202) | — |
| `PUT /me/contactos/orden` 🔒 | Cambiar el orden (el primero sale primero en el SOS) | Cuerpo: `ids` con todos los contactos en el orden nuevo |
| `DELETE /me/contactos/:id` 🔒 | Borrar un contacto (204) | — |
| `GET /invitaciones/:token` | **Página web** que abre el contacto desde el correo (Acepto / No acepto) para confirmar; no pide token | `?respuesta=acepto` o `rechazo` |
| `POST /invitaciones/:token` | Guarda la respuesta del contacto (formulario de esa página) y muestra el resultado | Formulario: `respuesta` |
| `POST /reports` 🔒 | Crear un reporte ciudadano (nace `recibido`) | Cuerpo: `categoria`, `subcategoria`, `tipoVehiculo`, `latitud`, `longitud` y `descripcion` opcional (máx. 500) |
| `GET /reports` 🔒 | Listar **mis** reportes, los más recientes primero (máx. 100) | Opcionales: `?categoria=seguridad&subcategoria=robo` |
| `GET /reports/en-mapa` 🔒 | **Reportes de todas las personas** en la zona del mapa (últimos 7 días) con cuántas dicen que **sigue ahí** o que **ya no está** | Obligatorios: `?minLat=4.63&minLon=-74.1&maxLat=4.68&maxLon=-74.04` |
| `POST /reports/:id/respuestas` 🔒 | Contestar **"¿sigue ahí?"** sobre un reporte de otra persona (200) | Cuerpo: `respuesta` (`sigue_ahi` o `ya_no_esta`) |
| `GET /reports/:id` 🔒 | Ver uno de mis reportes | — |
| `GET /routes` 🔒 | Calcular la **ruta segura**, la **equilibrada** y la **rápida** entre dos puntos | Obligatorios: `?origenLat=4.6486&origenLon=-74.0818&destinoLat=4.6702&destinoLon=-74.0623` |
| `GET /routes/recalcular` 🔒 | **Recalcular la ruta** desde donde está el ciudadano cuando se sale de ella, con el mismo tipo que venía siguiendo | Obligatorios: `?actualLat=4.6553&actualLon=-74.0779&destinoLat=4.6702&destinoLon=-74.0623&tipo=segura` |
| `POST /sos` 🔒 | Activar el botón de pánico (nace `activa`) | Cuerpo: `tipoVehiculo`, `latitud`, `longitud` |
| `GET /sos` 🔒 | Listar **mis** activaciones, las más recientes primero (máx. 100) | Opcional: `?estado=activa` |
| `PATCH /sos/:id/cancelar` 🔒 | Cancelar una de mis activaciones que sigue activa | — |
| `POST /trips` 🔒 | Iniciar un viaje desde la ubicación actual (201, nace `en_curso`) | Cuerpo: `latitud`, `longitud` y `tipoVehiculo` (`bicicleta`, `bicicleta_electrica`, `patineta_electrica`, `patineta` u `otro`) |
| `POST /trips/:id/puntos` 🔒 | Agregar un punto GPS al recorrido de un viaje en curso (201) | Cuerpo: `latitud`, `longitud` |
| `PATCH /trips/:id/finalizar` 🔒 | Cerrar el viaje y calcular los metros recorridos, los segundos que duró y cuántos reportes envió el ciudadano mientras tanto | — |
| `GET /trips` 🔒 | Listar **mis** viajes, los más recientes primero (máx. 100) | — |
| `GET /trips/:id` 🔒 | Ver uno de mis viajes con todo su recorrido (`puntos`) | — |
| `GET /ciclovias` | Ciclovías de la zona del mapa (ver sección 5) | `minLat`, `minLon`, `maxLat`, `maxLon` y `tipo` opcional |

**Categorías de reporte.** En la app el ciudadano elige primero la categoría principal y luego una de sus subcategorías; se guardan las dos. El dashboard **solo muestra la categoría principal**: en `/tablero/reportes` cada categoría suma todas sus subcategorías y siempre salen las cuatro, aunque alguna esté en cero.

| `categoria` (la que ve el dashboard) | `subcategoria` (la que elige el ciudadano en la app) |
|---|---|
| `danos_en_la_via` (Daños en la vía) | `hueco`, `obra`, `via_cerrada` |
| `transito` (Tránsito) | `accidente`, `semaforo_danado` |
| `seguridad` (Seguridad) | `robo`, `poca_luz`, `policia` |
| `otro` (Otro) | `otro` (la app no muestra opciones; el detalle va en `descripcion`) |

Una subcategoría que no es de su categoría (por ejemplo `seguridad` + `hueco`) responde `400` con `REPORTE_INVALIDO`.

🔒 = pide token.

**Rutas.** `GET /routes` devuelve `{ riesgoDisponible, rutas: [segura, equilibrada, rapida] }` (en ese orden, el mismo en que la app las muestra). Cada ruta trae `distanciaM`, `duracionS` (segundos estimados en bicicleta, a 15 km/h en ciclovía), `porcentajeEnCiclovia`, `coordenadas` (`[latitud, longitud]` desde el origen hasta el destino, para dibujarlas como una línea en el mapa) y `pasos` (la salida, cada giro `derecha`, `izquierda` o `giro_en_u`, y la llegada; cada paso trae su ubicación y `distanciaDesdeInicioM`, así que "en 1,6 km gira a la derecha" es ese valor menos lo que ya recorrió el ciudadano).

**Recalcular la ruta.** Cuando el ciudadano se sale de la ruta (por ejemplo, si lleva unos segundos a más de 40 m de la línea), la app llama `GET /routes/recalcular` con su ubicación actual (`actualLat`, `actualLon`), el mismo destino y el `tipo` que venía siguiendo (`segura`, `equilibrada` o `rapida`). Responde `{ ruta, riesgoDisponible }` con **una sola ruta** de ese tipo, con la misma forma de las de `GET /routes`, que empieza donde está el ciudadano; la app solo cambia la línea y los pasos, sin volver a preguntar. Se calcula igual que `GET /routes`, así que la ruta segura sigue evitando las calles con siniestros. Si ya está a menos de 30 m del destino responde 400 `RUTA_INVALIDA`: en ese caso ya llegó. Decidir cuándo se salió de la ruta lo hace la app, que es la que sigue el GPS.

- **Cómo se calcula.** Las rutas van por la red de **ciclovías de OpenStreetMap** (`compartido.ciclovias`) con el algoritmo de Dijkstra. La **rápida** minimiza el tiempo, la **equilibrada** minimiza el promedio de las dos cosas y la **segura** minimiza los metros ponderados: la ciclovía cuenta 1, cruzar una calle 1,3 y ir por calle normal 1,6, y además un tramo de riesgo `medio` se multiplica por 1,6 y uno `alto` por 3. (Esto es lo que se usa cuando no hay llave de Google o Google no responde; con la llave, ver más abajo.)
- **Las tres rutas se distinguen solo si hay caminos distintos.** `compartido.ciclovias.riesgo` ya está calculado con el anuario (ver más abajo), así que la segura esquiva los tramos de riesgo alto. Aun así, en una ciudad las alternativas reales de un mismo viaje suelen ser casi la misma calle; cuando coinciden, las tres rutas son iguales.
- **Límites.** Solo hay ruta si el origen y el destino están a menos de **600 metros** de una ciclovía (`RUTA_FUERA_DE_COBERTURA`) y si las ciclovías de los dos lados se conectan (`RUTA_SIN_CAMINO`). Las ciclovías de OpenStreetMap están en 209 grupos sueltos, así que se unen con tramos por calle normal cuando están a menos de 300 metros (enlaces en línea recta, no siguen la calle real). Con los datos reales de Bogotá, de 200 pares de puntos al azar entre 3 y 10 km, el **91 %** tuvo ruta, el recorrido midió en mediana **1,45 veces** la línea recta y cada consulta tardó unos 20 ms.
- Origen y destino a menos de 30 metros responden `400` con `RUTA_INVALIDA`.
- **Riesgo interno con el anuario.** `compartido.ciclovias.riesgo` se calcula con los siniestros del Anuario de Siniestralidad Vial (`infra/postgres/05-riesgo-ciclovias.sql`): un siniestro cuenta para una vía si ocurrió a 40 m o menos de alguno de sus tramos; pesa 1, ×2 si hubo bicicleta y ×3 si hubo muertos; el puntaje es esa suma por kilómetro (una vía de menos de 200 m se mide como de 200). Sin siniestros cerca es `bajo`; entre las vías con siniestros, el 40 % más alto es `medio` y el 15 % más alto es `alto`. Este riesgo por ciclovía se usa en la red de ciclovías (cuando no hay llave de Google) y para escoger a qué ciclovías desviar una ruta; con Google, el riesgo de cada ruta sale de los siniestros junto a toda la ruta (ver arriba). **El riesgo no sale hacia el mapa de la app**: `GET /ciclovias` móvil ya no lo devuelve y `/routes` solo manda `riesgoDisponible`. Para recalcularlo: `docker compose exec -T postgres psql -U safepath -d safepath -f /docker-entrypoint-initdb.d/05-riesgo-ciclovias.sql` (también después de recargar `03-ciclovias.sql`, que borra el riesgo).

**Semáforos.** `GET /semaforos` devuelve `{ total, semaforos: [{ id, latitud, longitud }] }` de la zona del mapa que se manda (los mismos `minLat`, `minLon`, `maxLat`, `maxLon` de `/ciclovias`). El JSON también dice si el semáforo tiene luz para ciclistas o botón, pero casi siempre viene vacío o en falso, así que no se guarda. Salen de `infra/postgres/datos/semaforos-osm.json` (835 semáforos sobre ciclorrutas, © colaboradores de OpenStreetMap) y se cargan en `movil.semaforos` con `infra/postgres/04-semaforos.sql`, que se puede volver a correr para cargar un JSON nuevo. La app solo los dibuja.

**Reportes de otras personas y "¿sigue ahí?".** `GET /reports/en-mapa` recibe la zona visible del mapa (los mismos `minLat`, `minLon`, `maxLat`, `maxLon` de `/ciclovias`) y devuelve `{ total, reportes: [{ id, categoria, subcategoria, descripcion, latitud, longitud, creadoEn, votosSigueAhi, votosYaNoEsta, esMio, miRespuesta }] }` con los reportes de **todas las personas** de los últimos 7 días, los más recientes primero (máximo 200). No trae quién lo hizo: solo `esMio`, `true` si es del dueño del token (a él no se le pregunta). `votosSigueAhi` cuenta a quien lo reportó más las personas que dijeron que sigue ahí; `miRespuesta` es lo que ya contestó el dueño del token (`sigue_ahi`, `ya_no_esta` o `null`), para no preguntarle otra vez. No salen los que la entidad marcó `descartado` o `resuelto` ni los que la comunidad ya dijo que no están (al menos 3 "ya no está" y más que los "sigue ahí"). `POST /reports/:id/respuestas` con `{ "respuesta": "sigue_ahi" }` o `"ya_no_esta"` guarda la respuesta (una por persona y reporte: si contesta otra vez se cambia) y responde `{ id, votosSigueAhi, votosYaNoEsta, miRespuesta }`. Responder el reporte propio da 400 `REPORTE_PROPIO` y uno que no existe 404 `REPORTE_NO_ENCONTRADO`. Las respuestas se guardan en `movil.respuestas_reporte`; el dashboard no cambia.

**Mapa de calor.** `GET /mapa-calor` devuelve `{ total, puntos: [{ latitud, longitud, peso, radioM }] }` de toda la ciudad, ordenados de mayor a menor `peso` (de 0 a 1, igual que el `weight` de `HeatSpot` en la app). Junta en cuadros de unos 440 m los **siniestros del anuario** (vista `compartido.siniestros_viales`; con bicicleta pesan el doble y con muertos el triple) y los **reportes de ciudadanos de los últimos 90 días** que la entidad no descartó (`accidente` pesa 3, `robo` 2, `hueco`, `obra`, `via_cerrada`, `semaforo_danado` y `poca_luz` 1; `policia` y `otro` no cuentan). Cada mancha va en el centro de lo que pasó dentro de su cuadro, con `radioM` de 450 m; los cuadros con peso menor a 3 no salen y el cuadro del percentil 95 y los más cargados pesan 1. Con el anuario actual salen unas 1.300 manchas (unos 85 KB). No trae siniestros ni reportes sueltos. El anuario se guarda 10 minutos en memoria y los reportes se leen en cada consulta, así que un reporte nuevo se nota enseguida.

**Mi cuenta y cierre de sesión.** `GET /me` devuelve `{ id, nombreCompleto, correo, fechaNacimiento, genero, correoVerificado, cantidadReportes, creadoEn }`; `cantidadReportes` cuenta los reportes reales del ciudadano. `PATCH /me` con `{ "nombreCompleto": "..." }` cambia el nombre en la cuenta (de 1 a 120 caracteres; 400 `CIUDADANO_INVALIDO` si no) y responde el perfil; género, fecha de nacimiento y correo no se cambian (400 si se mandan). `POST /auth/logout` cierra la sesión en el servidor: guarda el hash del token en `movil.sesiones_cerradas` y ese token responde 401 en adelante, aunque alguien lo haya copiado; las sesiones de otros celulares siguen abiertas. `DELETE /me` elimina la cuenta, como prometen los términos: se borran la cuenta, los viajes con su recorrido GPS, preferencias, contactos de emergencia, respuestas a "¿sigue ahí?", códigos, constancias de los términos y sesiones; los **reportes y activaciones del botón de pánico se quedan sin autor** para que el tablero no pierda las cifras (el tablero no usa el autor; solo cuenta usuarios por sus viajes, así que deja de contarlo). Lo hace la base con sus claves foráneas. No se puede deshacer y no pide contraseña (la app pide marcar "Entiendo que no se puede deshacer"); el correo queda libre para registrarse otra vez. Para todo esto el `JwtAuthGuard` revisa en cada petición, con una sola consulta, que la cuenta exista y que esa sesión no esté cerrada: un token de una cuenta eliminada o de una sesión cerrada responde 401 `TOKEN_INVALIDO`.

**Noticias.** `GET /noticias` devuelve `{ total, noticias: [{ id, titulo, fuente, url, publicadoEn, categoria, tema }] }` con noticias **reales** de micromovilidad de los últimos 30 días, las más recientes primero (máximo 60). Salen del feed RSS público de **Google Noticias** para Colombia (gratis y sin llave) con varias búsquedas (micromovilidad, ciclorrutas, ciclistas, robo de bicicletas, patinetas y bicicletas eléctricas), y **solo de medios colombianos**: dominios `.co` (`.com.co`, `.gov.co`...) o una lista de medios colombianos con `.com` (El Tiempo y City Tv, Semana, El Espectador, Pulzo, Minuto30, El Colombiano, Vanguardia, Noticias Caracol, Noticias RCN, Blu Radio, Kienyke...) en `domain/medios-colombianos.ts`; Infobae, El País de España, El Comercio de Perú o medios de Uruguay no salen. El backend deja solo las que hablan de micromovilidad, junta la **misma historia** contada por varios medios para que salga **una sola vez** (la versión más reciente): compara las palabras importantes de los títulos (robo, hurto, asalto y atraco cuentan como la misma; las palabras raras pesan más que las comunes como "bici") y son la misma historia si comparten al menos 3 y el 40 % de su peso dentro de los 30 días del feed, o, si salieron el mismo día o el siguiente, al menos 2 palabras poco comunes (no robo, bici, moto, patineta ni años) y el 50 % del peso (`domain/misma-historia.ts`, medido con noticias reales: junta las decenas de notas de la placa para patinetas, las del mismo robo y las de la deuda de Tembici, no junta robos distintos y de la programación de la Ciclovía de cada domingo queda la más reciente) y las clasifica por palabras del título: `seguridad` (temas Robos, Siniestros, Seguridad vial), `movilidad` (Normas, Bicicletas compartidas, Obras y cierres, Ciclorrutas) u `otras` (General); `?categoria=` filtra como los botones de la pestaña. Se guardan **media hora en memoria** (la primera consulta tarda alrededor de 1 s y las siguientes son inmediatas) y si Google no responde se siguen mostrando las últimas que había. Trae título, medio (`fuente`), fecha y enlace, **no el texto**: el texto es de cada medio (derechos de autor), así que la app abre `url` **dentro de la app** con un visor web (WebView) y la persona lee la noticia completa sin salir. La clasificación y la detección de historias repetidas son por palabras del título: con un título muy distinto puede quedar alguna repetida o en otra categoría, y un medio colombiano nuevo con `.com` hay que agregarlo a la lista.

**Preferencias en la cuenta.** Para que al abrir la app en otro celular todo quede como el ciudadano lo dejó, la app guarda su configuración en el backend. `GET /me/preferencias` devuelve `{ tema, avatar, alertas: { reportesCercanos, sonido, vibracion, distanciaM }, voz, notificacionesRuta }` del dueño del token; si nunca guardó nada llegan los valores por defecto de la app (`sistema`, `flecha`, avisos sí, sonido no, vibración sí, 300 m, voz sí, notificaciones sí). `PATCH /me/preferencias` recibe **solo lo que cambió** (también dentro de `alertas`, por ejemplo `{ "alertas": { "sonido": true } }`), deja igual el resto y responde todas como quedaron. Opciones: `tema` `claro`, `oscuro` o `sistema`; `avatar` `vehiculo`, `flecha`, `chiva`, `tortuga`, `bicicleta`, `bicicleta_electrica` o `patineta`; `distanciaM` 100, 300 o 500. Otro valor o un campo que no existe responde 400. Se guardan en `movil.preferencias`. La app debe pedirlas con `GET` justo después de iniciar sesión y mandar un `PATCH` cada vez que la persona cambie algo.

**Contactos de emergencia en la cuenta.** Igual que las preferencias, para que estén en cualquier celular. Cada contacto es `{ id, nombre, parentesco, telefono, correo, estado, color }` y `GET /me/contactos` devuelve `{ contactos }` en el orden que eligió el ciudadano. Mismas reglas que el formulario de la app: nombre de 1 a 60 caracteres, parentesco opcional de hasta 30, celular colombiano de 10 números que empieza por 3 (se acepta con espacios, `300 123 4567`, y se guarda solo con números) y un correo válido; si no se cumplen responde 400 `CONTACTO_INVALIDO`. Máximo 3: un cuarto responde 400 `LIMITE_DE_CONTACTOS`. Un contacto nuevo queda `pendiente`, al final de la lista y con el primer color libre (0 coral, 1 azul, 2 amarillo), que no cambia aunque se reordene. Cada ciudadano solo ve y cambia los suyos: un contacto ajeno responde 404 `CONTACTO_NO_ENCONTRADO`, igual que uno que no existe. 

**Invitación por correo al contacto.** Al agregar un contacto (o cambiarle el correo) el backend le envía un correo con la misma cuenta SMTP de los códigos ("*Ana López* te invita a ser su contacto de emergencia en SafePath Twin") con dos botones, **Acepto** y **No acepto**. Cada botón abre `GET /invitaciones/:token`, una página sencilla donde el contacto confirma con un clic (`POST /invitaciones/:token`); el paso de confirmar existe porque Gmail y Outlook abren solos los enlaces de los correos para revisarlos y sin él una invitación se aceptaría o rechazaría sola. Al contestar, el contacto queda `aceptado` o `rechazado` y la app lo ve en `GET /me/contactos`: solo los `aceptado` salen en el botón SOS, y un `rechazado` queda en la lista para que la app le avise al ciudadano y luego lo borre con `DELETE` (no cuenta para el máximo de 3 ni ocupa color). El estado ya no se cambia desde la app (`PATCH` no acepta `estado`). El enlace es secreto (en la base solo queda su hash), vence en **7 días** y deja de servir al contestar o al reenviar; uno no válido muestra una página que lo explica. `POST /me/contactos/:id/reenviar` vuelve a enviar la invitación a un `pendiente` (400 `INVITACION_NO_PENDIENTE` si ya contestó y 400 `INVITACION_RECIEN_ENVIADA` antes de 60 segundos). Los enlaces usan `API_URL_PUBLICA` del `.env` (vacía usa `http://localhost:PORT`, que solo abre en el mismo computador): **en producción debe ser la dirección pública de la api** para que el contacto pueda abrirlos desde su celular. Sin `SMTP_HOST` no se envía nada y los dos enlaces quedan en el registro de la api.

**Términos y condiciones.** Al registrarse el ciudadano debe mandar `aceptaTerminos: true`. La cuenta queda con `movil.usuarios.acepto_terminos = 'true'` (en Adminer se ve `true`, que es el SÍ; los sí o no de `movil.usuarios` se guardan como el texto `'true'` o `'false'` para que no se vean como `t` o `f`, y un `CHECK` no deja guardar otro valor) y la constancia se guarda en la tabla `movil.aceptaciones_terminos` (`usuario_id`, `version_terminos` y `aceptado_en`, una fila por versión aceptada). La versión vigente es `VERSION_TERMINOS` en `src/mobile/modules/auth/domain/terminos.ts` (hoy `2026-10`, la "Última actualización: octubre de 2026" que muestra la app): cuando cambien los términos hay que subirla. El usuario y su constancia se guardan en una sola transacción. Las cuentas creadas antes de este cambio quedan con `acepto_terminos = 'false'` y sin constancia.

**Verificar el correo al registrarse.** `POST /auth/register` crea la cuenta, devuelve la sesión como siempre y **envía al correo un código de 4 dígitos** (15 minutos, un solo uso, bloqueo tras 5 intentos equivocados, solo se guarda su hash en `movil.verificaciones_correo`). La app lo escribe y llama `POST /auth/verify-email` con `correo` y `codigo`: marca `movil.usuarios.correo_verificado = 'true'` y devuelve `{ accessToken, ciudadano }`. Un código malo, vencido, usado o de un correo que no existe responde `400` con `VERIFICACION_INVALIDA`. `POST /auth/resend-code` lo reenvía. Hoy el inicio de sesión **no** exige tener el correo verificado (el campo queda guardado para exigirlo después).

**Los correos necesitan SMTP.** Tanto el código de verificación como el de restablecer contraseña solo salen por correo si el `.env` del backend tiene `SMTP_HOST` y los datos de la cuenta que envía (`SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, los mismos del dashboard). **Sin `SMTP_HOST` no se envía ningún correo**: el backend lo avisa al arrancar (`SMTP_HOST no esta configurado...`) y el código solo queda escrito en el registro de la API (`docker compose logs api`). Después de cambiar el `.env` hay que recrear el contenedor: `docker compose up -d api`. Si el SMTP está mal configurado, el error queda en el registro (`No se pudo enviar el correo...`) y la app no se entera.

**Restablecer contraseña.** `POST /auth/forgot-password` envía al correo del ciudadano un código de 4 dígitos (con el mismo SMTP del dashboard: `SMTP_HOST`, etc.; sin `SMTP_HOST` el código queda en el registro de la API). Dura 15 minutos, sirve una sola vez, solo se guarda su hash en `movil.restablecimientos_contrasena`, se bloquea tras 5 intentos equivocados y no se envía otro hasta pasado un minuto. `POST /auth/reset-password` lo recibe junto con la contraseña nueva. Un código malo, vencido, usado o de un correo que no existe responde `400` con `RESTABLECIMIENTO_INVALIDO`.
- **Calles reales con Google (opcional).** Con `GOOGLE_MAPS_API_KEY` en el `.env` (llave con **Routes API** activada en Google Cloud) las rutas salen de las **calles reales** (modo a pie, porque Google no tiene rutas en bicicleta para Bogotá). El backend junta varias rutas candidatas: hasta tres alternativas de Google, hasta dos que se desvían hacia una buena ciclovía cercana (riesgo bajo o medio, a menos de 500 m) y hasta dos que pasan por **calles paralelas con menos siniestros** (a 250 o 500 m a cada lado de la mitad del camino). Descarta las que alargan el viaje más del 30 % y las que son en la práctica el mismo camino. Cada candidata se mide trozo a trozo (cada ~15 m): si va a 25 m o menos de una ciclovía cuenta como ciclovía, y en todos los trozos, vayan por ciclovía o por calle, se cuentan los **siniestros del anuario a 60 m o menos** (con bicicleta pesan el doble y con muertos el triple; se leen de la vista `compartido.siniestros_viales`). La **rápida** es la que menos tarda; la **segura**, la de menor riesgo por kilómetro (cada siniestro junto a un trozo lo encarece al doble, con tope de 6 veces, y la calle cuesta 1,6 veces la ciclovía); la **equilibrada**, el punto medio. `porcentajeEnCiclovia` es lo que mide de verdad el camino, `duracionS` suma cada trozo (ciclovía 15 km/h, calle 14 km/h, cruce 10 km/h) y los giros se calculan con el trazado final. Con 22 viajes de prueba, 14 tienen más de una opción y, cuando la segura es otra ruta, pasa junto a menos siniestros que la rápida en 11 de 14. Cuando la ruta más rápida es también la de menos riesgo, las tres coinciden y la app muestra una sola. **Los siniestros sueltos y el riesgo nunca se le muestran al ciudadano**: aquí solo deciden las rutas (la app solo ve dónde se concentran, en `GET /mapa-calor`). Con la llave, los casos sin ciclovía cerca o sin conexión (`RUTA_FUERA_DE_COBERTURA`, `RUTA_SIN_CAMINO`) tampoco fallan. Si Google no responde, se devuelve la ruta de la red de ciclovías como antes (con rectas). Sin llave todo funciona igual que antes. Cada búsqueda hace **hasta 5 llamadas** a Google en paralelo, que cobra por uso. Los trazados a pie pueden pasar por andenes o escaleras que una bicicleta no puede usar.

**Viajes.** Un ciudadano tiene **un solo viaje en curso a la vez**: iniciar otro responde `409` (`VIAJE_EN_CURSO_DUPLICADO`). La distancia (`distanciaM`) vale 0 mientras el viaje está en curso; al finalizar se suman en línea recta (fórmula de haversine) los tramos entre los puntos GPS, en el orden en que se registraron. Agregar puntos o finalizar un viaje que ya terminó responde `400` (`VIAJE_INVALIDO`).

Errores: datos inválidos responden `400` (por ejemplo, una persona menor de 18 años responde `CIUDADANO_INVALIDO`); correo ya registrado `409` (`CORREO_DUPLICADO`); correo o contraseña incorrectos `401` (`CREDENCIALES_INVALIDAS`, el mismo mensaje para los dos casos); una ruta que no se puede calcular responde `400` con `RUTA_INVALIDA`, `RUTA_FUERA_DE_COBERTURA` o `RUTA_SIN_CAMINO`; un ciudadano, reporte, activación o viaje que no existe **o que es de otro ciudadano** responde `404` con `{"codigo":"..._NO_ENCONTRADO","mensaje":"..."}`; cancelar una activación que ya no está activa responde `400` con `SOS_INVALIDO`.

```bash
# 1. Crear la cuenta y guardar el token
curl -X POST http://localhost:3001/api/mobile/v1/auth/register -H "Content-Type: application/json" -d '{"nombreCompleto":"Ana Lopez","correo":"ana@demo.local","contrasena":"Contrasena-segura1","fechaNacimiento":"1995-04-23","genero":"femenino","aceptaTerminos":true}'

# 2. Usar el accessToken que devolvió
curl -X POST http://localhost:3001/api/mobile/v1/reports -H "Content-Type: application/json" -H "Authorization: Bearer <accessToken>" -d '{"categoria":"danos_en_la_via","subcategoria":"hueco","descripcion":"Hueco","latitud":4.6486,"longitud":-74.0818}'
```

En Swagger pulsa **Authorize** (arriba a la derecha) y pega el `accessToken` para probar las rutas con 🔒.

**Si ya tenías la base creada**, el esquema nuevo no se aplica solo (Docker ejecuta los scripts únicamente al crear el volumen). Para empezar de cero: `docker compose down -v` y luego `docker compose up -d`. Esto borra los datos de la base.

## 7. Diagrama

```
            DASHBOARD                                   APP MÓVIL
  Cliente (frontend web)                       Cliente (app ciudadana)
          │  HTTP /api/dashboard/v1                    │  HTTP /api/mobile/v1
          ▼                                            ▼
  BFF dashboard (snake_case)                   BFF móvil (camelCase)
          │  solo por index.ts                         │  solo por index.ts
          ▼                                            ▼
  Caso de uso (LoginUseCase)                   Caso de uso (CrearReporteUseCase)
          │                                            │
          ▼                                            ▼
  Dominio (Usuario)                            Dominio
          ▲                                            ▲
  Puerto (UsuarioRepositoryPort)               Puerto
          ▲ implementa                                 ▲ implementa
  Adaptador (InMemoryUsuarioRepository)        Adaptador

        Los dos productos nunca se importan entre sí.
        Lo que leen los dos (ciclovías) vive en src/common/modules/
        y cada BFF lo usa solo por su index.ts.
```

## 8. Hexagonal y BFF en pocas palabras

**Hexagonal.** El negocio (dominio y casos de uso) vive en el centro y no sabe nada de bases de datos ni de HTTP.
Para hablar con el exterior define **puertos** (interfaces); afuera, los **adaptadores** los implementan.
Analogía: un enchufe en la pared. La casa define la forma del enchufe (puerto) y cualquier aparato compatible (adaptador) se conecta.
Así cambiamos el repositorio en memoria por PostgreSQL sin tocar el negocio.

**BFF (Backend For Frontend).** Cada cliente tiene su propia puerta HTTP adaptada a lo que necesita.
El BFF solo recibe la petición, la valida, llama al caso de uso y da forma a la respuesta.
Analogía: un mesero por tipo de cliente. La cocina (el negocio) es la misma; cada mesero sirve el plato como lo pide su mesa.
Por eso el dashboard responde en `snake_case` y el móvil en `camelCase`, sin afectarse entre ellos.

## 9. Reglas de dependencia

`npm run lint` falla si alguna se rompe.

| Carpeta | Import permitido | Import prohibido |
|---|---|---|
| `domain/` | `import { DomainError } from '../../../../shared/domain-error'` | `import { Injectable } from '@nestjs/common'` |
| `application/` | `import { Usuario } from '../domain/usuario'` | `import { InMemoryUsuarioRepository } from '../infrastructure/...'` |
| `infrastructure/` | `import { Injectable } from '@nestjs/common'` | cualquier archivo de `bff/` |
| `dashboard/bff/` | `import { LoginUseCase } from '../../modules/auth'` (su `index.ts`) | `import { LoginUseCase } from '../../modules/auth/application/login.use-case'` |
| `dashboard/bff/` y `mobile/bff/` | `import { ObtenerCicloviasUseCase } from '../../../common/modules/ciclovias'` (su `index.ts`) | `import { ... } from '../../../common/modules/ciclovias/application/...'` |
| `dashboard/` ↔ `mobile/` | — | `import { SosModule } from '../../../mobile/modules/sos'` |
| `platform/` | `import { DomainError } from '../../shared/domain-error'` | cualquier archivo de `dashboard/` o `mobile/` |

## 10. Recorrido del login

1. `src/dashboard/bff/controllers/auth.controller.ts` recibe `POST /api/dashboard/v1/auth/login` y valida el cuerpo con `src/dashboard/bff/dto/login.request.ts`.
2. Llama a `LoginUseCase` a través de `src/dashboard/modules/auth/index.ts` (la única puerta del módulo).
3. `src/dashboard/modules/auth/application/login.use-case.ts` busca la cuenta por correo y compara la contraseña con el puerto `ContrasenaCifradorPort`.
4. Para buscar la cuenta usa el puerto `UsuarioRepositoryPort` (`application/usuario.repository.port.ts`).
5. `auth.module.ts` conecta ese puerto con `PostgresUsuarioRepository` (tabla `dashboard.usuarios`), el cifrador con `ScryptContrasenaCifrador` y el puerto `TokenEmisorPort` con `JwtTokenEmisor`, que firma el JWT con el rol usando `src/platform/auth/`.
6. Si algo falla, el caso de uso lanza `CredencialesInvalidasError`; el controlador la convierte en `401`. Si sale bien, responde en `snake_case`.
7. En los demás endpoints, `DashboardAuthGuard` (`src/platform/auth/dashboard-auth.guard.ts`) revisa el token (`401`) y `@SoloRoles('admin')` el rol (`403`).

## 11. Cómo agregar una funcionalidad nueva

1. **Dominio**: crea la entidad y sus errores en `modules/<modulo>/domain/` (TypeScript puro).
2. **Aplicación**: crea el caso de uso (`<accion>.use-case.ts`, con `execute()`) y su puerto con token `Symbol` en `application/`.
3. **Infraestructura**: implementa el puerto en `infrastructure/` (en memoria al principio).
4. **Módulo**: en `<modulo>.module.ts` conecta `{ provide: PUERTO, useClass: Adaptador }` y exporta el caso de uso desde `index.ts`.
5. **BFF**: agrega el DTO y el controlador en `<producto>/bff/`, regístralo en `<producto>-bff.module.ts` y corre `npm run lint && npm run build && npm run test`.

## 12. Hoja de ruta

| Pendiente | Dónde va |
|---|---|
| Configurar el servidor SMTP real de la entidad (el envío ya está hecho; falta poner sus datos en `.env`) | `.env` (`SMTP_*`) |
| Multi-tenant (una base de datos por entidad) | `src/platform/tenancy/` |
| MongoDB y PostgreSQL para el resto de módulos (el tablero ya usa PostgreSQL) | `src/platform/database/` + `infrastructure/` de cada módulo |
| Eventos con RabbitMQ (por ejemplo, reportes del móvil hacia el dashboard) | `src/platform/messaging/` |
| Caché con Redis | `src/platform/cache/` |
| Contraseña en `dashboard.usuarios`, login real con JWT y hacer cumplir los roles (`admin` / `lector`) |
| Que la entidad cambie desde el dashboard el estado de un reporte (por ejemplo, descartarlo como falso positivo con su motivo) o atienda una activación | `src/dashboard/modules/` + `compartido.reportes` y `compartido.activaciones_panico` | `src/platform/auth/` + `src/dashboard/modules/auth/` y `users/` |
| Botón *Exportar* del tablero | `src/dashboard/modules/kpis/` |
| Calcular el `riesgo` de cada ciclovía (por ejemplo, con los siniestros cercanos) | `src/common/modules/ciclovias/` + columna `riesgo` de `ciclovias` |
| Activar `mongo`, `redis` y `rabbitmq` | Descomentarlos en `docker-compose.yml` cuando exista su adaptador |
| Compose de otros entornos y Nginx | `infra/docker/` y `infra/nginx/` |

## 13. Glosario

- **Entidad**: objeto del negocio con sus reglas (por ejemplo, `Usuario`).
- **Caso de uso**: una acción del negocio, con un método `execute()` (por ejemplo, `LoginUseCase`).
- **Puerto**: interfaz que el negocio necesita para hablar con el exterior (por ejemplo, `UsuarioRepositoryPort`).
- **Adaptador**: implementación concreta de un puerto (por ejemplo, `InMemoryUsuarioRepository`).
- **DTO**: forma de los datos que entran o salen por HTTP (por ejemplo, `LoginRequest`).
- **BFF**: la puerta HTTP propia de cada producto.

## 14. Más detalle

El mapa completo de carpetas y archivos está en [`estructura.md`](estructura.md).
