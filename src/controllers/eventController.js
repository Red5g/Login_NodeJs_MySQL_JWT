const conexion = require('../database/db');

function formatFechaMX(dateStr) {
    if (!dateStr) return '';
    const iso = new Date(dateStr).toISOString().split('T')[0];
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

exports.showPanel = (req, res) => {
    // Solo brincolines aptos para salón (uso_salon = 1) y que no estén dados de baja
    conexion.query('SELECT * FROM bouncy_castles WHERE uso_salon = 1 AND status != "baja"', (errB, bouncers) => {
        if (errB) return res.status(500).send('Error al cargar brincolines');

        conexion.query('SELECT * FROM event_rooms WHERE active = 1 ORDER BY capacity ASC', (err, rooms) => {
            if (err) return res.status(500).send('Error al cargar paquetes');

            conexion.query('SELECT * FROM recipes WHERE active = 1 ORDER BY category ASC, name ASC', (errR, recipes) => {
                if (errR) return res.status(500).send('Error al cargar menú de comandas');

                const sqlActive = `
                    SELECT b.*, r.name as room_name, r.size as room_size, r.garantia_base
                    FROM event_bookings b
                    JOIN event_rooms r ON b.room_id = r.id
                    WHERE b.status != 'finalizado' AND b.status != 'cancelado'
                    ORDER BY b.event_date ASC
                `;
                conexion.query(sqlActive, (err2, bookings) => {
                    if (err2) return res.status(500).send('Error al cargar reservas');

                    const sqlHistory = `
                        SELECT b.*, r.name as room_name 
                        FROM event_bookings b
                        JOIN event_rooms r ON b.room_id = r.id
                        WHERE b.status = 'finalizado' OR b.status = 'cancelado'
                        ORDER BY b.event_date DESC
                    `;
                    conexion.query(sqlHistory, (err3, history) => {
                        if (err3) return res.status(500).send('Error al cargar historial');

                        res.render('eventos', {
                            user: req.user,
                            rooms: rooms || [],
                            bouncers: bouncers || [],
                            recipes: recipes || [],
                            bookings: bookings || [],
                            history: history || [],
                            estado: req.query.estado,
                            code: req.query.code || ''
                        });
                    });
                });
            });
        });
    });
};

// Consulta al calendario único (disponibilidad_recursos) para evitar overbooking por fecha
exports.checkBouncerAvailability = (req, res) => {
    const { date } = req.query;
    if (!date) return res.json({ occupied: [], details: [] });

    const sql = `
        SELECT dr.recurso_id, dr.modulo_origen, dr.fecha_inicio, dr.fecha_fin, c.name
        FROM disponibilidad_recursos dr
        JOIN bouncy_castles c ON dr.recurso_id = c.id
        WHERE dr.recurso_tipo = 'BRINCOLIN'
          AND dr.estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
          AND dr.fecha_inicio <= ? AND dr.fecha_fin >= ?
    `;

    conexion.query(sql, [date, date], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Error al verificar disponibilidad de brincolines' });

        const occupiedNames = [...new Set(rows.map(r => r.name.trim()))];
        const details = rows.map(r => ({
            id: r.recurso_id,
            name: r.name.trim(),
            modulo: r.modulo_origen,
            fecha_fmt: formatFechaMX(date)
        }));

        res.json({ occupied: occupiedNames, details });
    });
};

exports.checkAvailability = (req, res) => {
    const { date, room_id } = req.query;
    if (!date || !room_id) return res.json({ available: false });

    const sql = `
        SELECT id FROM disponibilidad_recursos
        WHERE recurso_tipo = 'SALON'
          AND recurso_id = ?
          AND estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
          AND fecha_inicio <= ? AND fecha_fin >= ?
    `;
    conexion.query(sql, [room_id, date, date], (err, results) => {
        if (err) return res.status(500).json({ error: 'Error' });
        res.json({ available: results.length === 0 });
    });
};

exports.createRoom = (req, res) => {
    const { name, size, capacity, price, garantia_base } = req.body;
    conexion.query(
        'INSERT INTO event_rooms (name, size, capacity, price, garantia_base) VALUES (?, ?, ?, ?, ?)',
        [name, size, capacity, price, parseFloat(garantia_base) || 1000],
        (err) => {
            if (err) return res.redirect('/rentas/eventos?estado=error');
            res.redirect('/rentas/eventos?estado=salon-creado');
        }
    );
};

exports.updateRoom = (req, res) => {
    const id = req.params.id;
    const { name, size, capacity, price, garantia_base } = req.body;

    conexion.query(
        'UPDATE event_rooms SET name = ?, size = ?, capacity = ?, price = ?, garantia_base = ? WHERE id = ?',
        [name, size, capacity, price, parseFloat(garantia_base) || 1000, id],
        (err) => {
            if (err) {
                console.log(err);
                return res.redirect('/rentas/eventos?estado=error');
            }
            res.redirect('/rentas/eventos?estado=salon-actualizado');
        }
    );
};

