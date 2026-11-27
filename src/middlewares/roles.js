exports.requireRole = (...roles) => {
    return (req, res, next) => {
        if (!req.user) return res.redirect('/login')
        
        if (!roles.includes(req.user.role)) {
            // Si no tiene el rol, lo regresamos a su módulo correspondiente en lugar de lanzar un error de texto
            const rutas = {
                administrador: '/admin', cajero: '/caja', cocina: '/cocina',
                recepcion: '/recepcion', eventos: '/rentas/eventos',
                brincolines: '/rentas/brincolines', finanzas: '/admin/reports'
            }
            return res.redirect(rutas[req.user.role] || '/login')
        }
        next()
    }
}