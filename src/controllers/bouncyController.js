const conexion = require('../database/db');

function formatFechaMX(dateStr) {
    if (!dateStr) return '';
    const iso = new Date(dateStr).toISOString().split('T')[0];
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

exports.showPanel = (req, res) => {
    const sqlUpdateHoy = `UPDATE bouncy_rentals SET status = 'instalado' WHERE status = 'apartado' AND rental_date <= CURDATE()`;
    const sqlUpdateAyer = `UPDATE bouncy_rentals SET status = 'pendiente_recoleccion' WHERE status = 'instalado' AND return_date <= CURDATE()`;

    conexion.query(sqlUpdateHoy, (errHoy) => {
        if (errHoy) console.log("Error update hoy:", errHoy);
        conexion.query(sqlUpdateAyer, (errAyer) => {
            if (errAyer) console.log("Error update ayer:", errAyer);

            conexion.query('SELECT * FROM bouncy_castles ORDER BY id ASC', (err, castles) => {
                if (err) return res.status(500).send('Error al cargar catálogo');

                // Consultar qué brincolines están ocupados HOY (en Eventos o Brincolines) solo para etiqueta informativa
                const sqlTodayBusy = `
                    SELECT DISTINCT recurso_id FROM disponibilidad_recursos
                    WHERE recurso_tipo = 'BRINCOLIN'
                      AND estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
                      AND fecha_inicio <= CURDATE() AND fecha_fin >= CURDATE()
                `;
                conexion.query(sqlTodayBusy, (errBusy, busyTodayRows) => {
                    const busyTodayIds = new Set((busyTodayRows || []).map(r => r.recurso_id));

                    const sqlRentals = `
                        SELECT r.*, c.name as castle_name, c.price as castle_price, c.guarantee as castle_guarantee
                        FROM bouncy_rentals r
                        JOIN bouncy_castles c ON r.castle_id = c.id
                        WHERE r.status NOT IN ('cancelado', 'recogido', 'con_danos')
                        ORDER BY r.rental_date ASC
                    `;
                    conexion.query(sqlRentals, (err2, rentals) => {
                        if (err2) return res.status(500).send('Error al cargar rentas');

                        const stats = {
                            total: castles.length,
                            rentados: busyTodayIds.size,
                            mantenimiento: castles.filter(c => c.status === 'mantenimiento').length,
                            baja: castles.filter(c => c.status === 'baja').length
                        };

                        const upcomingRentals = rentals.filter(r => {
                            if (r.status !== 'apartado') return false;
                            const rentalDate = new Date(r.rental_date + 'T00:00:00');
                            const diffTime = rentalDate - new Date();
                            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                            return diffDays > 0 && diffDays <= 3;
                        });

                        res.render('brincolines', {
                            user: req.user,
                            castles,
                            busyTodayIds: [...busyTodayIds],
                            rentals,
                            stats,
                            upcomingRentals,
                            estado: req.query.estado
                        });
                    });
                });
            });
        });
    });
};

// API de disponibilidad por rango de fechas (instalación + recolección) cruzado con Eventos y Brincolines
exports.checkDateAvailability = (req, res) => {
    const { date } = req.query;
    if (!date) return res.json({ occupied: [] });

    const returnDateObj = new Date(date + 'T12:00:00');
    returnDateObj.setDate(returnDateObj.getDate() + 1);
    const returnDate = returnDateObj.toISOString().split('T')[0];

    const sql = `
        SELECT dr.recurso_id, dr.modulo_origen, dr.fecha_inicio, dr.fecha_fin
        FROM disponibilidad_recursos dr
        WHERE dr.recurso_tipo = 'BRINCOLIN'
          AND dr.estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
          AND dr.fecha_inicio <= ? AND dr.fecha_fin >= ?
    `;

    conexion.query(sql, [returnDate, date], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Error al validar disponibilidad' });

        const occupied = rows.map(r => ({
            castle_id: r.recurso_id,
            modulo: r.modulo_origen,
            motivo: r.modulo_origen === 'EVENTOS'
                ? `Ocupado en Salón el ${formatFechaMX(r.fecha_inicio)}`
                : `Ocupado (${formatFechaMX(r.fecha_inicio)} al ${formatFechaMX(r.fecha_fin)})`
        }));

        res.json({ occupied });
    });
};

