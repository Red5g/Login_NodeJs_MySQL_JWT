const conexion = require('../database/db')

// INGREDIENTES
exports.listIngredients = (req, res) => {
    conexion.query('SELECT * FROM ingredients ORDER BY category, name', (err, ingredients) => {
        if (err) return res.status(500).send('Error al cargar ingredientes')
        res.render('ingredients', { user: req.user, ingredients, estado: req.query.estado })
    })
}

exports.createIngredient = (req, res) => {
    const { name, type, extra_cost, category } = req.body
    if (!name || !type) return res.redirect('/admin/ingredients?estado=datos-invalidos')
    
    const cost = parseFloat(extra_cost) || 0
    const cat = category || 'general'
    const cleanName = name.trim()

    conexion.query('SELECT id FROM ingredients WHERE name = ? AND category = ?', [cleanName, cat], (err, results) => {
        if (err) return res.redirect('/admin/ingredients?estado=error')
        if (results.length > 0) return res.redirect('/admin/ingredients?estado=duplicado')

        conexion.query(
            'INSERT INTO ingredients (name, type, extra_cost, category) VALUES (?, ?, ?, ?)',
            [cleanName, type, cost, cat],
            (errInsert) => {
                if (errInsert) { console.log(errInsert); return res.redirect('/admin/ingredients?estado=error') }
                res.redirect('/admin/ingredients?estado=creado')
            }
        )
    })
}

exports.updateIngredient = (req, res) => {
    const id = Number(req.params.id)
    const { name, type, extra_cost, category } = req.body
    const cost = parseFloat(extra_cost) || 0
    const cleanName = name.trim()
    const cat = category || 'general'

    conexion.query('SELECT id FROM ingredients WHERE name = ? AND category = ? AND id != ?', [cleanName, cat, id], (err, results) => {
        if (err) return res.redirect('/admin/ingredients?estado=error')
        if (results.length > 0) return res.redirect('/admin/ingredients?estado=duplicado')

        conexion.query(
            'UPDATE ingredients SET name = ?, type = ?, extra_cost = ?, category = ? WHERE id = ?',
            [cleanName, type, cost, cat, id],
            (errUpdate, result) => {
                if (errUpdate) return res.redirect('/admin/ingredients?estado=error')
                res.redirect(`/admin/ingredients?estado=${result.affectedRows ? 'actualizado' : 'no-encontrado'}`)
            }
        )
    })
}

exports.deleteIngredient = (req, res) => {
    const id = Number(req.params.id)
    conexion.query('DELETE FROM ingredients WHERE id = ?', [id], (err, result) => {
        if (err) return res.redirect('/admin/ingredients?estado=error-en-uso')
        res.redirect(`/admin/ingredients?estado=${result.affectedRows ? 'eliminado' : 'no-encontrado'}`)
    })
}

// ==========================================
// RECETAS
// ==========================================
exports.listRecipes = (req, res) => {
    const category = req.query.category || null
    const search = req.query.search || ''

    let sql = `
        SELECT r.*, 
        (SELECT GROUP_CONCAT(i.name SEPARATOR '||') 
         FROM recipe_ingredients ri 
         JOIN ingredients i ON ri.ingredient_id = i.id 
         WHERE ri.recipe_id = r.id) as ingredient_names
        FROM recipes r
        WHERE 1=1
    `
    const params = []
    
    // Filtro directo por categoría (Bebida o Malteada por separado)
    if (category) { 
        sql += ' AND r.category = ?'; 
        params.push(category) 
    }
    
    if (search) { sql += ' AND r.name LIKE ?'; params.push(`%${search}%`) }
    
    sql += ' ORDER BY r.category, r.name'

    conexion.query(sql, params, (err, recipes) => {
        if (err) return res.status(500).send('Error al cargar recetas')
        res.render('recipes', { user: req.user, recipes, category, search, estado: req.query.estado })
    })
}

