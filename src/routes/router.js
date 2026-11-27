const express = require('express') // Importa el framework Express para gestionar peticiones y respuestas HTTP
const router = express.Router() // Crea una instancia modular de enrutador para agrupar las rutas del sistema
const conexion = require('../database/db') // Importa el pool/conexión MySQL para consultar asignaciones activas de caja
const authController = require('../controllers/authController') // Controlador de inicio de sesión, cierre de sesión y gestión de usuarios
const { isAuthenticated } = require('../middlewares/auth') // Middleware que verifica que exista una sesión de usuario válida
const { requireRole } = require('../middlewares/roles') // Middleware fábrica que restringe el acceso según los roles permitidos
const recipeController = require('../controllers/recipeController') // Controlador CRUD para ingredientes, recetas y mesas
const cashController = require('../controllers/cashController') // Controlador del punto de venta (POS), tickets y recepción de comandas
const kitchenController = require('../controllers/kitchenController') // Controlador de pantalla de cocina (KDS) y liberación de mesas
const eventController = require('../controllers/eventController') // Controlador de renta de salones, disponibilidad y check-out de eventos
const bouncyController = require('../controllers/bouncyController') // Controlador de inventario, limpieza, inspección y renta de brincolines
const reportController = require('../controllers/reportController') // Controlador de dashboard, reportes financieros, reembolsos y rotación de cajas

// PÚBLICAS
router.get('/login', (req, res) => res.render('login', { alert: false })) // Renderiza la vista de inicio de sesión sin alertas iniciales
router.post('/login', authController.login) // Procesa credenciales y crea la sesión del usuario
router.get('/logout', authController.logout) // Destruye la sesión activa y redirige al formulario de acceso

// DASHBOARD (Redirección según caja asignada vigente o rol fijo)
router.get('/', isAuthenticated, (req, res) => { // Punto de entrada principal tras autenticarse
    const role = req.user.role // Obtiene el rol base asignado al usuario en sesión
    const rutasBase = { // Mapa de rutas predeterminadas cuando no aplica rotación temporal de caja
        administrador: '/admin', // Panel general de administración
        cajero: '/caja', // Punto de venta de alimentos y bebidas
        cocina: '/cocina', // Monitor de preparación de órdenes (KDS)
        recepcion: '/recepcion', // Vista de entrega de comandas y control de mesas
        eventos: '/rentas/eventos', // Módulo de reservación y contratos de salones
        brincolines: '/rentas/brincolines', // Módulo de renta e inspección de inflables
        finanzas: '/admin/reports' // Módulo de auditoría y cortes financieros
    } // Fin del diccionario de rutas base

    const sql = `
        SELECT u.puede_rolar_caja, c.name AS register_name
        FROM users u
        LEFT JOIN register_assignments ra 
            ON u.id = ra.user_id AND CURDATE() BETWEEN ra.work_date AND ra.valid_until
        LEFT JOIN cash_registers c 
            ON ra.register_id = c.id
        WHERE u.id = ?
        ORDER BY ra.id DESC
        LIMIT 1
    ` // Consulta si el usuario tiene rotación habilitada y cuál caja tiene asignada en la fecha actual

    conexion.query(sql, [req.user.id], (err, rows) => { // Ejecuta la verificación de asignación vigente en base de datos
        if (!err && rows && rows.length > 0 && rows[0].puede_rolar_caja === 1 && rows[0].register_name) { // Valida que el empleado pueda rolar y tenga caja activa hoy
            const cajaAsignada = rows[0].register_name.toLowerCase() // Normaliza el nombre de la caja para compararlo sin sensibilidad a mayúsculas
            if (cajaAsignada.includes('snacks')) return res.redirect('/caja') // Envía al POS de snacks si le corresponde esa terminal
            if (cajaAsignada.includes('eventos')) return res.redirect('/rentas/eventos') // Envía al módulo de salones si fue asignado a eventos
            if (cajaAsignada.includes('brincolines')) return res.redirect('/rentas/brincolines') // Envía al módulo de inflables si fue asignado a brincolines
        } // Fin de redirección por turno rotativo
        return res.redirect(rutasBase[role] || '/login') // Redirige a la ruta fija del rol o devuelve a login si el rol no es reconocido
    }) // Fin de consulta SQL
}) // Fin de ruta raíz

// ADMIN
router.get('/admin', isAuthenticated, requireRole('administrador'), reportController.showDashboard) // Muestra indicadores globales del negocio solo al administrador
router.get('/admin/users', isAuthenticated, requireRole('administrador'), authController.listUsers) // Lista cuentas de empleados y permisos de rotación
router.post('/admin/users', isAuthenticated, requireRole('administrador'), authController.createUserByAdmin) // Registra un nuevo usuario en el sistema
router.post('/admin/users/:id', isAuthenticated, requireRole('administrador'), authController.updateUser) // Actualiza datos, rol o contraseña de un usuario existente
router.get('/admin/users/:id/delete', isAuthenticated, requireRole('administrador'), authController.deleteUser) // Elimina o desactiva la cuenta de un usuario