exports.deleteRoom = (req, res) => {
    conexion.query('UPDATE event_rooms SET active = 0 WHERE id = ?', [req.params.id], (err) => {
        if (err) return res.redirect('/rentas/eventos?estado=error');
        res.redirect('/rentas/eventos?estado=salon-eliminado');
    });
};

exports.createBooking = (req, res) => {
    const {
        room_id, event_date, event_start_time, event_end_time, responsible_name, responsible_ine, responsible_dob,
        responsible_phone, responsible_address, responsible_signature,
        includes_food, food_service_time, food_discount_pct, food_subtotal, food_total, selected_food_items,
        guest_count, speaker, total, deposit, payment_type, selected_bouncers
    } = req.body;

    const bouncerNames = (selected_bouncers || '').split(',').map(n => n.trim()).filter(Boolean);

    // 1. Validar Salón + Brincolines en disponibilidad_recursos ANTES de guardar
    conexion.query('SELECT * FROM event_rooms WHERE id = ?', [room_id], (errRoom, roomRows) => {
        if (errRoom || !roomRows || roomRows.length === 0) {
            return res.redirect('/rentas/eventos?estado=error');
        }
        const room = roomRows[0];
        const garantiaCobrada = parseFloat(room.garantia_base) || 1000;

        const sqlCheckRoom = `
            SELECT id FROM disponibilidad_recursos
            WHERE recurso_tipo = 'SALON' AND recurso_id = ?
              AND estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
              AND fecha_inicio <= ? AND fecha_fin >= ?
        `;
        conexion.query(sqlCheckRoom, [room_id, event_date, event_date], (errCR, roomBusy) => {
            if (errCR || roomBusy.length > 0) {
                return res.redirect('/rentas/eventos?estado=error-ocupado');
            }

            conexion.query('SELECT id, name FROM bouncy_castles WHERE name IN (?)', [bouncerNames.length ? bouncerNames : ['__none__']], (errBC, castleRows) => {
                const castleIds = (castleRows || []).map(c => c.id);

                const proceedInsert = () => {
                    const hoy = new Date();
                    hoy.setHours(0, 0, 0, 0);
                    const fechaEvento = new Date(event_date + 'T00:00:00');
                    const diffDias = Math.ceil((fechaEvento - hoy) / (1000 * 60 * 60 * 24));

                    const totalNum = parseFloat(total);
                    let finalDeposit = parseFloat(deposit);
                    let status = 'apartado';

                    if (diffDias <= 3 || finalDeposit >= totalNum) {
                        finalDeposit = totalNum;
                        status = 'pagado';
                    }

                    const withFood = includes_food === '1' || includes_food === 1 || includes_food === true;
                    let parsedFoodItems = [];
                    if (withFood && selected_food_items) {
                        try {
                            parsedFoodItems = JSON.parse(selected_food_items);
                        } catch (e) {
                            parsedFoodItems = [];
                        }
                    }

                    const bookingData = {
                        room_id,
                        event_date,
                        event_start_time,
                        event_end_time,
                        responsible_name,
                        responsible_ine,
                        responsible_dob: responsible_dob || null,
                        responsible_phone,
                        responsible_address,
                        responsible_signature,
                        includes_food: withFood ? 1 : 0,
                        food_service_time: withFood && food_service_time ? food_service_time : null,
                        food_discount_pct: withFood ? (parseFloat(food_discount_pct) || 0) : 0,
                        food_subtotal: withFood ? (parseFloat(food_subtotal) || 0) : 0,
                        food_total: withFood ? (parseFloat(food_total) || 0) : 0,
                        food_items_json: withFood ? JSON.stringify(parsedFoodItems) : null,
                        guest_count: parseInt(guest_count),
                        speaker: speaker ? 1 : 0,
                        total: totalNum,
                        deposit: finalDeposit,
                        garantia_cobrada: garantiaCobrada,
                        status: status,
                        selected_bouncers: selected_bouncers || ''
                    };

                    conexion.query('INSERT INTO event_bookings SET ?', bookingData, (err, result) => {
                        if (err) {
                            console.error('Error al crear reserva:', err);
                            return res.redirect('/rentas/eventos?estado=error');
                        }

                        const bookingId = result.insertId;
                        const bookingCode = `EVT-${4000 + bookingId}`;
                        conexion.query('UPDATE event_bookings SET booking_code = ? WHERE id = ?', [bookingCode, bookingId]);

                        // 2. Registrar en disponibilidad_recursos (Salón + Brincolines)
                        const calendarRows = [
                            ['SALON', room_id, 'EVENTOS', bookingId, event_date, event_date, 'RESERVADO']
                        ];
                        castleIds.forEach(cid => {
                            calendarRows.push(['BRINCOLIN', cid, 'EVENTOS', bookingId, event_date, event_date, 'RESERVADO']);
                        });
                        conexion.query(
                            'INSERT INTO disponibilidad_recursos (recurso_tipo, recurso_id, modulo_origen, referencia_id, fecha_inicio, fecha_fin, estado) VALUES ?',
                            [calendarRows]
                        );

                        // 3. Separación contable: Movimiento 1 (INGRESO_VENTA) y Movimiento 2 (DEPOSITO_GARANTIA)
                        const ingresoVenta = Math.max(0, finalDeposit - garantiaCobrada);
                        const method = payment_type || 'efectivo';
                        const cashierId = req.user ? req.user.id : null;

                        const finishResponse = () => {
                            if (!withFood || parsedFoodItems.length === 0) {
                                return res.redirect(`/rentas/eventos?estado=creado&code=${bookingCode}`);
                            }

                            const serviceTimeFormatted = food_service_time ? food_service_time.slice(0, 5) : '';
                            const orderData = {
                                ticket_number: bookingCode,
                                customer_name: `${responsible_name} (${room.name})`,
                                table_id: null,
                                takeaway: 0,
                                total: parseFloat(food_total) || 0,
                                payment_method: method,
                                received_amount: parseFloat(food_total) || 0,
                                change_amount: 0,
                                cashier_id: req.user ? req.user.id : 1,
                                status: 'pendiente',
                                event_booking_id: bookingId,
                                event_date: event_date,
                                service_time: food_service_time || null,
                                room_name: room.name
                            };

                            conexion.query('INSERT INTO orders SET ?', orderData, (errOrder, resOrder) => {
                                if (errOrder) {
                                    console.error('Error al mandar pedido de evento a cocina:', errOrder);
                                    return res.redirect(`/rentas/eventos?estado=creado&code=${bookingCode}`);
                                }

                                const orderId = resOrder.insertId;
                                let procesados = 0;

                                parsedFoodItems.forEach(item => {
                                    const notesParts = [];
                                    if (item.size) notesParts.push(`Tamaño ${item.size}`);
                                    if (serviceTimeFormatted) notesParts.push(`Servir ${serviceTimeFormatted} hrs`);
                                    if (item.notes && item.notes.trim() !== '') notesParts.push(item.notes.trim());

                                    const itemData = {
                                        order_id: orderId,
                                        recipe_id: item.recipe_id,
                                        quantity: parseInt(item.quantity) || 1,
                                        unit_price: parseFloat(item.unit_price) || 0,
                                        notes: notesParts.join(', '),
                                        status: 'pendiente'
                                    };

                                    conexion.query('INSERT INTO order_items SET ?', itemData, (errItem) => {
                                        if (errItem) console.error('Error al insertar platillo de evento:', errItem);
                                        procesados++;
                                        if (procesados === parsedFoodItems.length) {
                                            res.redirect(`/rentas/eventos?estado=creado&code=${bookingCode}`);
                                        }
                                    });
                                });
                            });
                        };

                        // Insertar Ingreso por Venta
                        const insertGarantia = () => {
                            if (garantiaCobrada > 0) {
                                conexion.query('INSERT INTO payments SET ?', {
                                    booking_id: bookingId,
                                    cash_register_id: 2,
                                    amount: garantiaCobrada,
                                    method,
                                    type: 'deposito_garantia',
                                    concept: 'DEPOSITO_GARANTIA',
                                    cashier_id: cashierId,
                                    notes: `Garantía en custodia ${bookingCode}`
                                }, finishResponse);
                            } else {
                                finishResponse();
                            }
                        };

                        if (ingresoVenta > 0) {
                            conexion.query('INSERT INTO payments SET ?', {
                                booking_id: bookingId,
                                cash_register_id: 2,
                                amount: ingresoVenta,
                                method,
                                type: 'pago',
                                concept: 'INGRESO_VENTA',
                                cashier_id: cashierId,
                                notes: `Renta salón ${bookingCode}`
                            }, insertGarantia);
                        } else {
                            insertGarantia();
                        }
                    });
                };

                if (castleIds.length === 0) return proceedInsert();

                const sqlCheckBouncers = `
                    SELECT id FROM disponibilidad_recursos
                    WHERE recurso_tipo = 'BRINCOLIN' AND recurso_id IN (?)
                      AND estado IN ('RESERVADO', 'EN_CURSO', 'MANTENIMIENTO')
                      AND fecha_inicio <= ? AND fecha_fin >= ?
                `;
                conexion.query(sqlCheckBouncers, [castleIds, event_date, event_date], (errCB, busyBouncers) => {
                    if (errCB || busyBouncers.length > 0) {
                        return res.redirect('/rentas/eventos?estado=error-ocupado');
                    }
                    proceedInsert();
                });
            });
        });
    });
};