exports.showCreateRecipe = (req, res) => {
    conexion.query('SELECT * FROM ingredients ORDER BY category, name', (err, ingredients) => {
        if (err) return res.status(500).send('Error al cargar ingredientes')
        res.render('recipe-form', {
            user: req.user, recipe: null, ingredients, recipeIngredients: [],
            action: '/admin/recipes', title: 'Nueva Receta'
        })
    })
}

exports.showEditRecipe = (req, res) => {
    const id = Number(req.params.id)
    conexion.query('SELECT * FROM recipes WHERE id = ?', [id], (err, recipes) => {
        if (err || !recipes.length) return res.redirect('/admin/recipes?estado=no-encontrado')
        conexion.query('SELECT ingredient_id, is_fixed FROM recipe_ingredients WHERE recipe_id = ?', [id], (err2, recipeIngredients) => {
            conexion.query('SELECT * FROM ingredients ORDER BY category, name', (err3, ingredients) => {
                res.render('recipe-form', {
                    user: req.user, recipe: recipes[0], ingredients, recipeIngredients,
                    action: `/admin/recipes/${id}`, title: 'Editar Receta'
                })
            })
        })
    })
}

exports.createRecipe = (req, res) => {
    const { name, category, base_price, price_chica, price_mediana, price_familiar, season, submit_category, ingredients_selected, image_url } = req.body
    if (submit_category && submit_category !== category) return res.redirect(`/admin/recipes/new?estado=error-categoria`)

    const price = parseFloat(base_price) || 0
    const pChica = price_chica ? parseFloat(price_chica) : null
    const pMediana = price_mediana ? parseFloat(price_mediana) : null
    const pFamiliar = price_familiar ? parseFloat(price_familiar) : null
    const image = image_url || '/img/menu/default.png'

    if (!name || !category) return res.redirect('/admin/recipes/new?estado=datos-invalidos')

    conexion.query(
        'INSERT INTO recipes (name, category, base_price, price_chica, price_mediana, price_familiar, image, season) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [name.trim(), category, price, pChica, pMediana, pFamiliar, image, season || 'todo_año'],
        (err, result) => {
            if (err) { console.log(err); return res.redirect('/admin/recipes?estado=error') }
            const recipeId = result.insertId
            const selected = Array.isArray(ingredients_selected) ? ingredients_selected : []
            if (!selected.length) return res.redirect('/admin/recipes?estado=creado')

            conexion.query('SELECT id, type FROM ingredients WHERE id IN (?)', [selected], (errType, results) => {
                if (errType) return res.redirect('/admin/recipes?estado=error')
                const rows = results.map(r => [recipeId, r.id, r.type === 'fijo' ? 1 : 0])
                conexion.query('INSERT INTO recipe_ingredients (recipe_id, ingredient_id, is_fixed) VALUES ?', [rows], () => {
                    res.redirect('/admin/recipes?estado=creado')
                })
            })
        }
    )
}

exports.updateRecipe = (req, res) => {
    const id = Number(req.params.id)
    const { name, category, base_price, price_chica, price_mediana, price_familiar, season, submit_category, ingredients_selected, image_url } = req.body
    if (submit_category && submit_category !== category) return res.redirect(`/admin/recipes/${id}/edit?estado=error-categoria`)

    const price = parseFloat(base_price) || 0
    const image = image_url || '/img/menu/default.png'

    conexion.query(
        'UPDATE recipes SET name = ?, category = ?, base_price = ?, price_chica = ?, price_mediana = ?, price_familiar = ?, image = ?, season = ? WHERE id = ?',
        [name.trim(), category, price, price_chica || null, price_mediana || null, price_familiar || null, image, season || 'todo_año', id],
        (err, result) => {
            if (err || !result.affectedRows) return res.redirect('/admin/recipes?estado=no-encontrado')
            conexion.query('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [id], () => {
                const selected = Array.isArray(ingredients_selected) ? ingredients_selected : []
                if (!selected.length) return res.redirect('/admin/recipes?estado=actualizado')
                conexion.query('SELECT id, type FROM ingredients WHERE id IN (?)', [selected], (errType, results) => {
                    const rows = results.map(r => [id, r.id, r.type === 'fijo' ? 1 : 0])
                    conexion.query('INSERT INTO recipe_ingredients (recipe_id, ingredient_id, is_fixed) VALUES ?', [rows], () => {
                        res.redirect('/admin/recipes?estado=actualizado')
                    })
                })
            })
        }
    )
}

