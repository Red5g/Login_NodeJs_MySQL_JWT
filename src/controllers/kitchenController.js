const conexion = require('../database/db')

exports.showKDS = (req, res) => {
    res.render('cocina', { user: req.user })
}

exports.getOrdersAPI = (req, res) => {
    conexion.query('SELECT * FROM tables_restaurant ORDER BY number ASC', (errTables, tables) => {
        if (errTables) {
            console.error('Error SQL al cargar mesas:', errTables);
            return res.status(500).json({ error: 'Error al cargar mesas' });
        }

        const sql = `
            SELECT 
                oi.id AS item_id, oi.order_id, oi.quantity, oi.notes, oi.status,
                r.name AS recipe_name, r.category,
                o.ticket_number, o.customer_name, o.takeaway, o.created_at,
                o.event_booking_id, o.event_date, o.service_time, o.room_name,
                t.number AS table_number
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN recipes r ON oi.recipe_id = r.id
            LEFT JOIN tables_restaurant t ON o.table_id = t.id
            WHERE oi.status IN ('pendiente', 'listo')
              AND (o.event_date IS NULL OR DATE(o.event_date) = CURDATE())
            ORDER BY oi.id ASC
        `;

        conexion.query(sql, (err, items) => {
            if (err) {
                console.error('Error SQL en cocina:', err);
                return res.status(500).json({ error: 'Error al cargar comandas' });
            }

            const itemIds = items.map(i => i.item_id);
            if (itemIds.length === 0) {
                return res.json({ pendientes: [], listos: [], tables: tables || [] });
            }

            conexion.query(`
                SELECT oii.order_item_id, oii.action, i.name AS ingredient_name
                FROM order_item_ingredients oii
                JOIN ingredients i ON oii.ingredient_id = i.id
                WHERE oii.order_item_id IN (?)
            `, [itemIds], (err2, mods) => {
                if (err2) return res.status(500).json({ error: 'Error al cargar modificaciones' });

                items.forEach(item => {
                    item.mods = mods.filter(m => m.order_item_id === item.item_id);
                });

                const pendientes = items.filter(i => i.status === 'pendiente');
                const listos = items.filter(i => i.status === 'listo');

                res.json({ pendientes, listos, tables: tables || [] });
            });
        });
    });
};

exports.markOrderAsReady = (req, res) => {
    conexion.query('UPDATE order_items SET status = "listo" WHERE order_id = ?', [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: 'Error' })
        res.json({ success: true })
    })
}

exports.markOrderAsDelivered = (req, res) => {
    const liberarMesa = req.body.liberar_mesa === true || req.body.liberar_mesa === 'true'; 
    const orderId = req.params.id;

    // A. Marcar los platillos como entregados
    conexion.query('UPDATE order_items SET status = "entregado" WHERE order_id = ?', [orderId], (err) => {
        if (err) return res.status(500).json({ error: 'Error al actualizar items' });
        
        // B. Marcar la orden general como entregada
        conexion.query('UPDATE orders SET status = "entregado" WHERE id = ?', [orderId], (err2) => {
            if (err2) return res.status(500).json({ error: 'Error al actualizar orden' });
            
            // C. SOLO si liberarMesa es estrictamente true, liberamos la mesa
            if (liberarMesa) {
                const queryLiberar = `
                    UPDATE tables_restaurant 
                    SET status = 'disponible', order_id = NULL, customer_name = NULL 
                    WHERE id = (SELECT table_id FROM orders WHERE id = ?)
                `;
                
                conexion.query(queryLiberar, [orderId], (err3) => {
                    if (err3) console.error("Error al liberar mesa:", err3);
                    res.json({ success: true });
                });
            } else {
                // Si es "Solo Entregar", NO tocamos la mesa. Se queda ocupada.
                res.json({ success: true });
            }
        });
    });
};

// Liberación manual desde el botón o plano de Recepción
exports.freeTableManual = (req, res) => {
    const { table_number } = req.body;

    conexion.query('SELECT status, order_id FROM tables_restaurant WHERE number = ?', [table_number], (errFind, rows) => {
        if (errFind) {
            console.error("Error al consultar mesa:", errFind);
            return res.status(500).json({ error: 'Error al consultar la mesa' });
        }

        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: `La mesa M-${table_number} no existe.` });
        }

        // Si ya no tiene orden asignada ni estatus ocupada, avisamos que ya está liberada
        if (rows[0].order_id === null && rows[0].status !== 'ocupada') {
            return res.json({ success: true, alreadyFree: true });
        }

        const query = `
            UPDATE tables_restaurant 
            SET status = 'disponible', order_id = NULL, customer_name = NULL 
            WHERE number = ?
        `;
        
        conexion.query(query, [table_number], (err) => {
            if (err) {
                console.error("Error al liberar mesa manual:", err);
                return res.status(500).json({ error: 'Error al liberar la mesa' });
            }

            res.json({ success: true, alreadyFree: false });
        });
    });
};