// INGREDIENTES
router.get('/admin/ingredients', isAuthenticated, requireRole('administrador'), recipeController.listIngredients) // Muestra el catálogo de insumos fijos, movibles y extras
router.post('/admin/ingredients', isAuthenticated, requireRole('administrador'), recipeController.createIngredient) // Da de alta un nuevo ingrediente con su regla y costo extra
router.post('/admin/ingredients/:id', isAuthenticated, requireRole('administrador'), recipeController.updateIngredient) // Modifica nombre, tipo, categoría o precio de un ingrediente
router.get('/admin/ingredients/:id/delete', isAuthenticated, requireRole('administrador'), recipeController.deleteIngredient) // Elimina un ingrediente si no está vinculado a recetas activas

// RECETAS
router.get('/admin/recipes', isAuthenticated, requireRole('administrador'), recipeController.listRecipes) // Lista los platillos y bebidas configurados en el menú
router.get('/admin/recipes/new', isAuthenticated, requireRole('administrador'), recipeController.showCreateRecipe) // Despliega el formulario para crear una nueva receta
router.post('/admin/recipes', isAuthenticated, requireRole('administrador'), recipeController.createRecipe) // Guarda una receta nueva junto con su composición de ingredientes
router.get('/admin/recipes/:id/edit', isAuthenticated, requireRole('administrador'), recipeController.showEditRecipe) // Carga los datos actuales de una receta para edición
router.post('/admin/recipes/:id', isAuthenticated, requireRole('administrador'), recipeController.updateRecipe) // Actualiza precios, imagen e ingredientes de una receta
router.get('/admin/recipes/:id/delete', isAuthenticated, requireRole('administrador'), recipeController.deleteRecipe) // Elimina o desactiva un platillo del menú

// MESAS (SOLO ADMIN)
router.get('/admin/tables', isAuthenticated, requireRole('administrador'), recipeController.listTables) // Muestra la configuración de mesas del comedor
router.post('/admin/tables', isAuthenticated, requireRole('administrador'), recipeController.createTable) // Registra una nueva mesa con su capacidad
router.get('/admin/tables/:id/delete', isAuthenticated, requireRole('administrador'), recipeController.deleteTable) // Elimina una mesa del catálogo
router.post('/admin/tables/:id', isAuthenticated, requireRole('administrador'), recipeController.updateTable) // Actualiza el número o capacidad de una mesa

// CAJA SNACKS (Habilitada para los 3 cajeros rotativos + admin)
router.get('/caja', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), cashController.showPOS) // Abre la interfaz del punto de venta de alimentos
router.post('/caja/crear', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), cashController.createOrder) // Registra una orden de venta, calcula cambio y la envía a cocina
router.get('/caja/ticket/:id', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador', 'cocina', 'recepcion'), cashController.showTicket) // Genera la vista imprimible del ticket de compra

// COCINA
router.get('/cocina', isAuthenticated, requireRole('cocina', 'administrador'), kitchenController.showKDS) // Muestra el monitor en tiempo real de comandas pendientes
router.get('/cocina/api/pedidos', isAuthenticated, requireRole('cocina', 'administrador', 'cajero', 'eventos', 'brincolines', 'recepcion'), kitchenController.getOrdersAPI) // Endpoint JSON para refrescar estados de pedidos sin recargar la página
router.post('/cocina/ready-all/:id', isAuthenticated, requireRole('cocina', 'administrador'), kitchenController.markOrderAsReady) // Marca todos los platillos de una orden como listos para entrega
router.post('/cocina/deliver-all/:id', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador', 'cocina', 'recepcion'), kitchenController.markOrderAsDelivered) // Confirma la entrega final del pedido al cliente

// RECEPCION COMANDAS
router.get('/recepcion', isAuthenticated, requireRole('cajero', 'administrador', 'recepcion'), cashController.showReception) // Panel de seguimiento de entrega de órdenes y ocupación de mesas
router.post('/cocina/api/liberar-mesa-manual', isAuthenticated, requireRole('cajero', 'administrador', 'cocina', 'recepcion'), kitchenController.freeTableManual) // Libera manualmente una mesa ocupada desde recepción o caja

// CAJA EVENTOS (Habilitada para los 3 cajeros rotativos + admin)
router.get('/rentas/eventos', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), eventController.showPanel) // Carga el módulo de cotización, contratos y gestión de salones
router.get('/rentas/eventos/api/disponibilidad', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), eventController.checkAvailability) // Verifica vía AJAX si un paquete/salón está libre en una fecha
router.post('/rentas/eventos/crear', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), eventController.createBooking) // Guarda la reserva con firma digital, brincolines y orden de comida programada
router.post('/rentas/eventos/:id/status', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), eventController.updateBookingStatus) // Actualiza el estado financiero del evento (ej. de apartado a pagado)
router.post('/rentas/eventos/:id/checkout', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), eventController.checkoutEvent) // Procesa la inspección de salida y calcula retención o reembolso de garantía
router.get('/rentas/eventos/api/brincolines-ocupados', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), eventController.checkBouncerAvailability) // Devuelve los inflables ya reservados en una fecha específica

