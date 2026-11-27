const conexion = require('../database/db')

// Helper para obtener fecha local YYYY-MM-DD sin desfase UTC
function getLocalISODate() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

// Helper para sumar días a una fecha YYYY-MM-DD y devolver YYYY-MM-DD
function addDaysToISODate(isoDate, daysToAdd) {
    const dateObj = new Date(isoDate + 'T00:00:00');
    dateObj.setDate(dateObj.getDate() + daysToAdd);
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// ==========================================
// DASHBOARD PRINCIPAL (VENTAS)
// ==========================================
exports.showDashboard = (req, res) => {
    const sqlHoy = `
        SELECT SUM(amount) as total FROM payments
        WHERE concept IN ('INGRESO_VENTA', 'RETENCION_GARANTIA') AND DATE(created_at) = CURDATE()
    `;
    const sqlMes = `
        SELECT SUM(amount) as total FROM payments
        WHERE concept IN ('INGRESO_VENTA', 'RETENCION_GARANTIA')
          AND MONTH(created_at) = MONTH(CURDATE()) AND YEAR(created_at) = YEAR(CURDATE())
    `;

    conexion.query(sqlHoy, (errHoy, resHoy) => {
        if (errHoy) { console.error("Error ventas hoy:", errHoy); }
        
        conexion.query(sqlMes, (errMes, resMes) => {
            if (errMes) { console.error("Error ventas mes:", errMes); }

            const todaySales = (resHoy && resHoy[0] && resHoy[0].total) ? resHoy[0].total : 0;
            const monthSales = (resMes && resMes[0] && resMes[0].total) ? resMes[0].total : 0;

            res.render('dashboard', { 
                user: req.user, 
                todaySales: Number(todaySales).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                monthSales: Number(monthSales).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
            });
        });
    });
};

// ==========================================
// ASIGNACIÓN DE CAJEROS
// ==========================================
exports.showAssignments = (req, res) => {
    const date = req.query.date || getLocalISODate();
    const validityDays = req.query.validity_days || '7';
    
    // Traer exclusivamente a los usuarios activos con etiqueta "Rota Caja" (puede_rolar_caja = 1)
    conexion.query(
        'SELECT id, name, role, puede_rolar_caja FROM users WHERE role != "administrador" AND puede_rolar_caja = 1 ORDER BY id ASC',
        (err, users) => {
            if (err) return res.status(500).send('Error al cargar usuarios');

            conexion.query('SELECT * FROM cash_registers ORDER BY id ASC', (err2, registers) => {
                if (err2) return res.status(500).send('Error al cargar cajas');

                conexion.query(`
                    SELECT 
                        ra.id,
                        ra.user_id,
                        ra.register_id,
                        ra.initial_amount,
                        DATE_FORMAT(ra.work_date, '%Y-%m-%d') AS work_date,
                        DATE_FORMAT(ra.valid_until, '%Y-%m-%d') AS valid_until,
                        u.name AS user_name,
                        c.name AS register_name 
                    FROM register_assignments ra
                    JOIN users u ON ra.user_id = u.id
                    JOIN cash_registers c ON ra.register_id = c.id
                    WHERE ? BETWEEN ra.work_date AND ra.valid_until
                    ORDER BY ra.id DESC
                `, [date], (err3, assignments) => {
                    if (err3) return res.status(500).send('Error al cargar asignaciones');

                    res.render('assignments', { 
                        user: req.user, 
                        users, 
                        registers, 
                        assignments, 
                        currentDate: date,
                        validityDays,
                        estado: req.query.estado 
                    });
                });
            });
        }
    );
}

exports.createAssignment = (req, res) => {
    const { user_id, register_id, work_date, validity_days, initial_amount } = req.body;

    if (!register_id || register_id === '') {
        conexion.query('DELETE FROM register_assignments WHERE user_id = ? AND work_date = ?', [user_id, work_date], (err) => {
            if (err) {
                console.error("Error al eliminar asignación:", err);
                return res.redirect(`/admin/assignments?date=${work_date}&estado=error`);
            }
            return res.redirect(`/admin/assignments?date=${work_date}&estado=creado`);
        });
        return;
    }

    const days = parseInt(validity_days, 10) || 1;
    const valid_until = addDaysToISODate(work_date, days - 1);
    const amount = parseFloat(initial_amount) || 0;

    conexion.query('DELETE FROM register_assignments WHERE user_id = ? AND work_date = ?', [user_id, work_date], (err) => {
        if (err) return res.redirect('/admin/assignments?estado=error');

        conexion.query(
            'INSERT INTO register_assignments (user_id, register_id, work_date, valid_until, initial_amount) VALUES (?, ?, ?, ?, ?)', 
            [user_id, register_id, work_date, valid_until, amount], 
            (err2) => {
                if (err2) { 
                    console.error("Error al insertar asignación:", err2); 
                    return res.redirect(`/admin/assignments?date=${work_date}&estado=error`); 
                }
                res.redirect(`/admin/assignments?date=${work_date}&estado=creado`);
            }
        );
    });
}

exports.batchAssignments = (req, res) => {
    const { fecha_inicio, validity_days, assignments } = req.body;
    const lista = Object.values(assignments || {});
    const days = parseInt(validity_days, 10) || 1;
    const fecha_fin = addDaysToISODate(fecha_inicio, days - 1);

    if (!fecha_inicio || lista.length === 0) {
        return res.redirect(`/admin/assignments?date=${fecha_inicio || getLocalISODate()}&estado=error`);
    }

    // Validar que no vengan cajas duplicadas ni vacías
    const cajasIds = lista.map(a => String(a.register_id)).filter(Boolean);
    if (cajasIds.length !== lista.length || new Set(cajasIds).size !== cajasIds.length) {
        return res.redirect(`/admin/assignments?date=${fecha_inicio}&validity_days=${days}&estado=duplicado`);
    }

    const userIds = lista.map(a => Number(a.user_id));

    // Limpiar asignaciones previas que se traslapen con la fecha de inicio para estos cajeros
    conexion.query(
        'DELETE FROM register_assignments WHERE user_id IN (?) AND (work_date >= ? OR ? BETWEEN work_date AND valid_until)',
        [userIds, fecha_inicio, fecha_inicio],
        (errDel) => {
            if (errDel) {
                console.error(errDel);
                return res.redirect(`/admin/assignments?date=${fecha_inicio}&validity_days=${days}&estado=error`);
            }

            const values = lista.map(item => [
                Number(item.user_id),
                Number(item.register_id),
                parseFloat(item.initial_amount) || 0,
                fecha_inicio,
                fecha_fin
            ]);

            conexion.query(
                'INSERT INTO register_assignments (user_id, register_id, initial_amount, work_date, valid_until) VALUES ?',
                [values],
                (errIns) => {
                    if (errIns) {
                        console.error(errIns);
                        return res.redirect(`/admin/assignments?date=${fecha_inicio}&validity_days=${days}&estado=error`);
                    }
                    return res.redirect(`/admin/assignments?date=${fecha_inicio}&validity_days=${days}&estado=guardado`);
                }
            );
        }
    );
}

exports.swapAssignments = (req, res) => {
    return res.redirect('/admin/assignments');
}

// ==========================================
// PANEL FINANCIERO & REPORTES
// ==========================================
exports.showReports = (req, res) => {
    const activeRegister = req.query.register || 'global';

    let sql = `
        SELECT p.*, 
               IFNULL(c.name, 'Caja General') as register_name,
               IFNULL(u.name, 'Sistema/Cajero General') as cashier_name,
               COALESCE(o.customer_name, eb.responsible_name, br.customer_name, 'Cliente General') as client_name,
               eb.status as event_status,
               br.status as rental_status,
               (
                   SELECT COUNT(*) FROM payments p2
                   WHERE p2.type = 'devolucion'
                     AND (
                         (p.order_id IS NOT NULL AND p2.order_id = p.order_id)
                         OR (p.booking_id IS NOT NULL AND p2.booking_id = p.booking_id AND p2.concept = IF(p.concept = 'DEPOSITO_GARANTIA', 'DEVOLUCION_GARANTIA', 'REEMBOLSO_VENTA'))
                         OR (p.rental_id IS NOT NULL AND p2.rental_id = p.rental_id AND p2.concept = IF(p.concept = 'DEPOSITO_GARANTIA', 'DEVOLUCION_GARANTIA', 'REEMBOLSO_VENTA'))
                     )
               ) as already_refunded,
               (
                   -- Depósito en garantía retenido al 100% (daños/penalización): ya está liquidado y no admite devolución
                   p.concept = 'DEPOSITO_GARANTIA' AND (
                       SELECT IFNULL(SUM(p3.amount), 0) FROM payments p3
                       WHERE p3.concept = 'RETENCION_GARANTIA'
                         AND (
                             (p.booking_id IS NOT NULL AND p3.booking_id = p.booking_id)
                             OR (p.rental_id IS NOT NULL AND p3.rental_id = p.rental_id)
                         )
                   ) >= p.amount
               ) as fully_retained
        FROM payments p
        LEFT JOIN cash_registers c ON p.cash_register_id = c.id
        LEFT JOIN users u ON p.cashier_id = u.id
        LEFT JOIN orders o ON p.order_id = o.id
        LEFT JOIN event_bookings eb ON p.booking_id = eb.id
        LEFT JOIN bouncy_rentals br ON p.rental_id = br.id
        WHERE 1=1
    `;
    const params = [];

    if (activeRegister !== 'global') {
        sql += ' AND p.cash_register_id = ?';
        params.push(activeRegister);
    }
    
    sql += ' ORDER BY p.created_at DESC';

    conexion.query(sql, params, (err, transactions) => {
        if (err) { console.error(err); return res.status(500).send('Error al cargar transacciones'); }

        const filterClause = activeRegister !== 'global' ? 'AND cash_register_id = ?' : '';
        const statsSql = `
            SELECT 
                (SELECT IFNULL(SUM(amount), 0) FROM payments WHERE concept IN ('INGRESO_VENTA', 'RETENCION_GARANTIA') ${filterClause}) as total_sales,
                (SELECT IFNULL(SUM(amount), 0) FROM payments WHERE concept = 'REEMBOLSO_VENTA' ${filterClause}) as sales_refunds,
                (SELECT IFNULL(SUM(amount), 0) FROM payments WHERE concept = 'DEPOSITO_GARANTIA' ${filterClause}) as deposits_in,
                (SELECT IFNULL(SUM(amount), 0) FROM payments WHERE concept = 'DEVOLUCION_GARANTIA' ${filterClause}) as deposits_out,
                (SELECT IFNULL(SUM(amount), 0) FROM payments WHERE concept = 'RETENCION_GARANTIA' ${filterClause}) as deposits_retained,
                (SELECT IFNULL(SUM(amount), 0) FROM payments WHERE type = 'devolucion' ${filterClause}) as total_refunds,
                (SELECT COUNT(*) FROM cash_registers) as total_registers
        `;
        const statsParams = activeRegister !== 'global'
            ? [activeRegister, activeRegister, activeRegister, activeRegister, activeRegister, activeRegister]
            : [];

        conexion.query(statsSql, statsParams, (errStats, statsResult) => {
            if (errStats) { console.error(errStats); return res.status(500).send('Error stats'); }
            
            const stats = statsResult[0] || {
                total_sales: 0,
                sales_refunds: 0,
                deposits_in: 0,
                deposits_out: 0,
                deposits_retained: 0,
                total_refunds: 0,
                total_registers: 3
            };

            conexion.query('SELECT * FROM cash_registers', (errReg, registers) => {
                getDailyRegisterStatus(null, (errDaily, dailyCuts) => {
                    if (errDaily) { console.error("Error cortes diarios:", errDaily); }

                    res.render('reports', {
                        user: req.user,
                        transactions: transactions || [],
                        stats,
                        registers: registers || [],
                        activeRegister,
                        dailyCuts: dailyCuts || []
                    });
                });
            });
        });
    });
};

exports.processRefund = (req, res) => {
    const paymentId = req.params.id;
    const cashierId = req.user.id;
    const { reason } = req.body;

    const sql = `
        SELECT p.*, eb.status as event_status, br.status as rental_status,
               (
                   SELECT IFNULL(SUM(r.amount), 0) FROM payments r
                   WHERE r.concept = 'RETENCION_GARANTIA'
                     AND (
                         (p.booking_id IS NOT NULL AND r.booking_id = p.booking_id)
                         OR (p.rental_id IS NOT NULL AND r.rental_id = p.rental_id)
                     )
               ) as retained_amount
        FROM payments p
        LEFT JOIN event_bookings eb ON p.booking_id = eb.id
        LEFT JOIN bouncy_rentals br ON p.rental_id = br.id
        WHERE p.id = ?
    `;

    conexion.query(sql, [paymentId], (err, results) => {
        if (err || results.length === 0) return res.status(404).json({ error: 'Movimiento no encontrado' });
        const original = results[0];

        if (original.type === 'devolucion') {
            return res.status(400).json({ error: 'Este movimiento ya corresponde a una devolución' });
        }

        // Un depósito en garantía retenido al 100% ya quedó liquidado como ingreso por daños/penalización
        if (original.concept === 'DEPOSITO_GARANTIA' && parseFloat(original.retained_amount) >= parseFloat(original.amount)) {
            return res.status(400).json({ error: 'Este depósito en garantía fue retenido en su totalidad por daños o penalización; no admite devolución.' });
        }

        if (original.concept === 'INGRESO_VENTA') {
            if (['finalizado'].includes(original.event_status) || ['instalado', 'pendiente_recoleccion', 'recogido', 'con_danos'].includes(original.rental_status)) {
                return res.status(400).json({ error: 'No se puede reembolsar el costo de renta de un evento o servicio ya ejecutado/finalizado.' });
            }
        }

        const refundConcept = original.concept === 'DEPOSITO_GARANTIA' ? 'DEVOLUCION_GARANTIA' : 'REEMBOLSO_VENTA';

        const dupSql = `
            SELECT id FROM payments
            WHERE type = 'devolucion' AND concept = ?
              AND (
                  (? IS NOT NULL AND order_id = ?)
                  OR (? IS NOT NULL AND booking_id = ?)
                  OR (? IS NOT NULL AND rental_id = ?)
              )
        `;
        conexion.query(
            dupSql,
            [refundConcept, original.order_id, original.order_id, original.booking_id, original.booking_id, original.rental_id, original.rental_id],
            (errDup, dupRows) => {
                if (errDup) return res.status(500).json({ error: 'Error al validar historial' });
                if (dupRows.length > 0) {
                    return res.status(400).json({ error: 'Este movimiento ya fue reembolsado anteriormente.' });
                }

                const refundData = {
                    cash_register_id: original.cash_register_id,
                    order_id: original.order_id,
                    booking_id: original.booking_id,
                    rental_id: original.rental_id,
                    amount: original.amount,
                    method: original.method,
                    type: 'devolucion',
                    concept: refundConcept,
                    cashier_id: cashierId,
                    notes: reason ? `Devolución Fol-${original.id}: ${reason}` : `Devolución Fol-${original.id}`
                };

                conexion.query('INSERT INTO payments SET ?', refundData, (err2) => {
                    if (err2) { console.error(err2); return res.status(500).json({ error: 'Error al procesar devolución' }); }
                    res.status(200).json({ success: true });
                });
            }
        );
    });
};

// ==========================================
// CORTES FINANCIEROS DIARIOS POR CAJA
// ==========================================

// Topes máximos y fondo fijo por caja. Se leen en cada llamada (no al cargar el módulo)
// para respetar las variables de src/env/.env aunque dotenv se configure después.
// Variables opcionales: TOPE_CAJA_SNACKS, TOPE_CAJA_EVENTOS, TOPE_CAJA_BRINCOLINES, FONDO_FIJO_CAJA
function getCashLimitsConfig() {
    const num = (value, fallback) => {
        const n = parseFloat(value);
        return Number.isFinite(n) && n > 0 ? n : fallback;
    };
    return {
        fondoFijo: num(process.env.FONDO_FIJO_CAJA, 5000),
        topes: {
            snacks: num(process.env.TOPE_CAJA_SNACKS, 17000),
            eventos: num(process.env.TOPE_CAJA_EVENTOS, 17000),
            brincolines: num(process.env.TOPE_CAJA_BRINCOLINES, 17000)
        }
    };
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Calcula, para cada caja (o solo para registerId), el saldo de efectivo del día:
// Base del día + ingresos netos en efectivo registrados HOY después del último corte de esa caja.
//   - Base del día: Monto Inicial de Rota Caja (o fondo fijo si no hay asignación) mientras no exista
//     corte hoy; después del primer corte del día la base es siempre el Fondo Fijo ($5,000).
//   - Ingresos netos en efectivo = cobros (INGRESO_VENTA + RETENCION_GARANTIA) - devoluciones de venta.
//     Las devoluciones se identifican por type = 'devolucion' (incluye registros antiguos con concepto por defecto).
//   - Las garantías en custodia (DEPOSITO/DEVOLUCION_GARANTIA) no forman parte del corte.
// Excedente a retirar en el corte = saldo en caja - Fondo Fijo, dejando siempre exactamente el Fondo Fijo.
function getDailyRegisterStatus(registerId, callback) {
    const registerFilter = registerId ? 'AND c.id = ?' : '';
    const sql = `
        SELECT
            c.id, c.name, c.module,
            x.assigned_initial, x.last_cut_at, x.cuts_today, x.withdrawn_today,
            IFNULL(SUM(CASE WHEN p.method = 'efectivo' AND p.type <> 'devolucion' AND p.concept IN ('INGRESO_VENTA', 'RETENCION_GARANTIA') THEN p.amount END), 0) AS cash_sales,
            IFNULL(SUM(CASE WHEN p.method = 'efectivo' AND p.type = 'devolucion' AND p.concept <> 'DEVOLUCION_GARANTIA' THEN p.amount END), 0) AS cash_refunds,
            IFNULL(SUM(CASE
                WHEN p.method <> 'efectivo' AND p.type <> 'devolucion' AND p.concept IN ('INGRESO_VENTA', 'RETENCION_GARANTIA') THEN p.amount
                WHEN p.method <> 'efectivo' AND p.type = 'devolucion' AND p.concept <> 'DEVOLUCION_GARANTIA' THEN -p.amount
            END), 0) AS non_cash_net
        FROM cash_registers c
        JOIN (
            SELECT
                c2.id AS rid,
                (SELECT ra.initial_amount FROM register_assignments ra
                  WHERE ra.register_id = c2.id
                    AND CURDATE() BETWEEN ra.work_date AND IFNULL(ra.valid_until, ra.work_date)
                  ORDER BY ra.id DESC LIMIT 1) AS assigned_initial,
                (SELECT MAX(cc.created_at) FROM cash_cuts cc
                  WHERE cc.register_id = c2.id AND DATE(cc.created_at) = CURDATE()) AS last_cut_at,
                (SELECT COUNT(*) FROM cash_cuts cc
                  WHERE cc.register_id = c2.id AND DATE(cc.created_at) = CURDATE()) AS cuts_today,
                (SELECT IFNULL(SUM(cc.net_balance), 0) FROM cash_cuts cc
                  WHERE cc.register_id = c2.id AND DATE(cc.created_at) = CURDATE()) AS withdrawn_today
            FROM cash_registers c2
        ) x ON x.rid = c.id
        LEFT JOIN payments p
            ON p.cash_register_id = c.id
           AND DATE(p.created_at) = CURDATE()
           AND (x.last_cut_at IS NULL OR p.created_at > x.last_cut_at)
        WHERE c.active = 1 ${registerFilter}
        GROUP BY c.id, c.name, c.module, x.assigned_initial, x.last_cut_at, x.cuts_today, x.withdrawn_today
        ORDER BY c.id ASC
    `;

    conexion.query(sql, registerId ? [registerId] : [], (err, rows) => {
        if (err) return callback(err);

        const { fondoFijo, topes } = getCashLimitsConfig();
        const cajas = (rows || []).map(r => {
            const cutsToday = Number(r.cuts_today) || 0;
            const assigned = r.assigned_initial !== null ? parseFloat(r.assigned_initial) : null;
            const hasAssignment = assigned !== null && assigned > 0;
            // Tras un corte hoy, la base ya no es el Monto Inicial de Rota Caja sino el Fondo Fijo que quedó en caja
            const fondoSource = cutsToday > 0 ? 'post_corte' : (hasAssignment ? 'asignacion' : 'fondo_fijo');
            const fondo = round2(fondoSource === 'asignacion' ? assigned : fondoFijo);
            const cashSales = round2(r.cash_sales);
            const cashRefunds = round2(r.cash_refunds);
            const cashNet = round2(cashSales - cashRefunds);
            const balance = round2(fondo + cashNet);
            const excedente = round2(balance - fondoFijo);
            const tope = round2(topes[r.module] || 17000);

            return {
                id: r.id,
                name: r.name,
                module: r.module,
                fondo,
                fondoFijo: round2(fondoFijo),
                fondoSource,
                cashSales,
                cashRefunds,
                cashNet,
                nonCashNet: round2(r.non_cash_net),
                balance,
                tope,
                percent: tope > 0 ? Math.min(100, Math.round((balance / tope) * 100)) : 0,
                atLimit: balance >= tope,
                fondoExceedsTope: fondo >= tope,
                retiroDisponible: excedente > 0 ? excedente : 0,
                cutsToday,
                withdrawnToday: round2(r.withdrawn_today),
                lastCutAt: r.last_cut_at
            };
        });
        callback(null, cajas);
    });
}

// Ejecuta el corte diario de una caja: retira todo lo que exceda el Fondo Fijo ($5,000)
// y deja exactamente el Fondo Fijo como base para seguir operando el resto del día.
exports.closeDay = (req, res) => {
    const registerId = parseInt(req.body.register_id, 10);
    const returnRegister = String(req.body.return_register || 'global');
    const back = `/admin/reports?register=${encodeURIComponent(returnRegister)}`;

    if (!registerId) return res.redirect(`${back}&estado=corte-error`);

    getDailyRegisterStatus(registerId, (err, cajas) => {
        if (err) { console.error("Error al calcular corte diario:", err); return res.redirect(`${back}&estado=corte-error`); }
        if (!cajas.length) return res.redirect(`${back}&estado=corte-error`);

        const caja = cajas[0];
        if (caja.retiroDisponible <= 0) {
            return res.redirect(`${back}&estado=corte-sin-excedente&caja=${caja.id}`);
        }

        const cutData = {
            register_id: caja.id,
            cut_date: getLocalISODate(),
            total_sales: caja.cashSales,        // Ingresos operativos en efectivo desde el último corte
            total_refunds: caja.cashRefunds,    // Reembolsos de venta en efectivo desde el último corte
            net_balance: caja.retiroDisponible, // Monto retirado: saldo en caja - Fondo Fijo
            closed_by: req.user.id
        };

        conexion.query('INSERT INTO cash_cuts SET ?', cutData, (err2) => {
            if (err2) { console.error("Error al guardar corte diario:", err2); return res.redirect(`${back}&estado=corte-error`); }
            res.redirect(`${back}&estado=corte-realizado&caja=${caja.id}&retiro=${caja.retiroDisponible}`);
        });
    });
};