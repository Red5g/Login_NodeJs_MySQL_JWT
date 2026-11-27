# Sistema Integral de Gestión y Control Financiero para Establecimiento de Comida Rápida, Renta de Inflables y Salón de Eventos

<br>

**Documentación técnica y académica del sistema “Snacks & More”**

<br>

| Campo | Información |
|---|---|
| **Nombre del alumno** | ____________________________________________ |
| **Carrera / Materia** | ____________________________________________ |
| **Institución** | Universidad de Guanajuato |
| **Docente** | ____________________________________________ |
| **Fecha** | ____________________________________________ |

<br>

**Tecnologías principales utilizadas**

| Capa | Tecnología | Uso dentro del proyecto |
|---|---|---|
| Entorno de ejecución | **Node.js** | Ejecución del servidor (`src/app.js`) |
| Framework web | **Express 5** | Servidor HTTP, enrutamiento y middlewares (`src/routes/router.js`) |
| Base de datos | **MySQL 8** (controlador `mysql2`) | Persistencia relacional (`src/database/db.js`) |
| Motor de plantillas | **EJS** | Renderizado de vistas en el servidor (`src/views/*.ejs`) |
| Estilos | **Tailwind CSS** | Interfaz responsiva y modo claro/oscuro |
| Seguridad | **JWT** (`jsonwebtoken`) y **bcryptjs** | Autenticación sin estado y cifrado de contraseñas |
| Complementos de interfaz | SweetAlert2, Chart.js, Font Awesome, html2pdf.js | Alertas, gráficas, iconografía y exportación a PDF |

---

## Índice

