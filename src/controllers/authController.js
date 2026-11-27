const jwt = require('jsonwebtoken')
const bcryptjs = require('bcryptjs')
const conexion = require('../database/db')
const { promisify } = require('util')

// REGISTRO
exports.register = async (req, res) => {
    try {
        const { name, email, password, password2, role } = req.body

        if (!name || !email || !password || !password2) {
            return res.render('register', { alert: true, alertTitle: 'Advertencia', alertMessage: 'Todos los campos son obligatorios', alertIcon: 'warning', showConfirmButton: true, timer: false, ruta: 'register' })
        }
        if (password !== password2) {
            return res.render('register', { alert: true, alertTitle: 'Error', alertMessage: 'Las contraseñas no coinciden', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'register' })
        }
        if (password.length < 6) {
            return res.render('register', { alert: true, alertTitle: 'Error', alertMessage: 'La contraseña debe tener al menos 6 caracteres', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'register' })
        }

        conexion.query('SELECT id FROM users WHERE email = ?', [email], async (err, results) => {
            if (err) {
                return res.render('register', { alert: true, alertTitle: 'Error', alertMessage: 'Error del servidor', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'register' })
            }
            if (results.length > 0) {
                return res.render('register', { alert: true, alertTitle: 'Error', alertMessage: 'Ese correo ya está registrado', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'register' })
            }

            const passHash = await bcryptjs.hash(password, 8)

            conexion.query('INSERT INTO users SET ?', { name, email, password: passHash, role: role || 'cajero', puede_rolar_caja: 0 }, (error2) => {
                if (error2) {
                    return res.render('register', { alert: true, alertTitle: 'Error', alertMessage: 'No se pudo registrar', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'register' })
                }
                res.render('login', { alert: true, alertTitle: 'Registro exitoso', alertMessage: 'Ahora puedes iniciar sesión', alertIcon: 'success', showConfirmButton: true, timer: false, ruta: 'login' })
            })
        })
    } catch (error) {
        res.status(500).send('Error interno del servidor')
    }
}

// LOGIN (Con Cookies + Soporte de Rotación de Cajas)
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body

        if (!email || !password) {
            return res.render('login', { alert: true, alertTitle: 'Advertencia', alertMessage: 'Ingrese un email y password', alertIcon: 'info', showConfirmButton: true, timer: false, ruta: 'login' })
        }

        conexion.query('SELECT * FROM users WHERE email = ?', [email], async (error, results) => {
            if (error) {
                return res.render('login', { alert: true, alertTitle: 'Error', alertMessage: 'Error del servidor', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'login' })
            }

            if (!results || results.length === 0) {
                return res.render('login', { alert: true, alertTitle: 'Error', alertMessage: 'Usuario y/o Password incorrectos', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'login' })
            }

            const user = results[0]

            if (user.locked === 1) {
                return res.render('login', { alert: true, alertTitle: 'Cuenta Bloqueada', alertMessage: 'Has superado el límite de intentos. Contacta al administrador.', alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'login' })
            }

            const passwordMatch = await bcryptjs.compare(password, user.password)
            if (!passwordMatch) {
                const newAttempts = (user.login_attempts || 0) + 1
                const shouldLock = newAttempts >= 3 ? 1 : 0
                conexion.query('UPDATE users SET login_attempts = ?, locked = ? WHERE id = ?', [newAttempts, shouldLock, user.id])
                
                let msg = 'Usuario y/o Password incorrectos'
                if (shouldLock) msg = 'Cuenta bloqueada por 3 intentos fallidos. Contacta al administrador.'
                else msg = `Password incorrecto. Te quedan ${3 - newAttempts} intentos.`
                
                return res.render('login', { alert: true, alertTitle: 'Error', alertMessage: msg, alertIcon: 'error', showConfirmButton: true, timer: false, ruta: 'login' })
            }
            
            conexion.query('UPDATE users SET login_attempts = 0 WHERE id = ?', [user.id])

            const token = jwt.sign(
                { id: user.id, role: user.role, puede_rolar_caja: user.puede_rolar_caja },
                process.env.JWT_SECRETO,
                { expiresIn: process.env.JWT_TIEMPO_EXPIRA }
            )

            const cookiesOptions = {
                expires: new Date(Date.now() + process.env.JWT_COOKIE_EXPIRES * 24 * 60 * 60 * 1000),
                httpOnly: true
            }
            res.cookie('jwt', token, cookiesOptions)

            // Redirige a '/' donde se consulta la caja vigente en la fecha actual
            return res.render('login', {
                alert: true,
                alertTitle: 'Conexión exitosa',
                alertMessage: '¡LOGIN CORRECTO!',
                alertIcon: 'success',
                showConfirmButton: false,
                timer: 800,
                ruta: ''
            })
        })
    } catch (error) {
        res.status(500).send('Error interno del servidor')
    }
}