exports.createCastle = (req, res) => {
    const { name, image, price, dimensions, size, guarantee, uso_salon } = req.body;
    if (!name || !price) return res.redirect('/rentas/brincolines?estado=datos-invalidos');

    conexion.query('INSERT INTO bouncy_castles SET ?', {
        name: name.trim(),
        image: image || '/img/default-bouncy.jpg',
        price: parseFloat(price),
        dimensions: dimensions || 'No especificadas',
        size: size || 'Mediano',
        guarantee: parseFloat(guarantee) || 500.00,
        uso_salon: uso_salon === '1' || uso_salon === 'on' ? 1 : 0,
        status: 'disponible'
    }, (err) => {
        if (err) { console.log(err); return res.redirect('/rentas/brincolines?estado=error'); }
        res.redirect('/rentas/brincolines?estado=brincolin-creado');
    });
};

exports.updateCastle = (req, res) => {
    const id = req.params.id;
    const { name, image, price, dimensions, size, guarantee, uso_salon } = req.body;
    const allowSalon = uso_salon === '1' || uso_salon === 'on' ? 1 : 0;

    conexion.query(
        'UPDATE bouncy_castles SET name = ?, image = ?, price = ?, dimensions = ?, size = ?, guarantee = ?, uso_salon = ? WHERE id = ?',
        [name, image, price, dimensions, size, guarantee, allowSalon, id],
        (err) => {
            if (err) { console.log(err); return res.redirect('/rentas/brincolines?estado=error'); }
            res.redirect('/rentas/brincolines?estado=brincolin-actualizado');
        }
    );
};

exports.deleteCastlePermanently = (req, res) => {
    const id = req.params.id;
    conexion.query('DELETE FROM bouncy_castles WHERE id = ?', [id], (err) => {
        if (err) return res.redirect('/rentas/brincolines?estado=error-en-uso');
        res.redirect('/rentas/brincolines?estado=brincolin-eliminado');
    });
};

exports.deactivateCastle = (req, res) => {
    const id = req.params.id;
    const { replacement_id } = req.body;

    if (replacement_id && replacement_id !== '') {
        conexion.query(
            'UPDATE bouncy_rentals SET castle_id = ? WHERE castle_id = ? AND status NOT IN ("cancelado", "recogido", "con_danos")',
            [replacement_id, id],
            (err) => {
                if (err) console.log('Error al reasignar rentas:', err);
                conexion.query(
                    'UPDATE disponibilidad_recursos SET recurso_id = ? WHERE recurso_tipo = "BRINCOLIN" AND modulo_origen = "BRINCOLINES" AND recurso_id = ? AND estado IN ("RESERVADO", "EN_CURSO")',
                    [replacement_id, id]
                );
                conexion.query('UPDATE bouncy_castles SET status = "baja" WHERE id = ?', [id], (err2) => {
                    if (err2) return res.redirect('/rentas/brincolines?estado=error');
                    res.redirect('/rentas/brincolines?estado=brincolin-baja');
                });
            }
        );
    } else {
        conexion.query('UPDATE bouncy_castles SET status = "baja" WHERE id = ?', [id], (err) => {
            if (err) return res.redirect('/rentas/brincolines?estado=error');
            res.redirect('/rentas/brincolines?estado=brincolin-baja');
        });
    }
};

exports.restoreCastle = (req, res) => {
    const id = req.params.id;
    conexion.query('UPDATE bouncy_castles SET status = "disponible" WHERE id = ?', [id], (err) => {
        if (err) return res.redirect('/rentas/brincolines?estado=error');
        res.redirect('/rentas/brincolines?estado=brincolin-restaurado');
    });
};

