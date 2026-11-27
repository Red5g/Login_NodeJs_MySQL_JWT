const jwt = require('jsonwebtoken')
const { promisify } = require('util')
const conexion = require('../database/db')

exports.isAuthenticated = async (req, res, next) => {
    // Verificamos la cookie
    if (!req.cookies.jwt) return res.redirect('/login')

    try {
        const decoded = await promisify(jwt.verify)(req.cookies.jwt, process.env.JWT_SECRETO)

        conexion.query('SELECT id, name, email, role FROM users WHERE id = ?', [decoded.id], (err, results) => {
            if (err || !results.length) {
                res.clearCookie('jwt')
                return res.redirect('/login')
            }
            req.user = results[0]
            res.locals.user = results[0]
            return next()
        })
    } catch (error) {
        console.log('JWT error:', error.message)
        res.clearCookie('jwt')
        return res.redirect('/login')
    }
}

exports.requireRole = (...roles) => {
    return (req, res, next) => {
        if (!req.user) return res.redirect('/login')
        
        if (!roles.includes(req.user.role)) {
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