// Al liquidar saldo pendiente de un evento apartado, registrar el resto como INGRESO_VENTA
exports.updateBookingStatus = (req, res) => {
    const id = req.params.id;
    const newStatus = req.body.new_status;

    conexion.query('SELECT * FROM event_bookings WHERE id = ?', [id], (err, rows) => {
        if (err || rows.length === 0) return res.redirect('/rentas/eventos?estado=error');
        const booking = rows[0];

        if (newStatus === 'pagado' && booking.status === 'apartado') {
            const pendingBalance = Math.max(0, parseFloat(booking.total) - parseFloat(booking.deposit));
            if (pendingBalance > 0) {
                conexion.query('INSERT INTO payments SET ?', {
                    booking_id: id,
                    cash_register_id: 2,
                    amount: pendingBalance,
                    method: 'efectivo',
                    type: 'pago',
                    concept: 'INGRESO_VENTA',
                    cashier_id: req.user ? req.user.id : null,
                    notes: `Liquidación saldo ${booking.booking_code || ('EVT-' + (4000 + Number(id)))}`
                });
            }
        }

        conexion.query('UPDATE event_bookings SET status = ?, deposit = total WHERE id = ?', [newStatus, id], (err2) => {
            if (err2) return res.redirect('/rentas/eventos?estado=error');
            if (newStatus === 'cancelado') {
                conexion.query('UPDATE disponibilidad_recursos SET estado = "FINALIZADO" WHERE modulo_origen = "EVENTOS" AND referencia_id = ?', [id]);
            }
            res.redirect('/rentas/eventos?estado=actualizado');
        });
    });
};

