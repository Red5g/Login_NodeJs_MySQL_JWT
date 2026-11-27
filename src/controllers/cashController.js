const conexion = require('../database/db')

exports.showPOS = (req, res) => {
    // Libera la mesa si su order_id apunta a una orden cancelada o nula.
    const syncSql = `
        UPDATE tables_restaurant t
        LEFT JOIN orders o ON t.order_id = o.id
        SET t.status = IF(o.id IS NULL OR o.status = 'cancelado', 'disponible', 'ocupada'),
            t.order_id = IF(o.id IS NULL OR o.status = 'cancelado', NULL, t.order_id),
            t.customer_name = IF(o.id IS NULL OR o.status = 'cancelado', NULL, t.customer_name)
    `;

    conexion.query(syncSql, (errSync) => {
        if (errSync) console.log("Error sync:", errSync);

        conexion.query('SELECT * FROM recipes WHERE active = 1', (err, recipes) => {
            if (err) return res.status(500).send('Error al cargar menú')
            
            conexion.query('SELECT * FROM tables_restaurant WHERE status = "disponible"', (err3, tables) => {
                if (err3) return res.status(500).send('Error al cargar mesas')

                conexion.query('SELECT * FROM ingredients', (err4, ingredients) => {
                    if (err4) return res.status(500).send('Error al cargar ingredientes')

                    conexion.query('SELECT * FROM recipe_ingredients', (err5, recipeIngredients) => {
                        if (err5) return res.status(500).send('Error al cargar relación')
                        res.render('caja', { user: req.user, recipes, tables, ingredients, recipeIngredients })
                    })
                })
            })
        })
    })
}

exports.createOrder = (req, res) => {
    const { customer_name, table_id, takeaway, cart, total, payment_method, received_amount, change_amount } = req.body
    const ticket_number = 'T-' + Math.floor(100000 + Math.random() * 900000)

    const orderData = {
        ticket_number,
        customer_name: customer_name || 'Cliente General',
        table_id: takeaway ? null : (table_id || null),
        takeaway: takeaway ? 1 : 0,
        total: parseFloat(total) || 0,
        payment_method: payment_method || 'efectivo',
        received_amount: parseFloat(received_amount) || parseFloat(total) || 0,
        change_amount: parseFloat(change_amount) || 0,
        cashier_id: req.user.id,
        status: 'pendiente'
    }

    conexion.query('INSERT INTO orders SET ?', orderData, (err, result) => {
        if (err) { 
            console.error("Error al crear orden:", err); 
            return res.status(500).json({ error: 'Error al crear orden' }) 
        }
        const orderId = result.insertId

        // Registro contable explícito como INGRESO_VENTA en Caja Snacks (id = 1)
        const paymentData = {
            cash_register_id: 1,
            order_id: orderId,
            amount: parseFloat(total) || 0,
            method: payment_method || 'efectivo',
            type: 'pago',
            concept: 'INGRESO_VENTA',
            cashier_id: req.user.id,
            notes: `Venta POS ${ticket_number}`
        };
        conexion.query('INSERT INTO payments SET ?', paymentData, (errPay) => {
            if (errPay) console.error("Error al registrar pago en caja:", errPay);
        });

        if (!takeaway && table_id) {
            conexion.query(
                'UPDATE tables_restaurant SET status = "ocupada", order_id = ?, customer_name = ? WHERE id = ?',
                [orderId, orderData.customer_name, table_id],
                (errUpdate) => { if (errUpdate) console.error("Error al ocupar mesa:", errUpdate) }
            )
        }

        let itemsProcesados = 0
        if (!cart || cart.length === 0) return res.json({ success: true, orderId, ticket: ticket_number })

        cart.forEach(item => {
            const itemData = {
                order_id: orderId,
                recipe_id: item.recipe_id,
                quantity: item.quantity,
                unit_price: item.unit_price,
                notes: item.notes || '',
                status: (item.category === 'bebida' || item.category === 'malteada') ? 'entregado' : 'pendiente'
            }

            conexion.query('INSERT INTO order_items SET ?', itemData, (errItem, resItem) => {
                if (errItem) {
                    console.error("Error al insertar item:", errItem);
                    return res.status(500).json({ error: 'Error al guardar producto' });
                }
                
                const orderItemId = resItem.insertId
                
                if (item.modifications && item.modifications.length > 0) {
                    const mods = item.modifications.map(m => [orderItemId, m.ingredient_id, m.action, m.extra_cost || 0])
                    conexion.query('INSERT INTO order_item_ingredients (order_item_id, ingredient_id, action, extra_cost) VALUES ?', [mods], (errMods) => {
                        if (errMods) console.error("Error al insertar modificaciones:", errMods);
                        
                        itemsProcesados++;
                        if (itemsProcesados === cart.length) {
                            res.json({ success: true, orderId, ticket: ticket_number })
                        }
                    })
                } else {
                    itemsProcesados++;
                    if (itemsProcesados === cart.length) {
                        res.json({ success: true, orderId, ticket: ticket_number })
                    }
                }
            })
        })
    })
}