exports.createRental = (req, res) => {
    const { castle_id, customer_name, address, phone, rental_date, signature, total, deposit, payment_type } = req.body;
    if (!castle_id || !customer_name || !address || !rental_date) {
        return res.redirect('/rentas/brincolines?estado=datos-invalidos');
    }

    const return_date_obj = new Date(rental_date + 'T12:00:00');
    return_date_obj.setDate(return_date_obj.getDate() + 1);
    const return_date = return_date_obj.toISOString().split('T')[0];

    // 1. Verificar choque en disponibilidad_recursos (Eventos o Brincolines, incluyendo día de recolección)
    const sqlCheck = `
        SELECT id FROM disponibilidad_recursos
        WHERE recurso_tipo = 'BRINCOLIN'
          AND recurso_id = ?
          AND estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
          AND fecha_inicio <= ? AND fecha_fin >= ?
    `;
    conexion.query(sqlCheck, [castle_id, return_date, rental_date], (errCheck, conflicts) => {
        if (errCheck) return res.redirect('/rentas/brincolines?estado=error');
        if (conflicts.length > 0) {
            return res.redirect('/rentas/brincolines?estado=brincolin-ocupado');
        }

        conexion.query('SELECT price, guarantee, status FROM bouncy_castles WHERE id = ?', [castle_id], (errC, castleRows) => {
            if (errC || castleRows.length === 0 || castleRows[0].status === 'baja') {
                return res.redirect('/rentas/brincolines?estado=error');
            }

            const castle = castleRows[0];
            const garantiaCobrada = parseFloat(deposit) || parseFloat(castle.guarantee) || 500;
            const totalCobrado = parseFloat(total) || (parseFloat(castle.price) + garantiaCobrada);
            const ingresoRenta = Math.max(0, totalCobrado - garantiaCobrada);

            const today = new Date();
            const formattedToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
            const initialStatus = rental_date <= formattedToday ? 'instalado' : 'apartado';

            const rentalData = {
                castle_id,
                customer_name,
                address,
                phone,
                rental_date,
                return_date,
                total: totalCobrado,
                original_total: ingresoRenta,
                deposit: garantiaCobrada,
                garantia_cobrada: garantiaCobrada,
                signature,
                status: initialStatus
            };

            conexion.query('INSERT INTO bouncy_rentals SET ?', rentalData, (err, result) => {
                if (err) { console.log(err); return res.redirect('/rentas/brincolines?estado=error'); }
                const rentalId = result.insertId;

                // 2. Bloquear en calendario único (instalación + recolección)
                conexion.query(
                    'INSERT INTO disponibilidad_recursos (recurso_tipo, recurso_id, modulo_origen, referencia_id, fecha_inicio, fecha_fin, estado) VALUES ("BRINCOLIN", ?, "BRINCOLINES", ?, ?, ?, ?)',
                    [castle_id, rentalId, rental_date, return_date, initialStatus === 'instalado' ? 'EN_CURSO' : 'RESERVADO']
                );

                // 3. Separar ingresos en Finanzas: Venta Neta vs Garantía en Custodia
                const method = payment_type || 'efectivo';
                const cashierId = req.user ? req.user.id : null;

                const insertGarantia = () => {
                    if (garantiaCobrada > 0) {
                        conexion.query('INSERT INTO payments SET ?', {
                            cash_register_id: 3,
                            amount: garantiaCobrada,
                            method,
                            type: 'deposito_garantia',
                            concept: 'DEPOSITO_GARANTIA',
                            rental_id: rentalId,
                            cashier_id: cashierId,
                            notes: `Garantía en custodia Renta #${rentalId}`
                        }, () => res.redirect('/rentas/brincolines?estado=renta-creada'));
                    } else {
                        res.redirect('/rentas/brincolines?estado=renta-creada');
                    }
                };

                if (ingresoRenta > 0) {
                    conexion.query('INSERT INTO payments SET ?', {
                        cash_register_id: 3,
                        amount: ingresoRenta,
                        method,
                        type: 'pago',
                        concept: 'INGRESO_VENTA',
                        rental_id: rentalId,
                        cashier_id: cashierId,
                        notes: `Renta Brincolín Folio #${rentalId}`
                    }, insertGarantia);
                } else {
                    insertGarantia();
                }
            });
        });
    });
};