// Check-out con cálculo por porcentaje sobre garantia_cobrada real
exports.checkoutEvent = (req, res) => {
    const id = req.params.id;
    const porcentajeRetenido = Math.min(Math.max(parseFloat(req.body.porcentaje_retenido) || 0, 0), 100);
    const damageDescription = (req.body.damage_description || '').trim();

    conexion.query('SELECT * FROM event_bookings WHERE id = ?', [id], (err, results) => {
        if (err || results.length === 0) return res.redirect('/rentas/eventos?estado=error');
        const booking = results[0];

        if (booking.status === 'finalizado') {
            return res.redirect('/rentas/eventos?estado=finalizado');
        }

        // Siempre se calcula sobre la garantía cobrada en custodia, NUNCA sobre el total de renta
        const garantiaCobrada = parseFloat(booking.garantia_cobrada) || 1000;
        const montoRetenido = Number(((garantiaCobrada * porcentajeRetenido) / 100).toFixed(2));
        const montoReembolsar = Number((garantiaCobrada - montoRetenido).toFixed(2));
        const folioCode = booking.booking_code || `EVT-${4000 + booking.id}`;
        const cashierId = req.user ? req.user.id : null;

        // 1. Egreso por devolución de garantía (si > 0)
        if (montoReembolsar > 0) {
            conexion.query('INSERT INTO payments SET ?', {
                booking_id: id,
                cash_register_id: 2,
                amount: montoReembolsar,
                method: 'efectivo',
                type: 'devolucion',
                concept: 'DEVOLUCION_GARANTIA',
                cashier_id: cashierId,
                notes: `Devolución garantía ${folioCode}`
            });
        }

        // 2. Ingreso operativo por retención/penalización (si > 0)
        if (montoRetenido > 0) {
            conexion.query('INSERT INTO payments SET ?', {
                booking_id: id,
                cash_register_id: 2,
                amount: montoRetenido,
                method: 'efectivo',
                type: 'pago',
                concept: 'RETENCION_GARANTIA',
                cashier_id: cashierId,
                notes: `Retención ${porcentajeRetenido}% limpieza/daños ${folioCode}`
            });
        }

        // 3. Liberar Salón y Brincolines en disponibilidad_recursos
        conexion.query('UPDATE disponibilidad_recursos SET estado = "FINALIZADO" WHERE modulo_origen = "EVENTOS" AND referencia_id = ?', [id]);

        conexion.query(
            'UPDATE event_bookings SET status = "finalizado", penalty_amount = ?, damage_description = ? WHERE id = ?',
            [montoRetenido, damageDescription || null, id],
            (err2) => {
                if (err2) return res.redirect('/rentas/eventos?estado=error');
                res.redirect('/rentas/eventos?estado=finalizado');
            }
        );
    });
};