exports.liberateTable = (req, res) => {
    const { table_id } = req.body
    
    const query = `
        UPDATE tables_restaurant 
        SET status = 'disponible', order_id = NULL, customer_name = NULL 
        WHERE id = ?
    `;
    conexion.query(query, [table_id], (err) => {
        if (err) {
            console.error("Error al liberar mesa:", err);
            return res.status(500).json({ error: 'Error al liberar mesa' })
        }
        res.json({ success: true })
    })
}

exports.showTicket = (req, res) => {
    const id = req.params.id
    conexion.query('SELECT o.*, u.name as cajero_name FROM orders o LEFT JOIN users u ON o.cashier_id = u.id WHERE o.id = ?', [id], (err, orders) => {
        if (err || !orders.length) return res.redirect('/caja')
        conexion.query(`
            SELECT oi.*, r.name as recipe_name, r.category 
            FROM order_items oi JOIN recipes r ON oi.recipe_id = r.id WHERE oi.order_id = ?
        `, [id], (err2, items) => {
            conexion.query(`
                SELECT oii.*, i.name as ingredient_name 
                FROM order_item_ingredients oii JOIN ingredients i ON oii.ingredient_id = i.id
                WHERE oii.order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)
            `, [id], (err3, mods) => {
                const modsByItem = {}
                if(mods) mods.forEach(m => {
                    if(!modsByItem[m.order_item_id]) modsByItem[m.order_item_id] = []
                    modsByItem[m.order_item_id].push(m)
                })
                items.forEach(item => { item.mods = modsByItem[item.id] || [] })
                const getTable = orders[0].table_id ? 
                    new Promise((resolve) => conexion.query('SELECT number FROM tables_restaurant WHERE id = ?', [orders[0].table_id], (e, r) => resolve(r && r[0] ? r[0].number : null))) 
                    : Promise.resolve(null)

                getTable.then(tableNumber => { res.render('ticket', { order: orders[0], items, tableNumber }) })
            })
        })
    })
}

exports.showReception = (req, res) => {
    const sql = `
        SELECT o.id as order_id, o.ticket_number, o.customer_name, o.total, o.created_at, o.takeaway, t.number as table_number, o.status
        FROM orders o LEFT JOIN tables_restaurant t ON o.table_id = t.id
        WHERE o.status NOT IN ('entregado', 'cancelado')
          AND (o.event_date IS NULL OR DATE(o.event_date) <= CURDATE())
        ORDER BY o.created_at DESC
    `;
    conexion.query(sql, (err, orders) => {
        if (err) {
            console.error('Error SQL en recepción:', err);
            return res.status(500).send('Error al cargar la recepción');
        }
        conexion.query('SELECT * FROM tables_restaurant ORDER BY number ASC', (errTables, tables) => {
            if (errTables) {
                console.error('Error SQL al cargar mesas en recepción:', errTables);
                return res.status(500).send('Error al cargar mesas');
            }
            res.render('recepcion', { user: req.user, orders, tables: tables || [] });
        });
    });
};