exports.deleteRecipe = (req, res) => {
    const id = req.params.id;
    // 1. Borrar primero los ingredientes asociados a esta receta
    conexion.query('DELETE FROM recipe_ingredients WHERE recipe_id = ?', [id], (err) => {
        if (err) {
            console.log(err);
            return res.redirect('/admin/recipes?estado=error');
        }
        // 2. Ahora sí, borrar la receta
        conexion.query('DELETE FROM recipes WHERE id = ?', [id], (err2, result) => {
            if (err2) {
                console.log(err2);
                return res.redirect('/admin/recipes?estado=error');
            }
            res.redirect(`/admin/recipes?estado=${result.affectedRows ? 'eliminado' : 'no-encontrado'}`);
        });
    });
}

// MESAS
exports.listTables = (req, res) => {
    // SINCRONIZACIÓN CORREGIDA
    const syncSql = `
        UPDATE tables_restaurant t
        LEFT JOIN orders o ON t.order_id = o.id
        SET t.status = IF(o.id IS NULL OR o.status = 'cancelado', 'disponible', 'ocupada'),
            t.order_id = IF(o.id IS NULL OR o.status = 'cancelado', NULL, t.order_id),
            t.customer_name = IF(o.id IS NULL OR o.status = 'cancelado', NULL, t.customer_name)
    `;

    conexion.query(syncSql, (errSync) => {
        if (errSync) console.log("Error al sincronizar mesas:", errSync);

        const sql = `
            SELECT t.*, o.id as order_id, o.customer_name 
            FROM tables_restaurant t
            LEFT JOIN orders o ON t.order_id = o.id
            ORDER BY t.number ASC
        `;
        conexion.query(sql, (err, tables) => {
            if (err) return res.status(500).send('Error al cargar mesas')
            res.render('tables', { user: req.user, tables, estado: req.query.estado })
        })
    })
}

exports.createTable = (req, res) => {
    const number = Number(req.body.number)
    const capacity = Number(req.body.capacity) || 4
    if (!number) return res.redirect('/admin/tables?estado=datos-invalidos')
    
    conexion.query(
        'INSERT INTO tables_restaurant (number, capacity, status) VALUES (?, ?, "disponible")',
        [number, capacity],
        (err) => {
            if (err) { console.log(err); return res.redirect('/admin/tables?estado=duplicado') }
            res.redirect('/admin/tables?estado=creado')
        }
    )
}

exports.updateTable = (req, res) => {
    const id = Number(req.params.id)
    const number = Number(req.body.number)
    const capacity = Number(req.body.capacity)
    
    if (!number || !capacity) return res.redirect('/admin/tables?estado=datos-invalidos')
    
    conexion.query(
        'UPDATE tables_restaurant SET number = ?, capacity = ? WHERE id = ?',
        [number, capacity, id],
        (err, result) => {
            if (err) { 
                console.log(err); 
                return res.redirect('/admin/tables?estado=duplicado') 
            }
            res.redirect(`/admin/tables?estado=${result.affectedRows ? 'actualizado' : 'no-encontrado'}`)
        }
    )
}

exports.deleteTable = (req, res) => {
    const id = Number(req.params.id)
    
    // Desvincular las órdenes históricas
    conexion.query('UPDATE orders SET table_id = NULL WHERE table_id = ?', [id], (errUpdate) => {
        if (errUpdate) {
            console.log('Error al desvincular órdenes:', errUpdate);
            return res.redirect('/admin/tables?estado=error');
        }

        // Eliminar la mesa
        conexion.query('DELETE FROM tables_restaurant WHERE id = ?', [id], (err, result) => {
            if (err) {
                console.log('Error al eliminar mesa:', err);
                return res.redirect('/admin/tables?estado=error');
            }
            res.redirect(`/admin/tables?estado=${result.affectedRows ? 'eliminado' : 'no-encontrado'}`)
        })
    })
}