1. [Portada](#sistema-integral-de-gestión-y-control-financiero-para-establecimiento-de-comida-rápida-renta-de-inflables-y-salón-de-eventos)
2. [Introducción](#2-introducción)
3. [Objetivos](#3-objetivos)
4. [Fundamentación teórica](#4-fundamentación-teórica)
5. [Base de datos relacional (diccionario de datos)](#5-base-de-datos-relacional-diccionario-de-datos)
6. [Diagrama Entidad-Relación y diagrama lógico](#6-diagrama-entidad-relación-e-r-y-diagrama-lógico)
7. [Arquitectura de base de datos y del sistema](#7-arquitectura-de-base-de-datos-y-del-sistema)
8. [Reglas de negocio](#8-reglas-de-negocio)
9. [Matriz de cumplimiento de requerimientos mínimos](#9-matriz-de-cumplimiento-de-requerimientos-mínimos)
10. [Conclusiones](#10-conclusiones)

---

## 2. Introducción

### 2.1 Contexto de la problemática

El negocio objeto de este proyecto opera tres líneas de servicio dentro de un mismo establecimiento orientado a la diversión infantil y familiar:

1. **Comida rápida / snacks:** venta en mostrador y en mesa de hamburguesas, pizzas, alitas, bebidas, frappés y postres, con platillos personalizables (ingredientes que se pueden quitar o agregar con costo extra) y una cocina que prepara las comandas.
2. **Renta de inflables (brincolines):** renta a domicilio de inflables que se instalan un día y se recolectan al día siguiente, con depósito en garantía, inspección de limpieza y daños a la devolución, y control de mantenimiento del inventario.
3. **Salón de eventos infantiles:** renta de paquetes de salón (chico, mediano y grande) con opción de incluir alimentos, brincolines y bocina, apartado con anticipo, firma digital del responsable y garantía por daños o limpieza.

Antes de la digitalización, estas operaciones presentan problemas típicos de un negocio multiservicio: comandas en papel que se pierden o se preparan fuera de orden, dobles reservaciones de un mismo inflable para el salón y para una renta a domicilio en la misma fecha, mezcla entre el dinero de las ventas y los depósitos en garantía que deben devolverse, ausencia de trazabilidad sobre quién cobró o quién devolvió dinero, y falta de control sobre el efectivo acumulado en cada caja.

### 2.2 Descripción general de la solución

Se desarrolló una **aplicación web** con arquitectura **cliente-servidor** y organización **MVC** (Modelo-Vista-Controlador), construida con Node.js y Express en el servidor, MySQL como base de datos relacional y vistas EJS estilizadas con Tailwind CSS. La aplicación se ejecuta en el puerto 3000 (`src/app.js`) y se accede desde cualquier navegador de escritorio, tableta o teléfono.

El sistema integra en una sola plataforma:

- **Seguridad y perfiles:** inicio de sesión con contraseña cifrada (bcrypt), token JWT almacenado en cookie `httpOnly`, bloqueo de cuenta tras tres intentos fallidos y siete perfiles de usuario con acceso restringido por rol.
- **Catálogos e inventario de cocina:** ingredientes (fijos, movibles y extras), recetas con su composición de ingredientes y precios por tamaño, y mesas del comedor.
- **Punto de venta (POS) y cocina:** captura de órdenes con modificaciones por platillo, ticket imprimible, monitor de cocina (KDS) que se actualiza mediante una API JSON y panel de recepción para entregar pedidos y liberar mesas.
- **Rentas:** módulo de eventos en salón y módulo de brincolines a domicilio, ambos coordinados por un **calendario único de disponibilidad de recursos** que impide reservar dos veces el mismo salón o inflable.
- **Finanzas:** tres cajas independientes (Snacks, Eventos y Brincolines), separación contable entre ingresos y garantías en custodia, devoluciones auditadas por el mismo medio de pago, asignación rotativa de cajeros con monto inicial y **cortes financieros diarios por caja** con alerta de tope máximo y fondo fijo.

### 2.3 Alcance del sistema

| Incluido en el alcance | Fuera del alcance actual |
|---|---|
| Gestión de usuarios, roles y asignación rotativa de cajas | Facturación electrónica (CFDI) |
| Catálogo de ingredientes, recetas y mesas | Control de existencias en unidades o kilogramos de insumos |
| Punto de venta, tickets, cocina y recepción | Pasarela de pago en línea |
| Reservación de salones y renta de brincolines con garantía | Aplicación móvil nativa |
| Reportes financieros, devoluciones, cortes diarios y exportación a PDF/CSV | Registro público de clientes (el alta de usuarios la realiza el administrador) |

---

## 3. Objetivos

### 3.1 Objetivo general

Desarrollar un sistema web integral que **automatice la operación del establecimiento**: las ventas de comida rápida y su preparación en cocina, el control del catálogo de ingredientes y recetas, las reservaciones de salones de eventos y rentas de brincolines, y los **arqueos financieros por caja**, garantizando la seguridad del acceso mediante perfiles de usuario y la trazabilidad de cada movimiento de dinero.

### 3.2 Objetivos específicos

1. **Implementar autenticación segura y control de acceso por roles**, cifrando las contraseñas con bcrypt, emitiendo un JWT en cookie `httpOnly`, bloqueando la cuenta tras tres intentos fallidos y restringiendo cada ruta a los perfiles autorizados (`src/controllers/authController.js`, `src/middlewares/auth.js`, `src/middlewares/roles.js`).
2. **Administrar los catálogos de cocina e inventario de platillos**, permitiendo dar de alta ingredientes clasificados como fijos, movibles o extras, recetas con precios por tamaño y su composición de ingredientes, y mesas del comedor (`src/controllers/recipeController.js`).
3. **Digitalizar el flujo de venta y preparación de alimentos**, desde la captura de la orden en el punto de venta con modificaciones por platillo hasta su preparación en el monitor de cocina y su entrega en recepción (`src/controllers/cashController.js`, `src/controllers/kitchenController.js`).
4. **Controlar las rentas de salones y brincolines con un calendario único de recursos**, evitando la doble reservación, registrando la firma digital del responsable y gestionando el depósito en garantía con retenciones por daños o limpieza (`src/controllers/eventController.js`, `src/controllers/bouncyController.js`).
5. **Separar y auditar los movimientos financieros por caja**, distinguiendo ingresos por venta, garantías en custodia, retenciones y reembolsos, y aplicando la regla de devolución por el mismo medio de pago (`src/controllers/reportController.js`).
6. **Ejecutar cortes financieros diarios independientes por caja**, considerando el monto inicial asignado en la rotación de cajeros, alertando cuando una caja alcanza su tope máximo de efectivo y dejando siempre el fondo fijo para continuar operando (`src/controllers/reportController.js`, `src/views/reports.ejs`).

---

## 4. Fundamentación teórica

### 4.1 Arquitectura cliente-servidor y patrón MVC

La **arquitectura cliente-servidor** divide la aplicación en dos partes: el **cliente** (navegador web), que presenta la información y captura las acciones del usuario, y el **servidor**, que procesa las peticiones HTTP, aplica las reglas de negocio y accede a la base de datos. El cliente nunca se conecta directamente a MySQL; todo acceso pasa por el servidor, lo que centraliza la seguridad.

El patrón **MVC (Modelo-Vista-Controlador)** organiza el código del servidor en tres responsabilidades:

| Componente MVC | Implementación en el proyecto |
|---|---|
| **Modelo** | Base de datos MySQL y consultas SQL parametrizadas ejecutadas mediante la conexión de `src/database/db.js` |
| **Vista** | Plantillas EJS en `src/views/` (por ejemplo `caja.ejs`, `eventos.ejs`, `reports.ejs`) |
| **Controlador** | Módulos en `src/controllers/` que reciben la petición, consultan el modelo y deciden qué vista renderizar |

Adicionalmente, la capa de **rutas** (`src/routes/router.js`) asocia cada URL y método HTTP con su controlador, y la capa de **middlewares** (`src/middlewares/`) intercepta las peticiones para verificar la autenticación y el rol antes de llegar al controlador.

### 4.2 Node.js y Express

**Node.js** es un entorno de ejecución de JavaScript del lado del servidor basado en el motor V8. Utiliza un modelo de **entrada/salida no bloqueante orientado a eventos**, lo que le permite atender múltiples peticiones concurrentes con un solo hilo principal mientras las operaciones de base de datos se resuelven de forma asíncrona mediante *callbacks* o promesas, como se observa en todos los controladores del proyecto.

**Express** es un framework minimalista para Node.js que proporciona enrutamiento, manejo de peticiones y respuestas, y una cadena de **middlewares**. En el proyecto se configuran los middlewares `express.static` (archivos públicos), `express.urlencoded` y `express.json` (lectura de formularios y peticiones JSON), `cookie-parser` (lectura de la cookie del token) y el motor de vistas EJS (`src/app.js`).

### 4.3 Bases de datos relacionales (MySQL) y normalización

Una **base de datos relacional** organiza la información en tablas (relaciones) formadas por filas (tuplas) y columnas (atributos). Cada tabla posee una **llave primaria (PK)** que identifica de forma única cada fila, y las relaciones entre tablas se expresan mediante **llaves foráneas (FK)** que el motor valida para mantener la **integridad referencial**. **MySQL 8** con el motor **InnoDB** soporta transacciones, llaves foráneas y acciones referenciales (`ON DELETE CASCADE`, `ON DELETE SET NULL`).

La **normalización** es el proceso de estructurar las tablas para eliminar redundancia y anomalías de inserción, actualización y eliminación:

| Forma normal | Condición |
|---|---|
| **Primera forma normal (1FN)** | Todos los atributos son atómicos (un solo valor por celda) y cada fila es única gracias a una llave primaria. |
| **Segunda forma normal (2FN)** | Cumple 1FN y todo atributo no clave depende de la **llave primaria completa** (no de una parte de una llave compuesta). |
| **Tercera forma normal (3FN)** | Cumple 2FN y **ningún atributo no clave depende de otro atributo no clave** (no existen dependencias transitivas). |

### 4.4 Seguridad con JWT y cifrado de contraseñas con bcrypt

Un **JSON Web Token (JWT)** es un estándar abierto (RFC 7519) para transmitir información firmada entre dos partes. Se compone de tres segmentos codificados en Base64URL: **encabezado** (algoritmo), **carga útil** (*payload* con los datos del usuario) y **firma** (HMAC calculado con una clave secreta del servidor). Si el contenido se altera, la firma deja de coincidir y el servidor rechaza el token. En el proyecto, el token contiene `{ id, role, puede_rolar_caja }`, se firma con la variable `JWT_SECRETO`, expira según `JWT_TIEMPO_EXPIRA` y se envía en una cookie **`httpOnly`**, que no puede leerse desde JavaScript del navegador, lo que reduce el riesgo de robo por XSS.

**bcrypt** es una función de derivación de contraseñas diseñada para ser lenta e incluir una **sal aleatoria** por contraseña. Esto impide el uso de tablas precalculadas (*rainbow tables*) y encarece los ataques de fuerza bruta. El proyecto usa la librería `bcryptjs` con un **factor de costo de 8** (`bcryptjs.hash(password, 8)`) y valida el acceso con `bcryptjs.compare()`, de modo que la contraseña en texto plano **nunca se almacena** en la base de datos.

### 4.5 Diseño responsive con Tailwind CSS

El **diseño responsive** adapta la interfaz al tamaño de la pantalla del dispositivo. **Tailwind CSS** es un framework de utilidades que aplica estilos mediante clases atómicas directamente en el HTML. Sus prefijos de punto de quiebre (`sm:`, `md:`, `lg:`, `xl:`) permiten definir diseños distintos por ancho de pantalla siguiendo un enfoque *mobile first*; por ejemplo, `grid-cols-1 md:grid-cols-4` muestra una columna en teléfonos y cuatro en pantallas medianas. Además, la variante `dark:` junto con `darkMode: 'class'` habilita el **modo oscuro**, cuya preferencia se guarda en `localStorage`. En el proyecto, Tailwind se carga por CDN en las vistas principales (`dashboard.ejs`, `caja.ejs`, `eventos.ejs`, `brincolines.ejs`, `reports.ejs`, entre otras).

---

## 5. Base de datos relacional (diccionario de datos)

### 5.1 Fuentes y convenciones

La base de datos del sistema se llama **`login`** (MySQL 8.0.46, motor InnoDB, juego de caracteres `utf8mb4` con intercalación `utf8mb4_0900_ai_ci` y modo estricto `STRICT_TRANS_TABLES`). El diccionario de datos se obtuvo **directamente de la base de datos en ejecución** mediante `SHOW CREATE TABLE` para las 17 tablas, y se contrastó con las columnas que leen y escriben los controladores de `src/controllers/`.

> **Nota sobre los scripts del repositorio:** `src/database/bd.sql` y `respaldo_base_de_datos.sql` corresponden a versiones anteriores del esquema: no incluyen las tablas `register_assignments`, `cash_cuts` ni `disponibilidad_recursos`, ni varias columnas agregadas durante el desarrollo. Se recomienda regenerar el respaldo con `mysqldump` para que el repositorio refleje la estructura documentada en esta sección.

**Abreviaturas:** `PK` llave primaria · `FK` llave foránea con restricción en el motor · `FK lógica` relación usada por el código sin restricción declarada · `UNIQUE` valor irrepetible · `INDEX` índice de búsqueda · `NN` NOT NULL.

El modelo consta de **17 tablas** agrupadas en cinco dominios:

| Dominio | Tablas |
|---|---|
| Seguridad y personal | `users`, `register_assignments` |
| Cocina y punto de venta | `ingredients`, `recipes`, `recipe_ingredients`, `tables_restaurant`, `orders`, `order_items`, `order_item_ingredients` |
| Eventos en salón | `event_rooms`, `event_bookings` |
| Brincolines | `bouncy_castles`, `bouncy_rentals` |
| Calendario y finanzas | `disponibilidad_recursos`, `cash_registers`, `payments`, `cash_cuts` |

### 5.2 Dominio: seguridad y personal

#### Tabla `users` — Usuarios del sistema

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador único del usuario. |
| `name` | VARCHAR(100) | | NN | Nombre completo del empleado. |
| `email` | VARCHAR(100) | UNIQUE | NN | Correo electrónico usado como nombre de usuario para iniciar sesión. |
| `password` | VARCHAR(255) | | NN | **Hash bcrypt** de la contraseña (nunca texto plano). |
| `role` | ENUM('administrador','cajero','cocina','recepcion','eventos','brincolines','finanzas') | | NN, DEFAULT 'cajero' | Perfil que determina las rutas y vistas permitidas. |
| `active` | TINYINT(1) | | NULL, DEFAULT 1 | Indicador de cuenta activa. |
| `created_at` | TIMESTAMP | | NULL, DEFAULT CURRENT_TIMESTAMP | Fecha de alta. |
| `login_attempts` | INT | | NULL, DEFAULT 0 | Intentos fallidos consecutivos de inicio de sesión. |
| `locked` | TINYINT(1) | | NULL, DEFAULT 0 | Bloqueo de la cuenta (1 = bloqueada tras 3 intentos fallidos). |
| `puede_rolar_caja` | TINYINT(1) | | NN, DEFAULT 0 | Etiqueta “Rota Caja”: habilita al empleado para ser asignado a cualquiera de las tres cajas. |

#### Tabla `register_assignments` — Asignación rotativa de cajeros (“Rota Caja”)

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador de la asignación. |
| `user_id` | INT | FK → `users.id` (ON DELETE CASCADE) | NN | Cajero asignado. |
| `register_id` | INT | FK → `cash_registers.id` (ON DELETE CASCADE) | NN | Caja asignada. |
| `initial_amount` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | **Monto inicial** (fondo de cambio) entregado al cajero. |
| `work_date` | DATE | | NN | Fecha de inicio de la vigencia. |
| `valid_until` | DATE | | NULL | Fecha final de la vigencia (inicio + días de vigencia − 1). |
| `start_date` | DATE | | NULL | Columna heredada de una versión anterior; el código vigente no la utiliza. |
| `end_date` | DATE | | NULL | Columna heredada; el código vigente no la utiliza. |
| `initial_cash` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Columna heredada; el código vigente utiliza `initial_amount`. |

### 5.3 Dominio: cocina y punto de venta

#### Tabla `ingredients` — Catálogo de ingredientes

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador del ingrediente. |
| `name` | VARCHAR(100) | UNIQUE (con `category`) | NN | Nombre del ingrediente; la combinación nombre + categoría es irrepetible (índice `unique_name_category`, validado también en el controlador). |
| `type` | ENUM('fijo','movible','extra') | | NN, DEFAULT 'movible' | **Fijo:** no se puede quitar; **movible:** el cliente puede quitarlo; **extra:** se agrega con costo. |
| `extra_cost` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Costo adicional al agregarlo como extra. |
| `category` | ENUM('general','hamburguesa','pizza','alitas','bebida','malteada','temporada') | UNIQUE (con `name`) | NULL | Familia de platillos a la que pertenece (el controlador asigna 'general' si no se indica). |

#### Tabla `recipes` — Platillos y bebidas del menú

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador de la receta. |
| `name` | VARCHAR(100) | | NN | Nombre comercial del platillo. |
| `category` | ENUM('hamburguesa','pizza','alitas','bebida','malteada','temporada') | | NULL | Categoría del menú (el controlador la exige al guardar). |
| `style` | VARCHAR(100) | | NULL | Estilo o variante del platillo. |
| `base_price` | DECIMAL(10,2) | | NN | Precio base de venta. |
| `image` | VARCHAR(500) | | NULL | Ruta de la imagen del platillo (`/img/menu/...`). |
| `season` | VARCHAR(50) | | NULL, DEFAULT 'todo_ao' | Temporada de disponibilidad. El código guarda 'todo_año'; el valor por defecto de la columna quedó registrado sin la «ñ». |
| `active` | TINYINT(1) | | NULL, DEFAULT 1 | Indica si el platillo se muestra en el punto de venta. |
| `price_chica` | DECIMAL(10,2) | | NULL | Precio para tamaño chico (pizzas). |
| `price_mediana` | DECIMAL(10,2) | | NULL | Precio para tamaño mediano. |
| `price_familiar` | DECIMAL(10,2) | | NULL | Precio para tamaño familiar. |

#### Tabla `recipe_ingredients` — Composición de recetas (tabla asociativa N:M)

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `recipe_id` | INT | PK, FK → `recipes.id` (ON DELETE CASCADE) | NN | Receta. |
| `ingredient_id` | INT | PK, FK → `ingredients.id` (ON DELETE CASCADE) | NN | Ingrediente que forma parte de la receta. |
| `is_fixed` | TINYINT(1) | | NULL, DEFAULT 0 | Indica si el ingrediente es fijo dentro de la receta. |

#### Tabla `tables_restaurant` — Mesas del comedor

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador de la mesa. |
| `number` | INT | UNIQUE | NN | Número visible de la mesa. |
| `capacity` | INT | | NN, DEFAULT 4 | Número de comensales. |
| `status` | ENUM('disponible','ocupada') | | NULL, DEFAULT 'disponible' | Estado de ocupación actual. |
| `order_id` | INT | FK lógica → `orders.id` | NULL | Orden que ocupa la mesa en este momento. |
| `customer_name` | VARCHAR(255) | | NULL | Nombre del cliente que ocupa la mesa. |
| `created_at` | TIMESTAMP | | NULL, DEFAULT CURRENT_TIMESTAMP | Fecha de alta de la mesa. |

#### Tabla `orders` — Órdenes (comandas)

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador interno de la orden. |
| `ticket_number` | VARCHAR(50) | | NN | Folio del ticket (`T-######` en POS o `EVT-####` para eventos). |
| `customer_name` | VARCHAR(255) | | NULL, DEFAULT 'Cliente General' | Nombre del cliente. |
| `table_id` | INT | FK → `tables_restaurant.id` (ON DELETE SET NULL) | NULL | Mesa asignada (nula si es para llevar o de evento). |
| `takeaway` | TINYINT(1) | | NULL, DEFAULT 0 | 1 = para llevar. |
| `total` | DECIMAL(10,2) | | NN | Importe total. |
| `payment_method` | VARCHAR(50) | | NULL, DEFAULT 'efectivo' | Método de pago. |
| `received_amount` | DECIMAL(10,2) | | NULL | Efectivo recibido del cliente. |
| `change_amount` | DECIMAL(10,2) | | NULL | Cambio entregado. |
| `cashier_id` | INT | FK lógica → `users.id` | NULL | Cajero que registró la orden. |
| `event_booking_id` | INT | FK lógica → `event_bookings.id` | NULL | Evento al que pertenece la orden de alimentos. |
| `event_date` | DATE | | NULL | Fecha del evento (la cocina la muestra solo ese día). |
| `service_time` | TIME | | NULL | Hora programada para servir. |
| `room_name` | VARCHAR(100) | | NULL | Nombre del salón (dato informativo para cocina). |
| `status` | ENUM('pendiente','listo','entregado','cancelado') | | NULL, DEFAULT 'pendiente' | Estado general de la orden. |
| `created_at` | TIMESTAMP | | NULL, DEFAULT CURRENT_TIMESTAMP | Fecha y hora de captura. |

#### Tabla `order_items` — Platillos de cada orden

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador del renglón. |
| `order_id` | INT | FK → `orders.id` (ON DELETE CASCADE) | NN | Orden a la que pertenece. |
| `recipe_id` | INT | FK lógica → `recipes.id` | NN | Platillo solicitado. |
| `quantity` | INT | | NN | Cantidad. |
| `unit_price` | DECIMAL(10,2) | | NN | Precio unitario al momento de la venta. |
| `notes` | TEXT | | NULL | Indicaciones (tamaño, hora de servicio, observaciones). |
| `status` | ENUM('pendiente','listo','entregado') | | NULL, DEFAULT 'pendiente' | Estado en cocina. |

#### Tabla `order_item_ingredients` — Modificaciones por platillo

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador de la modificación. |
| `order_item_id` | INT | FK → `order_items.id` (ON DELETE CASCADE) | NN | Platillo modificado. |
| `ingredient_id` | INT | FK → `ingredients.id` (ON DELETE CASCADE) | NN | Ingrediente agregado o retirado. |
| `action` | ENUM('add','remove') | | NN | Agregar o quitar el ingrediente. |
| `extra_cost` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Costo cobrado por el extra. |

### 5.4 Dominio: eventos en salón

#### Tabla `event_rooms` — Paquetes de salón

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador del paquete. |
| `name` | VARCHAR(100) | | NN | Nombre del salón (Salón Chico, Mediano, Grande). |
| `size` | ENUM('chico','mediano','grande') | | NN | Tamaño del salón. |
| `capacity` | INT | | NN | Aforo máximo de invitados. |
| `price` | DECIMAL(10,2) | | NN | Tarifa de renta. |
| `image` | VARCHAR(255) | | NULL, DEFAULT '/img/salones/default.png' | Imagen del paquete de salón. |
| `active` | TINYINT(1) | | NULL, DEFAULT 1 | Baja lógica del paquete (0 = desactivado). |
| `garantia_base` | DECIMAL(10,2) | | NULL, DEFAULT 1000.00 | Depósito en garantía del paquete. |

#### Tabla `event_bookings` — Reservaciones de eventos

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador de la reservación. |
| `room_id` | INT | FK → `event_rooms.id` | NN | Salón reservado. |
| `booking_code` | VARCHAR(20) | | NULL | Folio público `EVT-(4000 + id)`. |
| `event_date` | DATE | | NN | Fecha del evento. |
| `event_start_time` | TIME | | NULL | Hora de inicio. |
| `event_end_time` | TIME | | NULL | Hora de término. |
| `responsible_name` | VARCHAR(100) | | NN | Nombre del responsable del contrato. |
| `responsible_ine` | VARCHAR(50) | | NULL | Clave de identificación oficial (INE). |
| `responsible_dob` | DATE | | NULL | Fecha de nacimiento del responsable. |
| `responsible_birthdate` | DATE | | NULL | Columna heredada sin uso en el código vigente (sustituida por `responsible_dob`). |
| `responsible_phone` | VARCHAR(20) | | NULL | Teléfono de contacto. |
| `responsible_address` | VARCHAR(255) | | NULL | Domicilio del responsable. |
| `responsible_signature` | LONGTEXT | | NULL | Firma digital capturada en pantalla (imagen codificada). |
| `includes_food` | TINYINT(1) | | NULL, DEFAULT 0 | Indica si el paquete incluye alimentos. |
| `food_service_time` | TIME | | NULL | Hora de servicio de los alimentos. |
| `food_discount_pct` | DECIMAL(5,2) | | NULL, DEFAULT 15.00 | Porcentaje de descuento sobre alimentos (máximo 50%). |
| `food_subtotal` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Subtotal de alimentos antes del descuento. |
| `food_total` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Total de alimentos con descuento. |
| `food_items_json` | LONGTEXT | | NULL | Detalle de los platillos seleccionados para el evento (JSON serializado). |
| `guest_count` | INT | | NULL | Número de invitados. |
| `bouncy_count` | INT | | NULL, DEFAULT 0 | Cantidad de brincolines incluidos. |
| `speaker` | TINYINT(1) | | NULL, DEFAULT 0 | Incluye bocina. |
| `total` | DECIMAL(10,2) | | NULL | Importe total del contrato. |
| `deposit` | DECIMAL(10,2) | | NULL | Monto pagado (anticipo o liquidación). |
| `status` | ENUM('apartado','pagado','finalizado','cancelado') | | NULL, DEFAULT 'apartado' | Estado del contrato. |
| `bouncy_names` | VARCHAR(255) | | NULL | Columna heredada sin uso en el código vigente. |
| `checkout_damages` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Columna heredada; solo la lee la vista no enrutada `eventos_historial.ejs`. |
| `refund_amount` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Columna heredada; solo la lee la vista no enrutada `eventos_historial.ejs`. |
| `selected_bouncers` | VARCHAR(255) | | NULL, DEFAULT '' | Nombres de los brincolines seleccionados. |
| `bouncy_ids` | VARCHAR(255) | | NULL | Columna heredada sin uso en el código vigente. |
| `garantia_cobrada` | DECIMAL(10,2) | | NN, DEFAULT 1000.00 | Garantía efectivamente cobrada y en custodia. |
| `penalty_amount` | DECIMAL(10,2) | | NN, DEFAULT 0.00 | Monto retenido de la garantía al cierre. |
| `damage_description` | TEXT | | NULL | Descripción de daños o limpieza en el check-out. |

### 5.5 Dominio: brincolines

#### Tabla `bouncy_castles` — Inventario de brincolines

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador del inflable. |
| `name` | VARCHAR(100) | | NN | Nombre o modelo. |
| `image` | VARCHAR(255) | | NULL | Ruta de la fotografía. |
| `price` | DECIMAL(10,2) | | NN | Tarifa de renta. |
| `status` | ENUM('disponible','rentado','mantenimiento','baja') | | NULL, DEFAULT 'disponible' | Estado físico del inflable. |
| `dimensions` | VARCHAR(50) | | NULL, DEFAULT '3.5m x 3.5m x 2.8m' | Medidas del inflable. |
| `size` | VARCHAR(20) | | NULL, DEFAULT 'Chico' | Tamaño (el controlador asigna “Mediano” si no se indica). |
| `guarantee` | DECIMAL(10,2) | | NULL, DEFAULT 500.00 | Depósito en garantía. |
| `apto_para_salon` | TINYINT(1) | | NULL, DEFAULT 1 | Columna heredada sin uso en el código vigente (sustituida por `uso_salon`). |
| `uso_salon` | TINYINT(1) | | NULL, DEFAULT 1 | 1 = apto para usarse dentro del salón de eventos. |

#### Tabla `bouncy_rentals` — Rentas de brincolines a domicilio

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Folio de la renta. |
| `castle_id` | INT | FK → `bouncy_castles.id` | NN | Inflable rentado. |
| `customer_name` | VARCHAR(100) | | NN | Cliente. |
| `address` | VARCHAR(255) | | NN | Domicilio de instalación. |
| `phone` | VARCHAR(20) | | NULL | Teléfono del cliente. |
| `rental_date` | DATE | | NN | Fecha de instalación. |
| `return_date` | DATE | | NN | Fecha de recolección (instalación + 1 día). |
| `total` | DECIMAL(10,2) | | NULL | Total cobrado (renta + garantía). |
| `deposit` | DECIMAL(10,2) | | NULL | Depósito en garantía cobrado. |
| `status` | ENUM('apartado','instalado','pendiente_recoleccion','recogido','con_danos','cancelado') | | NULL, DEFAULT 'apartado' | Ciclo de vida de la renta (el código utiliza exactamente estos valores). |
| `signature` | LONGTEXT | | NULL | Firma digital del cliente. |
| `original_total` | DECIMAL(10,2) | | NULL | Importe de la renta sin garantía. |
| `refund_amount` | DECIMAL(10,2) | | NULL, DEFAULT 0.00 | Diferencia reembolsada por cambio de modelo. |
| `garantia_cobrada` | DECIMAL(10,2) | | NN, DEFAULT 500.00 | Garantía en custodia usada para calcular la devolución. |
| `penalty_amount` | DECIMAL(10,2) | | NN, DEFAULT 0.00 | Monto retenido tras la inspección. |
| `inspection_notes` | TEXT | | NULL | Observaciones de la inspección. |

### 5.6 Dominio: calendario y finanzas

#### Tabla `disponibilidad_recursos` — Calendario único de recursos

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador del bloqueo de calendario. |
| `recurso_tipo` | ENUM('SALON','BRINCOLIN') | INDEX (compuesto) | NN | Tipo de recurso bloqueado. |
| `recurso_id` | INT | INDEX (compuesto); FK lógica → `event_rooms.id` o `bouncy_castles.id` | NN | Recurso bloqueado (según `recurso_tipo`). |
| `modulo_origen` | ENUM('EVENTOS','BRINCOLINES') | | NN | Módulo que generó la reservación. |
| `referencia_id` | INT | FK lógica → `event_bookings.id` o `bouncy_rentals.id` | NN | Contrato que originó el bloqueo. |
| `fecha_inicio` | DATE | INDEX (compuesto) | NN | Inicio del bloqueo. |
| `fecha_fin` | DATE | INDEX (compuesto) | NN | Fin del bloqueo (incluye día de recolección). |
| `estado` | ENUM('RESERVADO','EN_CURSO','MANTENIMIENTO','FINALIZADO') | INDEX (compuesto) | NN, DEFAULT 'RESERVADO' | Solo los tres primeros estados bloquean la fecha. |
| `created_at` | TIMESTAMP | | NULL, DEFAULT CURRENT_TIMESTAMP | Momento en que se registró el bloqueo. |

El índice compuesto `idx_recurso_fechas` (`recurso_tipo`, `recurso_id`, `fecha_inicio`, `fecha_fin`, `estado`) acelera la validación de disponibilidad que se ejecuta antes de cada reservación.

#### Tabla `cash_registers` — Cajas registradoras

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | 1 = Caja Snacks, 2 = Caja Eventos, 3 = Caja Brincolines. |
| `name` | VARCHAR(100) | | NN | Nombre de la caja. |
| `module` | ENUM('snacks','eventos','brincolines') | | NN | Módulo de negocio al que pertenece; determina su tope máximo. |
| `active` | TINYINT(1) | | NULL, DEFAULT 1 | Caja habilitada. |

#### Tabla `payments` — Movimientos financieros

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Folio del movimiento (`Fol-id`). |
| `order_id` | INT | FK lógica → `orders.id` | NULL | Orden de comida asociada. |
| `booking_id` | INT | FK lógica → `event_bookings.id` | NULL | Evento asociado. |
| `rental_id` | INT | FK lógica → `bouncy_rentals.id` | NULL | Renta de brincolín asociada. |
| `cash_register_id` | INT | FK → `cash_registers.id` | NN | Caja donde se registra el movimiento. |
| `amount` | DECIMAL(10,2) | | NN | Importe. |
| `method` | ENUM('efectivo','tarjeta','transferencia') | | NN | Medio de pago; la devolución debe usar el mismo. |
| `type` | ENUM('pago','devolucion','ingreso_venta','deposito_garantia') | | NN, DEFAULT 'pago' | Dirección del dinero: cobros (`pago`), salidas (`devolucion`) y depósitos en garantía recibidos (`deposito_garantia`). |
| `created_at` | TIMESTAMP | | NULL, DEFAULT CURRENT_TIMESTAMP | Fecha y hora del movimiento. |
| `cashier_id` | INT | FK → `users.id` (ON DELETE SET NULL) | NULL | Usuario que registró el movimiento. |
| `concept` | ENUM('INGRESO_VENTA','DEPOSITO_GARANTIA','DEVOLUCION_GARANTIA','RETENCION_GARANTIA','REEMBOLSO_VENTA') | | NN, DEFAULT 'INGRESO_VENTA' | Clasificación contable del movimiento. |
| `notes` | VARCHAR(255) | | NULL | Justificación o referencia (folio, motivo de devolución). |

#### Tabla `cash_cuts` — Cortes de caja

| Campo | Tipo de dato | Llave | Nulidad | Descripción funcional |
|---|---|---|---|---|
| `id` | INT AUTO_INCREMENT | PK | NN | Identificador del corte. |
| `register_id` | INT | FK → `cash_registers.id` | NN | Caja cortada. |
| `cut_date` | DATE | | NN | Fecha contable del corte. |
| `total_sales` | DECIMAL(10,2) | | NN | Ingresos en efectivo desde el corte anterior. |
| `total_refunds` | DECIMAL(10,2) | | NN | Devoluciones en efectivo desde el corte anterior. |
| `net_balance` | DECIMAL(10,2) | | NN | **Monto retirado** de la caja (saldo − fondo fijo). |
| `closed_by` | INT | FK → `users.id` | NN | Usuario responsable que ejecutó el corte. |
| `created_at` | TIMESTAMP | | NULL, DEFAULT CURRENT_TIMESTAMP | Momento exacto del corte; delimita el periodo del siguiente corte. |

### 5.7 Justificación de la Tercera Forma Normal (3FN)

**Primera forma normal.** Cada tabla tiene una llave primaria (`id` autoincremental, o la llave compuesta `recipe_id + ingredient_id` en `recipe_ingredients`) y los datos de entidades repetitivas se separan en tablas propias: los platillos de una orden no se guardan como lista dentro de `orders`, sino como filas en `order_items`, y las modificaciones de cada platillo como filas en `order_item_ingredients`.

**Segunda forma normal.** La única llave compuesta del modelo es la de `recipe_ingredients`, cuyo atributo no clave (`is_fixed`) describe la relación entre ambas partes de la llave (si un ingrediente es fijo **dentro de esa receta**), por lo que depende de la llave completa. El resto de las tablas usa llaves simples, con lo que la 2FN se cumple de forma directa.

**Tercera forma normal.** Los atributos no clave dependen únicamente de la llave de su tabla y la información de otras entidades se referencia por llave foránea en lugar de repetirse:

| Situación | Cómo se evita la dependencia transitiva |
|---|---|
| Nombre de la caja en cada pago | `payments` guarda solo `cash_register_id`; el nombre vive en `cash_registers`. |
| Datos del cajero en cada movimiento, orden o corte | Se referencia `users.id` (`cashier_id`, `closed_by`). |
| Relación N:M recetas–ingredientes | Se resuelve con la tabla asociativa `recipe_ingredients`. |
| Asignación de cajeros a cajas | La relación N:M usuarios–cajas, con sus atributos propios (monto inicial y vigencia), se modela en `register_assignments`. |
| Disponibilidad de salones y brincolines | Un solo calendario (`disponibilidad_recursos`) evita duplicar fechas en cada módulo. |
| Precio cobrado en cada platillo | `order_items.unit_price` no es redundante: es el precio **histórico** al momento de la venta, distinto del precio vigente en `recipes`. |

**Desnormalizaciones identificadas.** Un análisis riguroso del código muestra algunos atributos que no cumplen estrictamente la 3FN. Se documentan como instantáneas históricas deliberadas o como áreas de mejora:

| Atributo | Observación |
|---|---|
| `recipe_ingredients.is_fixed` | Se calcula a partir de `ingredients.type = 'fijo'` al guardar la receta (dependencia transitiva). |
| `tables_restaurant.customer_name` | Repite `orders.customer_name` de la orden que ocupa la mesa. |
| `orders.room_name`, `orders.customer_name` (órdenes de evento) | Instantánea del salón y del responsable para mostrarla en cocina. |
| `event_bookings.selected_bouncers`, `event_bookings.food_items_json` | Listas guardadas como texto; la relación normalizada de brincolines ya existe en `disponibilidad_recursos`. |
| `bouncy_rentals.deposit` y `garantia_cobrada` | Almacenan el mismo valor. |
| `register_assignments.start_date`, `end_date`, `initial_cash` | Columnas heredadas sin uso que duplican `work_date`, `valid_until` e `initial_amount`. |
| `event_bookings.responsible_birthdate`, `bouncy_names`, `bouncy_ids`, `checkout_damages`, `refund_amount` | Columnas heredadas que duplican `responsible_dob`, `selected_bouncers` y `penalty_amount`; el código vigente no las escribe. |
| `bouncy_castles.apto_para_salon` | Duplica `uso_salon`, que es la columna que utiliza el código. |

El núcleo transaccional del modelo (usuarios, catálogos, órdenes, cajas, pagos y cortes) se encuentra en 3FN. Las excepciones anteriores se proponen como refactorización en la sección de mejoras futuras.

### 5.8 Almacenamiento de contraseñas cifradas

Las contraseñas se almacenan **exclusivamente** en la columna **`users.password` (VARCHAR(255))** como un **hash bcrypt** generado con `bcryptjs.hash(password, 8)`. Este proceso ocurre en tres puntos de `src/controllers/authController.js`:

- `createUserByAdmin`: alta de un usuario por el administrador.
- `updateUser`: cambio de contraseña (solo si la nueva contraseña tiene 6 caracteres o más).
- `register`: función de registro (disponible en el controlador, sin ruta pública activa).

La verificación se realiza en `login` mediante `bcryptjs.compare()`; la contraseña original nunca se guarda, se registra en bitácora ni se envía de regreso al cliente.

---

## 6. Diagrama Entidad-Relación (E-R) y diagrama lógico

### 6.1 Diagrama Entidad-Relación

Las relaciones con línea continua corresponden a llaves foráneas declaradas en el motor; las de línea punteada corresponden a relaciones lógicas que el código mantiene sin restricción declarada.

```mermaid
erDiagram
    users {
        int id PK
        varchar name
        varchar email UK
        varchar password "hash bcrypt"
        enum role
        tinyint locked
        int login_attempts
        tinyint puede_rolar_caja
    }
    cash_registers {
        int id PK
        varchar name
        enum module
        tinyint active
    }
    register_assignments {
        int id PK
        int user_id FK
        int register_id FK
        decimal initial_amount
        date work_date
        date valid_until
    }
    payments {
        int id PK
        int cash_register_id FK
        int cashier_id FK
        int order_id FK "logica"
        int booking_id FK "logica"
        int rental_id FK "logica"
        decimal amount
        enum method
        enum type
        enum concept
        varchar notes
        timestamp created_at
    }
    cash_cuts {
        int id PK
        int register_id FK
        int closed_by FK
        date cut_date
        decimal total_sales
        decimal total_refunds
        decimal net_balance
        timestamp created_at
    }
    ingredients {
        int id PK
        varchar name
        enum type
        decimal extra_cost
        enum category
    }
    recipes {
        int id PK
        varchar name
        enum category
        decimal base_price
        decimal price_chica
        decimal price_mediana
        decimal price_familiar
        tinyint active
    }
    recipe_ingredients {
        int recipe_id PK, FK
        int ingredient_id PK, FK
        tinyint is_fixed
    }
    tables_restaurant {
        int id PK
        int number UK
        int capacity
        enum status
        int order_id FK "logica"
    }
    orders {
        int id PK
        varchar ticket_number
        int table_id FK
        int cashier_id FK "logica"
        int event_booking_id FK "logica"
        varchar customer_name
        decimal total
        varchar payment_method
        enum status
        date event_date
    }
    order_items {
        int id PK
        int order_id FK
        int recipe_id FK "logica"
        int quantity
        decimal unit_price
        enum status
    }
    order_item_ingredients {
        int id PK
        int order_item_id FK
        int ingredient_id FK
        enum action
        decimal extra_cost
    }
    event_rooms {
        int id PK
        varchar name
        enum size
        int capacity
        decimal price
        decimal garantia_base
    }
    event_bookings {
        int id PK
        int room_id FK
        varchar booking_code
        date event_date
        varchar responsible_name
        decimal total
        decimal deposit
        decimal garantia_cobrada
        decimal penalty_amount
        enum status
    }
    bouncy_castles {
        int id PK
        varchar name
        decimal price
        decimal guarantee
        tinyint uso_salon
        enum status
    }
    bouncy_rentals {
        int id PK
        int castle_id FK
        varchar customer_name
        date rental_date
        date return_date
        decimal total
        decimal garantia_cobrada
        decimal penalty_amount
        enum status
    }
    disponibilidad_recursos {
        int id PK
        enum recurso_tipo
        int recurso_id FK "logica"
        enum modulo_origen
        int referencia_id FK "logica"
        date fecha_inicio
        date fecha_fin
        enum estado
    }

    users ||--o{ register_assignments : "es asignado"
    cash_registers ||--o{ register_assignments : "recibe cajero"
    cash_registers ||--o{ payments : "registra"
    users |o--o{ payments : "cobra o devuelve"
    cash_registers ||--o{ cash_cuts : "se corta"
    users ||--o{ cash_cuts : "ejecuta"

    recipes ||--o{ recipe_ingredients : "se compone de"
    ingredients ||--o{ recipe_ingredients : "forma parte de"
    tables_restaurant |o--o{ orders : "aloja"
    users |o..o{ orders : "captura"
    orders ||--|{ order_items : "contiene"
    recipes ||..o{ order_items : "se vende como"
    order_items ||--o{ order_item_ingredients : "se modifica con"
    ingredients ||--o{ order_item_ingredients : "se agrega o quita"

    event_rooms ||--o{ event_bookings : "se reserva en"
    bouncy_castles ||--o{ bouncy_rentals : "se renta en"

    orders |o..o{ payments : "genera cobro"
    event_bookings |o..o{ payments : "genera cobros y garantia"
    bouncy_rentals |o..o{ payments : "genera cobros y garantia"
    event_bookings |o..o{ orders : "solicita alimentos"
    event_rooms ||..o{ disponibilidad_recursos : "bloquea fecha SALON"
    bouncy_castles ||..o{ disponibilidad_recursos : "bloquea fecha BRINCOLIN"
    event_bookings ||..o{ disponibilidad_recursos : "origina EVENTOS"
    bouncy_rentals ||..o{ disponibilidad_recursos : "origina BRINCOLINES"
```

**Resumen de cardinalidades**

| Relación | Cardinalidad | Implementación |
|---|---|---|
| `users` – `cash_registers` | **N:M** | Tabla asociativa `register_assignments` (con monto inicial y vigencia). |
| `recipes` – `ingredients` | **N:M** | Tabla asociativa `recipe_ingredients`. |
| `orders` – `order_items` | **1:N** | `order_items.order_id` (ON DELETE CASCADE). |
| `order_items` – `order_item_ingredients` | **1:N** | `order_item_ingredients.order_item_id` (ON DELETE CASCADE). |
| `tables_restaurant` – `orders` | **1:N** | `orders.table_id` (nulo para llevar o eventos; ON DELETE SET NULL). |
| `recipes` – `order_items` | **1:N** | `order_items.recipe_id` (relación lógica). |
| `event_rooms` – `event_bookings` | **1:N** | `event_bookings.room_id`. |
| `bouncy_castles` – `bouncy_rentals` | **1:N** | `bouncy_rentals.castle_id`. |
| `cash_registers` – `payments` | **1:N** | `payments.cash_register_id`. |
| `cash_registers` – `cash_cuts` | **1:N** | `cash_cuts.register_id`. |
| `users` – `payments` / `orders` / `cash_cuts` | **1:N** | `cashier_id`, `closed_by` (en `orders` la relación es lógica). |
| `tables_restaurant` – `orders` (orden activa) | **1:1** | `tables_restaurant.order_id`: una mesa ocupada apunta a una sola orden en curso. |
| `event_bookings` / `bouncy_rentals` – `payments` | **1:N** | Un contrato genera ingreso, garantía, devolución y retención. |

### 6.2 Diagrama lógico (modelo relacional)

```mermaid
flowchart LR
    subgraph SEG["Seguridad y personal"]
        U["<b>users</b><br/>PK id<br/>UNIQUE email<br/>password (bcrypt)<br/>role · locked · puede_rolar_caja"]
        RA["<b>register_assignments</b><br/>PK id<br/>FK user_id<br/>FK register_id<br/>initial_amount · work_date · valid_until"]
    end

    subgraph FIN["Finanzas"]
        CR["<b>cash_registers</b><br/>PK id<br/>name · module · active"]
        P["<b>payments</b><br/>PK id<br/>FK cash_register_id · FK cashier_id<br/>order_id · booking_id · rental_id<br/>amount · method · type · concept"]
        CC["<b>cash_cuts</b><br/>PK id<br/>FK register_id · FK closed_by<br/>total_sales · total_refunds · net_balance"]
    end

    subgraph POS["Cocina y punto de venta"]
        I["<b>ingredients</b><br/>PK id<br/>name · type · extra_cost · category"]
        R["<b>recipes</b><br/>PK id<br/>name · category · base_price"]
        RI["<b>recipe_ingredients</b><br/>PK/FK recipe_id<br/>PK/FK ingredient_id<br/>is_fixed"]
        T["<b>tables_restaurant</b><br/>PK id · UNIQUE number<br/>capacity · status · order_id"]
        O["<b>orders</b><br/>PK id · ticket_number<br/>FK table_id · cashier_id<br/>event_booking_id"]
        OI["<b>order_items</b><br/>PK id<br/>FK order_id · recipe_id<br/>quantity · unit_price · status"]
        OII["<b>order_item_ingredients</b><br/>PK id<br/>FK order_item_id · FK ingredient_id<br/>action · extra_cost"]
    end

    subgraph REN["Rentas y calendario"]
        ER["<b>event_rooms</b><br/>PK id<br/>size · capacity · price · garantia_base"]
        EB["<b>event_bookings</b><br/>PK id · FK room_id<br/>event_date · total · deposit · garantia_cobrada · status"]
        BC["<b>bouncy_castles</b><br/>PK id<br/>price · guarantee · uso_salon · status"]
        BR["<b>bouncy_rentals</b><br/>PK id · FK castle_id<br/>rental_date · return_date · garantia_cobrada · status"]
        DR["<b>disponibilidad_recursos</b><br/>PK id<br/>recurso_tipo · recurso_id<br/>modulo_origen · referencia_id<br/>fecha_inicio · fecha_fin · estado"]
    end

    U -->|1:N| RA
    CR -->|1:N| RA
    CR -->|1:N| P
    U -->|1:N| P
    CR -->|1:N| CC
    U -->|1:N| CC
    R -->|1:N| RI
    I -->|1:N| RI
    T -->|1:N| O
    U -.->|1:N lógica| O
    O -->|1:N| OI
    R -.->|1:N lógica| OI
    OI -->|1:N| OII
    I -->|1:N| OII
    ER -->|1:N| EB
    BC -->|1:N| BR
    O -.->|1:N lógica| P
    EB -.->|1:N lógica| P
    BR -.->|1:N lógica| P
    EB -.->|1:N lógica| O
    ER -.->|SALON| DR
    BC -.->|BRINCOLIN| DR
    EB -.->|EVENTOS| DR
    BR -.->|BRINCOLINES| DR
```

---

## 7. Arquitectura de base de datos y del sistema

### 7.1 Conexión de Node.js con MySQL

La conexión se define en **`src/database/db.js`** con el controlador **`mysql2`**:

- Se crea una **conexión persistente única** (`mysql.createConnection`) al iniciar el servidor, compartida por todos los controladores mediante `require('../database/db')`. Las consultas se encolan y ejecutan de forma asíncrona. (El proyecto no utiliza actualmente un *pool* de conexiones; su adopción se propone como mejora.)
- Los parámetros de conexión **no están escritos en el código**: se leen de variables de entorno cargadas con `dotenv` desde **`src/env/.env`** (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_DATABASE`). En el mismo archivo se configuran `JWT_SECRETO`, `JWT_TIEMPO_EXPIRA` y `JWT_COOKIE_EXPIRES`, y opcionalmente los topes de caja (`TOPE_CAJA_SNACKS`, `TOPE_CAJA_EVENTOS`, `TOPE_CAJA_BRINCOLINES`) y el fondo fijo (`FONDO_FIJO_CAJA`). El repositorio incluye `src/env/.env.example` como plantilla sin valores sensibles.
- Todas las consultas usan **parámetros posicionales (`?`)** o el formato `INSERT ... SET ?`, que `mysql2` escapa automáticamente; esto previene la **inyección SQL**.

### 7.2 Integridad referencial

El motor **InnoDB** valida las llaves foráneas declaradas y aplica acciones referenciales coherentes con el negocio:

| Acción | Dónde se aplica | Efecto |
|---|---|---|
| `ON DELETE CASCADE` | `order_items → orders`, `order_item_ingredients → order_items/ingredients`, `recipe_ingredients → recipes/ingredients`, `register_assignments → users/cash_registers` | Al eliminar el registro padre se eliminan sus dependientes, sin dejar huérfanos. |
| `ON DELETE SET NULL` | `payments.cashier_id → users`, `orders.table_id → tables_restaurant` | Si se elimina un empleado o una mesa, se conserva el historial financiero y de órdenes sin perder el registro. |
| Restricción por defecto | `event_bookings → event_rooms`, `bouncy_rentals → bouncy_castles`, `cash_cuts → users/cash_registers`, `payments → cash_registers` | Impide borrar un salón, brincolín, caja o usuario con historial; el controlador captura el error y muestra el estado `error-en-uso`. |
| Relación lógica (sin restricción) | `orders.cashier_id`, `order_items.recipe_id`, `payments.order_id/booking_id/rental_id`, `disponibilidad_recursos` | La integridad la mantiene el código de los controladores; se propone declarar estas llaves en la sección de mejoras. |

Además, el sistema usa **bajas lógicas** (`active = 0` en salones y recetas, `status = 'baja'` en brincolines) para retirar elementos sin destruir su historial.

### 7.3 Manejo de operaciones financieras, cortes y respaldo

- **Separación contable.** Cada cobro de evento o renta genera dos movimientos independientes en `payments`: `INGRESO_VENTA` (dinero del negocio) y `DEPOSITO_GARANTIA` (dinero en custodia). Al cierre se generan `DEVOLUCION_GARANTIA` y, en su caso, `RETENCION_GARANTIA`.
- **Cortes diarios.** El corte (`reportController.closeDay`) recalcula en el servidor el saldo de la caja y registra el retiro con **una sola sentencia `INSERT`** en `cash_cuts`, operación atómica en InnoDB. La columna `created_at` del corte delimita el periodo del siguiente corte, de modo que ningún movimiento se cuenta dos veces. Si se intenta un corte repetido sin efectivo excedente, el sistema lo rechaza (`corte-sin-excedente`).
- **Auditoría.** Cada movimiento guarda quién lo realizó (`cashier_id`, `closed_by`), cuándo (`created_at`) y por qué (`notes`).
- **Respaldo.** El proyecto incluye `respaldo_base_de_datos.sql`, un volcado generado con `mysqldump` que permite restaurar la estructura y los datos, y `src/database/bd.sql` con el script de creación y los datos iniciales (cajas, mesas, salones y el usuario administrador).

### 7.4 Arquitectura general del sistema

```mermaid
flowchart LR
    subgraph CLIENTE["Cliente (navegador)"]
        V["Vistas EJS renderizadas<br/>Tailwind CSS · modo oscuro<br/>SweetAlert2 · Chart.js · html2pdf"]
        C["Cookie httpOnly<br/>jwt"]
    end

    subgraph SERVIDOR["Servidor Node.js + Express (puerto 3000)"]
        APP["app.js<br/>express.static · urlencoded · json<br/>cookie-parser · motor EJS · dotenv"]
        RT["routes/router.js<br/>Rutas públicas: /login · /logout<br/>Rutas protegidas por módulo"]
        AUTH["middlewares/auth.js<br/>isAuthenticated<br/>jwt.verify + consulta de usuario"]
        ROL["middlewares/roles.js<br/>requireRole(...roles)"]
        subgraph CTRL["Controladores"]
            AC["authController"]
            RC["recipeController"]
            CC["cashController"]
            KC["kitchenController"]
            EC["eventController"]
            BC["bouncyController"]
            RPC["reportController"]
        end
        DB["database/db.js<br/>mysql2 · consultas parametrizadas"]
    end

    ENV[("src/env/.env<br/>credenciales BD · JWT_SECRETO")]
    MYSQL[("MySQL 8 · InnoDB<br/>base de datos login<br/>17 tablas")]

    V -->|"HTTP GET/POST + cookie"| APP
    C -.-> APP
    APP --> RT
    RT -->|"/login"| AC
    RT -->|"rutas protegidas"| AUTH
    AUTH -->|"token válido"| ROL
    AUTH -.->|"token inválido o ausente"| V
    ROL -->|"rol permitido"| CTRL
    ROL -.->|"rol no permitido: redirige a su módulo"| V
    CTRL --> DB
    DB <--> MYSQL
    ENV -.-> APP
    ENV -.-> DB
    CTRL -->|"res.render(vista EJS) o JSON"| V
```

**Flujo de una petición protegida:** el navegador envía la petición con la cookie `jwt` → Express la dirige por `router.js` → `isAuthenticated` verifica la firma del token y recarga el usuario desde la base de datos → `requireRole` compara su rol con los roles autorizados de la ruta → el controlador ejecuta las consultas parametrizadas → se responde con una vista EJS o con JSON (por ejemplo, la API de cocina o la de disponibilidad).

---

## 8. Reglas de negocio

### 8.1 Control de acceso por perfiles y JWT

| Regla | Implementación |
|---|---|
| **RN-01.** Solo usuarios autenticados acceden al sistema; sin token válido se redirige a `/login`. | `isAuthenticated` en `src/middlewares/auth.js`. |
| **RN-02.** La contraseña se verifica contra su hash bcrypt; tras **3 intentos fallidos** la cuenta se bloquea (`locked = 1`) y se informa al usuario cuántos intentos le quedan. | `login` en `authController.js`. |
| **RN-03.** El token JWT contiene `id`, `role` y `puede_rolar_caja`, expira según la configuración y viaja en cookie `httpOnly`; al cerrar sesión se elimina la cookie. | `login` y `logout` en `authController.js`. |
| **RN-04.** Cada ruta declara los roles permitidos; si el rol no está autorizado, el usuario se redirige a **su propio módulo** en lugar de mostrar un error. | `requireRole` en `src/middlewares/roles.js` y `router.js`. |
| **RN-05.** Solo el administrador gestiona usuarios, ingredientes, recetas, mesas, catálogo de salones y brincolines, y asignaciones de caja. El administrador no puede eliminar su propia cuenta. | `router.js`; `deleteUser` en `authController.js`. |
| **RN-06.** Reportes financieros, devoluciones auditadas y cortes de caja: solo `administrador` y `finanzas`. | `router.js` (rutas `/admin/reports`). |
| **RN-07.** Al cambiar los datos de un usuario se reinician sus intentos fallidos y se desbloquea la cuenta; la contraseña solo se cambia si tiene al menos 6 caracteres. | `updateUser` en `authController.js`. |

**Matriz de acceso por rol (ruta de inicio y módulos):**

| Rol | Ruta de inicio | Módulos permitidos |
|---|---|---|
| `administrador` | `/admin` | Todos |
| `cajero` | `/caja` | POS Snacks, Eventos, Brincolines, Recepción |
| `eventos` | `/rentas/eventos` | POS Snacks, Eventos, Brincolines |
| `brincolines` | `/rentas/brincolines` | POS Snacks, Eventos, Brincolines |
| `cocina` | `/cocina` | Monitor de cocina, liberación manual de mesas |
| `recepcion` | `/recepcion` | Recepción de comandas, entrega y liberación de mesas |
| `finanzas` | `/admin/reports` | Reportes financieros, devoluciones y cortes |

### 8.2 Asignación de cajeros (“Rota Caja”)

| Regla | Implementación |
|---|---|
| **RN-08.** Solo los empleados con la etiqueta **Rota Caja** (`puede_rolar_caja = 1`) y que no sean administradores aparecen en la asignación. | `showAssignments` en `reportController.js`. |
| **RN-09.** Cada asignación define **caja** (Snacks, Eventos o Brincolines), **monto inicial** (no negativo, con centavos) y **periodo vigente** (`work_date` a `valid_until` = inicio + días de vigencia − 1). | `createAssignment`, `batchAssignments`; `assignments.ejs`. |
| **RN-10.** En una asignación masiva **no puede repetirse una caja** ni quedar un cajero sin caja; las asignaciones previas que se traslapan con la nueva fecha se reemplazan. | `batchAssignments` (estado `duplicado`). |
| **RN-11.** Al iniciar sesión, un empleado rotativo con asignación vigente es enviado automáticamente al módulo de su caja del día; si no la tiene, va a la ruta de su rol. | Ruta `/` en `router.js`. |

### 8.3 Depósitos en garantía y retenciones

**Eventos en salón** (`eventController.js`)

| Regla | Descripción |
|---|---|
| **RN-12.** Antes de guardar una reservación se valida en el calendario único que **el salón y cada brincolín seleccionado** estén libres en la fecha (estados RESERVADO, EN_CURSO o MANTENIMIENTO bloquean). |
| **RN-13.** Si el evento es **dentro de 3 días o menos**, o el anticipo cubre el total, se exige el **pago total** y el estado inicia en `pagado`; de lo contrario inicia como `apartado`. |
| **RN-14.** La garantía cobrada es la `garantia_base` del salón (por defecto $1,000). El pago se divide contablemente en **INGRESO_VENTA** (pagado − garantía) y **DEPOSITO_GARANTIA** (en custodia). |
| **RN-15.** Al liquidar un evento apartado, el saldo pendiente se registra como INGRESO_VENTA. Al cancelar, se liberan sus fechas en el calendario. |
| **RN-16.** En el check-out se aplica un **porcentaje de retención entre 0% y 100% sobre la garantía cobrada (nunca sobre el total de la renta)**: lo retenido se registra como RETENCION_GARANTIA (ingreso por daños o limpieza) y el resto se devuelve en efectivo como DEVOLUCION_GARANTIA. El evento pasa a `finalizado` y libera salón y brincolines. |
| **RN-17.** Si el paquete incluye alimentos, se genera automáticamente una orden de cocina con la hora de servicio, que el monitor de cocina muestra **solo el día del evento**. El descuento sobre alimentos tiene un tope de 50%. |

**Brincolines a domicilio** (`bouncyController.js`)

| Regla | Descripción |
|---|---|
| **RN-18.** La recolección es **al día siguiente** de la instalación; la disponibilidad se valida para ambos días y contra las reservaciones del salón. |
| **RN-19.** La garantía por defecto es la del brincolín ($500 si no se define). El cobro se separa en INGRESO_VENTA (renta) y DEPOSITO_GARANTIA. |
| **RN-20.** El estado avanza automáticamente: `apartado` → `instalado` en la fecha de renta → `pendiente_recoleccion` en la fecha de devolución. |
| **RN-21.** En la inspección se retiene un porcentaje de la garantía (suciedad 25%, daños 75%, tope 100%). Con **daño físico** la renta queda `con_danos` y el brincolín pasa a `baja`; sin daño queda `recogido` y el brincolín pasa a `mantenimiento` (limpieza) hasta marcarse como limpio y `disponible`. |
| **RN-22.** Un brincolín dado de baja puede ser **sustituido** por otro en sus rentas activas; un cambio de modelo valida disponibilidad y reembolsa la diferencia como REEMBOLSO_VENTA; un reagendado valida la nueva fecha. |
| **RN-23.** Solo los brincolines marcados `uso_salon = 1` y que no estén de baja se ofrecen dentro de los paquetes de eventos. |

**Punto de venta** (`cashController.js`, `kitchenController.js`)

| Regla | Descripción |
|---|---|
| **RN-24.** Cada venta genera un folio de ticket aleatorio `T-######`, se registra como INGRESO_VENTA en la **Caja Snacks** y, si es en mesa, la mesa pasa a `ocupada`. |
| **RN-25.** Las bebidas se marcan como entregadas al momento; los demás platillos pasan a cocina como `pendiente` → `listo` → `entregado`. La mesa solo se libera si se solicita expresamente. |
| **RN-26.** Los ingredientes **fijos** no pueden quitarse, los **movibles** sí, y los **extras** suman su costo adicional; no se permiten ingredientes duplicados en la misma categoría. |

### 8.4 Regla del mismo medio para devoluciones y reembolsos

Implementada en `processRefund` de `reportController.js` y en el modal de devolución de `reports.ejs`:

| Regla | Descripción |
|---|---|
| **RN-27.** La devolución se registra **con el mismo método de pago** del cobro original (efectivo, tarjeta o transferencia); el sistema lo informa como “Vía de reembolso requerida”. |
| **RN-28.** Es **obligatorio capturar el motivo** de la devolución, que se guarda en `notes` junto con el folio original. |
| **RN-29.** **No se reembolsa el costo de un servicio ya ejecutado**: un INGRESO_VENTA de un evento `finalizado` o de una renta `instalado`, `pendiente_recoleccion`, `recogido` o `con_danos` queda bloqueado. |
| **RN-30.** **No se permiten devoluciones duplicadas**: se valida que no exista previamente una devolución del mismo concepto para la misma orden, evento o renta. |
| **RN-31.** Un DEPOSITO_GARANTIA se devuelve como DEVOLUCION_GARANTIA; cualquier otro cobro se devuelve como REEMBOLSO_VENTA. |

### 8.5 Cortes financieros diarios por caja, tope máximo y fondo fijo

Implementados en `getDailyRegisterStatus` y `closeDay` de `reportController.js` y en la sección “Cortes Financieros Diarios por Caja” de `reports.ejs`:

| Regla | Descripción |
|---|---|
| **RN-32.** Cada caja (Snacks, Eventos, Brincolines) tiene su **corte diario independiente**. |
| **RN-33.** **Saldo en caja = base del día + ingresos netos en efectivo** registrados hoy después del último corte. Los ingresos netos son INGRESO_VENTA + RETENCION_GARANTIA − devoluciones de venta, solo en **efectivo**; las garantías en custodia y los cobros con tarjeta o transferencia no forman parte del efectivo físico. |
| **RN-34.** La **base del día** es el **monto inicial** de la asignación Rota Caja vigente (o el fondo fijo si no hay asignación) hasta el primer corte del día; **después de un corte, la base es el fondo fijo**. |
| **RN-35.** **Tope máximo:** $17,000.00 por caja (configurable por caja en `.env`). Si el saldo alcanza o supera el tope, se muestra una alerta destacada, la tarjeta de la caja cambia a rojo con el botón “Corte Inmediato” y el indicador de estatus contabiliza las cajas en tope. |
| **RN-36.** **Fondo fijo:** $5,000.00 (configurable). El corte retira **todo lo que exceda el fondo fijo** (`excedente = saldo − 5,000`) y deja exactamente $5,000.00 en caja para continuar operando. |
| **RN-37.** El corte solo se habilita si el saldo es mayor al fondo fijo; requiere confirmación (saldo actual, monto a retirar y fondo que permanece) y registra el retiro, los totales y el usuario responsable en `cash_cuts`. El monto se recalcula en el servidor, no se toma del navegador. |

---

## 9. Matriz de cumplimiento de requerimientos mínimos

| # | Requerimiento mínimo | Cumplimiento | Evidencia en el proyecto |
|---|---|---|---|
| 1 | **Manejo de perfiles de usuario** | ✅ Cumple. Siete perfiles: `administrador`, `cajero`, `cocina`, `recepcion`, `eventos`, `brincolines` y `finanzas`, con ruta de inicio propia. El administrador da de alta, edita, desbloquea y elimina usuarios. | `src/controllers/authController.js` (`listUsers`, `createUserByAdmin`, `updateUser`, `deleteUser`); `src/views/users.ejs`; columna `users.role`. |
| 2 | **Mínimo 5 secciones** | ✅ Cumple con 12 secciones: Dashboard, Usuarios, Ingredientes, Recetas, Mesas, Punto de venta, Cocina (KDS), Recepción, Eventos, Brincolines, Finanzas y Asignación de cajas. | `src/routes/router.js`; vistas `dashboard.ejs`, `users.ejs`, `ingredients.ejs`, `recipes.ejs`, `recipe-form.ejs`, `tables.ejs`, `caja.ejs`, `ticket.ejs`, `cocina.ejs`, `recepcion.ejs`, `eventos.ejs`, `brincolines.ejs`, `reports.ejs`, `assignments.ejs`. |
| 3 | **Login con contraseña encriptada** | ✅ Cumple. Hash bcrypt (costo 8) al crear o actualizar; verificación con `bcryptjs.compare`; bloqueo tras 3 intentos. | `src/controllers/authController.js` (`login`, `createUserByAdmin`, `updateUser`); `src/views/login.ejs`; columna `users.password`. |
| 4 | **Base de datos en 3FN** | ✅ Cumple en el núcleo transaccional: llaves primarias en todas las tablas, tablas asociativas para relaciones N:M, referencias por llave foránea y precios históricos por renglón. Las desnormalizaciones puntuales están identificadas en la sección 5.7. | Estructura verificada en la base de datos en ejecución (sección 5 de este documento); `src/database/bd.sql`; `respaldo_base_de_datos.sql`. |
| 5 | **Diseño responsive** | ✅ Cumple. Tailwind CSS con puntos de quiebre `sm:`, `md:`, `lg:`, `xl:`, rejillas adaptativas, tablas con desplazamiento horizontal y modo claro/oscuro persistente. | Vistas `eventos.ejs`, `brincolines.ejs`, `reports.ejs`, `recepcion.ejs`, `recipe-form.ejs`, `tables.ejs`, `dashboard.ejs`, `users.ejs`; `src/public/css/`. |
| 6 | **Seguridad con JWT** | ✅ Cumple. Token firmado con `JWT_SECRETO`, con expiración configurable, en cookie `httpOnly`, verificado en cada petición protegida y con revalidación del usuario contra la base de datos. | `src/controllers/authController.js` (`jwt.sign`); `src/middlewares/auth.js` (`isAuthenticated`, `jwt.verify`); `src/env/.env.example`. |
| 7 | **Restricción de acceso por rol** | ✅ Cumple. Cada ruta declara los roles autorizados; los accesos no permitidos se redirigen al módulo del usuario. | `src/middlewares/roles.js` (`requireRole`); `src/routes/router.js`. |

---

## 10. Conclusiones

### 10.1 Resultados obtenidos

El sistema desarrollado integra en una sola aplicación web las tres líneas de negocio del establecimiento (comida rápida, renta de brincolines y salón de eventos), que tradicionalmente se administrarían con herramientas separadas o en papel. La organización en capas (rutas, middlewares, controladores, vistas y base de datos) siguiendo el patrón MVC permitió desarrollar los módulos de forma incremental sin que la incorporación de uno afectara a los demás.

Desde el punto de vista de datos, el modelo relacional de 17 tablas mantiene la integridad mediante llaves foráneas, acciones en cascada y bajas lógicas. El **calendario único de recursos** resolvió uno de los problemas operativos más relevantes: impedir que un mismo brincolín o salón se comprometa dos veces en la misma fecha desde módulos distintos.

### 10.2 Ventajas de la digitalización del negocio

- **Control financiero real por caja:** la separación entre ingresos, garantías en custodia, retenciones y reembolsos evita confundir dinero que debe devolverse con utilidad del negocio.
- **Trazabilidad completa:** cada movimiento registra quién lo realizó, cuándo, por qué medio de pago y con qué justificación.
- **Reducción del riesgo de efectivo:** la alerta de tope máximo y el corte con fondo fijo limitan el efectivo acumulado en cada caja durante el día.
- **Operación coordinada:** el punto de venta, la cocina y la recepción comparten el estado de cada orden en tiempo real, y los pedidos de eventos llegan a cocina el día programado.
- **Información para decidir:** indicadores, gráficas y exportación de reportes a PDF y CSV.

### 10.3 Seguridad implementada

La seguridad se aplicó en varias capas: contraseñas cifradas con bcrypt, autenticación sin estado con JWT en cookie `httpOnly`, bloqueo de cuentas por intentos fallidos, autorización por rol en cada ruta, consultas SQL parametrizadas contra inyección, credenciales fuera del código fuente en variables de entorno y validaciones del lado del servidor en las operaciones críticas (devoluciones, cortes y asignaciones), sin depender únicamente de las validaciones de la interfaz.

### 10.4 Posibles mejoras futuras

1. **Pool de conexiones y transacciones:** sustituir la conexión única por `mysql.createPool` y agrupar en transacciones (`BEGIN/COMMIT/ROLLBACK`) las operaciones de varios pasos, como la creación de un evento con sus pagos y bloqueos de calendario.
2. **Integridad referencial completa:** declarar llaves foráneas para `payments.order_id`, `booking_id`, `rental_id`, `orders.cashier_id` y `order_items.recipe_id`, y restaurar el índice único de `orders.ticket_number`.
3. **Refactorización hacia 3FN estricta:** reemplazar `selected_bouncers` y `food_items_json` por tablas relacionales, eliminar las columnas heredadas de `register_assignments`, `event_bookings` y `bouncy_castles`, y derivar `is_fixed` del tipo de ingrediente.
4. **Endurecimiento de seguridad:** validar `locked` y `active` en el middleware de autenticación, unificar la función `requireRole` (duplicada en `auth.js` y `roles.js`), agregar protección CSRF y limitar la frecuencia de intentos de inicio de sesión.
5. **Migraciones versionadas y pruebas automatizadas:** mantener el esquema mediante migraciones para que el script del repositorio refleje la base de datos vigente, y agregar pruebas unitarias y de integración para las reglas financieras.
6. **Funcionalidades de negocio:** control de existencias de insumos, facturación electrónica (CFDI), notificaciones a clientes y un historial consultable de cortes de caja.