// SALONES (Catálogo de Renta de Espacios)
router.post('/rentas/salones', isAuthenticated, requireRole('administrador'), eventController.createRoom) // Agrega un nuevo paquete de salón con su capacidad, precio y garantía
router.get('/rentas/salones/:id/delete', isAuthenticated, requireRole('administrador'), eventController.deleteRoom) // Desactiva un paquete de salón del catálogo
router.post('/rentas/salones/:id/update', isAuthenticated, requireRole('administrador'), eventController.updateRoom) // Actualiza tarifas, aforo o depósito base de un paquete existente

// CAJA BRINCOLINES (Habilitada para los 3 cajeros rotativos + admin)
router.get('/rentas/brincolines', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), bouncyController.showPanel) // Carga el panel operativo de renta a domicilio e inventario de inflables
router.get('/rentas/brincolines/api/disponibilidad', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), bouncyController.checkDateAvailability) // Consulta disponibilidad de brincolines para una fecha solicitada
router.post('/rentas/brincolines/crear-brincolin', isAuthenticated, requireRole('administrador'), bouncyController.createCastle) // Registra un nuevo brincolín en el catálogo (solo administrador)
router.post('/rentas/brincolines/crear-renta', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), bouncyController.createRental) // Crea un contrato de renta de brincolín a domicilio
router.post('/rentas/brincolines/:id/editar', isAuthenticated, requireRole('administrador'), bouncyController.updateCastle) // Edita especificaciones, tarifa o imagen de un brincolín
router.get('/rentas/brincolines/:id/eliminar', isAuthenticated, requireRole('administrador'), bouncyController.deleteCastlePermanently) // Elimina permanentemente un brincolín del catálogo
router.post('/rentas/brincolines/:id/baja', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), bouncyController.deactivateCastle) // Envía un brincolín a mantenimiento o baja operativa por daño
router.get('/rentas/brincolines/limpiar/:id', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), bouncyController.finishCleaning) // Marca como limpia y disponible una unidad tras su sanitización
router.post('/rentas/brincolines/:id/inspeccion/:castle_id', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), bouncyController.processInspection) // Registra el checklist de devolución por cada brincolín rentado
router.post('/rentas/brincolines/procesar-reembolso', isAuthenticated, requireRole('cajero', 'eventos', 'brincolines', 'administrador'), bouncyController.processRefund) // Ejecuta la devolución monetaria de la garantía tras aprobar inspección
router.get('/rentas/brincolines/restaurar/:id', isAuthenticated, requireRole('administrador'), bouncyController.restoreCastle) // Reincorpora al inventario activo un brincolín previamente dado de baja

// FINANZAS Y ASIGNACIONES
router.get('/admin/reports', isAuthenticated, requireRole('administrador', 'finanzas'), reportController.showReports) // Despliega cortes de caja, ingresos consolidados y garantías pendientes
router.post('/admin/reports/refund/:id', isAuthenticated, requireRole('administrador', 'finanzas'), reportController.processRefund) // Autoriza y registra la entrega de un reembolso desde el panel financiero
router.post('/admin/reports/close-day', isAuthenticated, requireRole('administrador', 'finanzas'), reportController.closeDay) // Realiza el corte diario de una caja y deja el fondo inicial como base

// ASIGNACIONES (SOLO ADMIN)
router.get('/admin/assignments', isAuthenticated, requireRole('administrador'), reportController.showAssignments) // Muestra el calendario de asignación de cajeros por terminal
router.post('/admin/assignments', isAuthenticated, requireRole('administrador'), reportController.createAssignment) // Crea una asignación individual de caja con rango de vigencia
router.post('/admin/assignments/batch', isAuthenticated, requireRole('administrador'), reportController.batchAssignments) // Genera asignaciones masivas de turnos para múltiples cajeros
router.post('/admin/assignments/swap', isAuthenticated, requireRole('administrador'), reportController.swapAssignments) // Intercambia la caja asignada entre dos empleados rotativos

module.exports = router // Exporta el enrutador configurado para montarlo en la aplicación principal de Express