// Inspección unificada con cálculo por porcentaje (0%, 25%, 75%, 100%)
exports.processInspection = (req, res) => {
    const id = req.params.id;
    const castle_id = req.params.castle_id;
    const porcentajeRetenido = Math.min(Math.max(parseFloat(req.body.porcentaje_retenido) || 0, 0), 100);
    const hasPhysicalDamage = req.body.has_physical_damage === '1';
    const notes = (req.body.inspection_notes || '').trim();

    conexion.query('SELECT * FROM bouncy_rentals WHERE id = ?', [id], (err, rows) => {
        if (err || rows.length === 0) return res.redirect('/rentas/brincolines?estado=error');
        const rental = rows[0];

        if (['recogido', 'con_danos', 'cancelado'].includes(rental.status)) {
            return res.redirect('/rentas/brincolines?estado=inspeccion-aprobada');
        }

        const garantiaCobrada = parseFloat(rental.garantia_cobrada) || parseFloat(rental.deposit) || 500;
        const montoRetenido = Number(((garantiaCobrada * porcentajeRetenido) / 100).toFixed(2));
        const montoReembolsar = Number((garantiaCobrada - montoRetenido).toFixed(2));
        const cashierId = req.user ? req.user.id : null;

        // 1. Egreso por devolución de garantía
        if (montoReembolsar > 0) {
            conexion.query('INSERT INTO payments SET ?', {
                cash_register_id: 3,
                amount: montoReembolsar,
                method: 'efectivo',
                type: 'devolucion',
                concept: 'DEVOLUCION_GARANTIA',
                rental_id: id,
                cashier_id: cashierId,
                notes: `Devolución garantía Folio #${id}`
            });
        }

        // 2. Ingreso operativo por retención
        if (montoRetenido > 0) {
            conexion.query('INSERT INTO payments SET ?', {
                cash_register_id: 3,
                amount: montoRetenido,
                method: 'efectivo',
                type: 'pago',
                concept: 'RETENCION_GARANTIA',
                rental_id: id,
                cashier_id: cashierId,
                notes: `Retención ${porcentajeRetenido}% limpieza/daños Folio #${id}`
            });
        }

        // 3. Liberar fecha en calendario único y actualizar estado físico del brincolín
        conexion.query('UPDATE disponibilidad_recursos SET estado = "FINALIZADO" WHERE modulo_origen = "BRINCOLINES" AND referencia_id = ?', [id]);

        const rentalFinalStatus = hasPhysicalDamage ? 'con_danos' : 'recogido';
        const castleFinalStatus = hasPhysicalDamage ? 'baja' : 'mantenimiento';

        conexion.query(
            'UPDATE bouncy_rentals SET status = ?, penalty_amount = ?, inspection_notes = ? WHERE id = ?',
            [rentalFinalStatus, montoRetenido, notes || null, id],
            (err2) => {
                if (err2) return res.redirect('/rentas/brincolines?estado=error');
                conexion.query('UPDATE bouncy_castles SET status = ? WHERE id = ?', [castleFinalStatus, castle_id], () => {
                    const redirectStatus = porcentajeRetenido === 0 ? 'inspeccion-aprobada' : 'garantia-retenida';
                    res.redirect(`/rentas/brincolines?estado=${redirectStatus}`);
                });
            }
        );
    });
};

exports.finishCleaning = (req, res) => {
    const id = req.params.id;
    conexion.query('UPDATE bouncy_castles SET status = "disponible" WHERE id = ?', [id], (err) => {
        if (err) return res.redirect('/rentas/brincolines?estado=error');
        res.redirect('/rentas/brincolines?estado=limpieza-completada');
    });
};