// Cerrar sesión
exports.logout = (req, res) => {
    res.clearCookie('jwt')
    return res.redirect('/login')
}

// CRUD USUARIOS
exports.listUsers = (req, res) => {
    const sql = `
        SELECT u.id, u.name, u.email, u.role, u.puede_rolar_caja, c.name AS register_name
        FROM users u
        LEFT JOIN register_assignments ra 
            ON u.id = ra.user_id AND CURDATE() BETWEEN ra.work_date AND ra.valid_until
        LEFT JOIN cash_registers c 
            ON ra.register_id = c.id
        ORDER BY u.id
    `
    conexion.query(sql, (error, users) => {
        if (error) return res.status(500).send('No se pudieron cargar los usuarios')
        res.render('users', { user: req.user, users, estado: req.query.estado })
    })
}

exports.updateUser = async (req, res) => {
    const id = Number(req.params.id)
    const { name, email, role, password, puede_rolar_caja } = req.body
    const rolesValidos = ['administrador', 'cajero', 'cocina', 'recepcion', 'eventos', 'brincolines', 'finanzas']
    const rolaCaja = puede_rolar_caja === '1' || puede_rolar_caja === true ? 1 : 0
    
    if (!Number.isSafeInteger(id) || id < 1 || !name || !email || !rolesValidos.includes(role)) {
        return res.redirect('/admin/users?estado=datos-invalidos')
    }

    conexion.query('SELECT id FROM users WHERE email = ? AND id <> ?', [email, id], async (err, results) => {
        if (err) return res.redirect('/admin/users?estado=error')
        if (results.length) return res.redirect('/admin/users?estado=correo-registrado')

        let sql = ''
        let params = []

        if (password && password.length >= 6) {
            const hash = await bcryptjs.hash(password, 8)
            sql = 'UPDATE users SET name = ?, email = ?, role = ?, password = ?, puede_rolar_caja = ?, login_attempts = 0, locked = 0 WHERE id = ?'
            params = [name.trim(), email.trim(), role, hash, rolaCaja, id]
        } else {
            sql = 'UPDATE users SET name = ?, email = ?, role = ?, puede_rolar_caja = ?, login_attempts = 0, locked = 0 WHERE id = ?'
            params = [name.trim(), email.trim(), role, rolaCaja, id]
        }

        conexion.query(sql, params, (err2, result) => {
            if (err2) return res.redirect('/admin/users?estado=error')
            res.redirect(`/admin/users?estado=${result.affectedRows ? 'actualizado' : 'no-encontrado'}`)
        })
    })
}

exports.createUserByAdmin = async (req, res) => {
    try {
        const { name, email, password, password2, role, puede_rolar_caja } = req.body
        const rolaCaja = puede_rolar_caja === '1' || puede_rolar_caja === true ? 1 : 0

        if (!name || !email || !password || !password2) return res.redirect('/admin/users?estado=datos-invalidos')
        if (password !== password2) return res.redirect('/admin/users?estado=password-no-coincide')
        if (password.length < 6) return res.redirect('/admin/users?estado=datos-invalidos')

        conexion.query('SELECT id FROM users WHERE email = ?', [email], async (err, results) => {
            if (err) return res.redirect('/admin/users?estado=error')
            if (results.length) return res.redirect('/admin/users?estado=correo-registrado')

            const passHash = await bcryptjs.hash(password, 8)
            conexion.query(
                'INSERT INTO users (name, email, password, role, puede_rolar_caja) VALUES (?, ?, ?, ?, ?)',
                [name.trim(), email.trim(), passHash, role || 'cajero', rolaCaja],
                (err2) => {
                    if (err2) {
                        console.log(err2)
                        return res.redirect('/admin/users?estado=error')
                    }
                    res.redirect('/admin/users?estado=creado')
                }
            )
        })
    } catch (e) {
        res.redirect('/admin/users?estado=error')
    }
}

exports.deleteUser = (req, res) => {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id < 1) return res.redirect('/admin/users?estado=no-encontrado')
    if (id === Number(req.user.id)) return res.redirect('/admin/users?estado=no-puedes-eliminarte')

    conexion.query('DELETE FROM users WHERE id = ?', [id], (error, result) => {
        if (error) return res.status(500).send('Error al eliminar')
        res.redirect(`/admin/users?estado=${result.affectedRows ? 'eliminado' : 'no-encontrado'}`)
    })
}