exports.processRefund = (req, res) => {
    const { rental_id, action, new_castle_id, new_date, refund_amount } = req.body;

    if (action === 'cancelar') {
        conexion.query('UPDATE disponibilidad_recursos SET estado = "FINALIZADO" WHERE modulo_origen = "BRINCOLINES" AND referencia_id = ?', [rental_id]);
        conexion.query('UPDATE bouncy_rentals SET status = "cancelado" WHERE id = ?', [rental_id], () => {
            res.redirect('/rentas/brincolines?estado=cancelado');
        });

    } else if (action === 'cambiar_modelo' && new_castle_id) {
        conexion.query('SELECT * FROM bouncy_rentals WHERE id = ?', [rental_id], (err, results) => {
            if (err || results.length === 0) return res.redirect('/rentas/brincolines?estado=error');
            const rental = results[0];

            // Validar que el nuevo brincolín no esté ocupado en esas fechas
            const sqlCheck = `
                SELECT id FROM disponibilidad_recursos
                WHERE recurso_tipo = 'BRINCOLIN' AND recurso_id = ?
                  AND estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
                  AND fecha_inicio <= ? AND fecha_fin >= ?
            `;
            conexion.query(sqlCheck, [new_castle_id, rental.return_date, rental.rental_date], (errC, busy) => {
                if (errC || busy.length > 0) return res.redirect('/rentas/brincolines?estado=brincolin-ocupado');

                conexion.query(
                    'UPDATE disponibilidad_recursos SET recurso_id = ? WHERE modulo_origen = "BRINCOLINES" AND referencia_id = ?',
                    [new_castle_id, rental_id]
                );

                const diff = parseFloat(refund_amount) || 0;
                if (diff > 0) {
                    conexion.query('INSERT INTO payments SET ?', {
                        cash_register_id: 3,
                        amount: diff,
                        method: 'efectivo',
                        type: 'devolucion',
                        concept: 'REEMBOLSO_VENTA',
                        rental_id,
                        cashier_id: req.user ? req.user.id : null,
                        notes: `Reembolso diferencia cambio de modelo Folio #${rental_id}`
                    });
                }

                conexion.query(
                    'UPDATE bouncy_rentals SET castle_id = ?, refund_amount = ? WHERE id = ?',
                    [new_castle_id, diff, rental_id],
                    () => res.redirect('/rentas/brincolines?estado=reembolso-procesado')
                );
            });
        });

    } else if (action === 'reagendar' && new_date) {
        const return_date_obj = new Date(new_date + 'T12:00:00');
        return_date_obj.setDate(return_date_obj.getDate() + 1);
        const return_date_str = return_date_obj.toISOString().split('T')[0];

        conexion.query('SELECT castle_id FROM bouncy_rentals WHERE id = ?', [rental_id], (errR, rows) => {
            if (errR || rows.length === 0) return res.redirect('/rentas/brincolines?estado=error');
            const castleId = rows[0].castle_id;

            const sqlCheck = `
                SELECT id FROM disponibilidad_recursos
                WHERE recurso_tipo = 'BRINCOLIN' AND recurso_id = ?
                  AND NOT (modulo_origen = 'BRINCOLINES' AND referencia_id = ?)
                  AND estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
                  AND fecha_inicio <= ? AND fecha_fin >= ?
            `;
            conexion.query(sqlCheck, [castleId, rental_id, return_date_str, new_date], (errC, busy) => {
                if (errC || busy.length > 0) return res.redirect('/rentas/brincolines?estado=brincolin-ocupado');

                conexion.query(
                    'UPDATE disponibilidad_recursos SET fecha_inicio = ?, fecha_fin = ? WHERE modulo_origen = "BRINCOLINES" AND referencia_id = ?',
                    [new_date, return_date_str, rental_id]
                );
                conexion.query(
                    'UPDATE bouncy_rentals SET rental_date = ?, return_date = ? WHERE id = ?',
                    [new_date, return_date_str, rental_id],
                    (err) => {
                        if (err) return res.redirect('/rentas/brincolines?estado=error');
                        res.redirect('/rentas/brincolines?estado=fecha-actualizada');
                    }
                );
            });
        });

    } else {
        res.redirect('/rentas/brincolines?estado=datos-invalidos');
    }
};