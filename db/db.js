// db.js

const Database = require('better-sqlite3');

// Инициализация базы данных (имя файла передаётся извне)
let db = null;

function init(dbPath) {
    db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS admins_login_unique ON admins(login COLLATE NOCASE)');

    const orderColumns = db.pragma('table_info(orders)').map(column => column.name);
    if (!orderColumns.includes('status')) {
        db.exec("ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
    }
    if (!orderColumns.includes('cancellation_token_hash')) {
        db.exec('ALTER TABLE orders ADD COLUMN cancellation_token_hash TEXT');
    }

    const orderedItemColumns = db.pragma('table_info(ordered_items)').map(column => column.name);
    const itemSnapshots = {
        title_snapshot: 'TEXT',
        author_snapshot: 'TEXT',
        price_snapshot: 'INTEGER',
        pubyear_snapshot: 'INTEGER'
    };
    for (const [column, type] of Object.entries(itemSnapshots)) {
        if (!orderedItemColumns.includes(column)) {
            db.exec(`ALTER TABLE ordered_items ADD COLUMN ${column} ${type}`);
        }
    }
    db.exec(`
        UPDATE ordered_items
        SET title_snapshot = (SELECT title FROM catalog WHERE catalog.id = ordered_items.item_id),
            author_snapshot = (SELECT author FROM catalog WHERE catalog.id = ordered_items.item_id),
            price_snapshot = (SELECT price FROM catalog WHERE catalog.id = ordered_items.item_id),
            pubyear_snapshot = (SELECT pubyear FROM catalog WHERE catalog.id = ordered_items.item_id)
        WHERE title_snapshot IS NULL
          AND EXISTS (SELECT 1 FROM catalog WHERE catalog.id = ordered_items.item_id)
    `);

    return db;
}

// Добавление товара в каталог
function addItemToCatalog(title, author, price, pubyear) {
    const sql = 'INSERT INTO catalog (title, author, price, pubyear) VALUES (@title, @author, @price, @pubyear)';
    return db.prepare(sql).run({ title, author, price, pubyear });
}

// Выборка всех товаров из каталога
function getCatalog() {
    const sql = 'SELECT id, title, author, price, pubyear FROM catalog ORDER BY id';
    return db.prepare(sql).all();
}

function getCatalogItem(id) {
    const sql = 'SELECT id, title, author, price, pubyear FROM catalog WHERE id = @id';
    return db.prepare(sql).get({ id });
}

function updateCatalogItem(id, title, author, price, pubyear) {
    const sql = `
        UPDATE catalog
        SET title = @title, author = @author, price = @price, pubyear = @pubyear
        WHERE id = @id
    `;
    return db.prepare(sql).run({ id, title, author, price, pubyear });
}

function deleteCatalogItem(id) {
    return db.transaction((itemId) => {
        const hasOrders = db.prepare(
            'SELECT 1 FROM ordered_items WHERE item_id = @itemId LIMIT 1'
        ).get({ itemId });
        if (hasOrders) {
            return 'in_use';
        }

        const result = db.prepare('DELETE FROM catalog WHERE id = @itemId').run({ itemId });
        return result.changes ? 'deleted' : 'not_found';
    })(id);
}

// Выборка товаров из корзины по идентификаторам (массив)
function getItemsForBasket(ids) {
    const placeholders = ids.map(() => '?').join(',');
    const sql = `SELECT id, title, author, price, pubyear FROM catalog WHERE id IN (${placeholders})`;
    return db.prepare(sql).all(ids);
}

// Добавление заказа
function saveOrder(order_id, customer, email, phone, address, cancellation_token_hash, items = []) {
    const insertOrder = db.prepare(`
        INSERT INTO orders (order_id, customer, email, phone, address, cancellation_token_hash)
        VALUES (@order_id, @customer, @email, @phone, @address, @cancellation_token_hash)
    `);
    return db.transaction(() => {
        const result = insertOrder.run({ order_id, customer, email, phone, address, cancellation_token_hash });
        for (const item of items) {
            saveOrderedItems(order_id, item.id, item.quantity, item.book);
        }
        return result;
    })();
}

// Добавление позиций заказа
function saveOrderedItems(order_id, item_id, quantity, book) {
    const sql = `
        INSERT INTO ordered_items (
            order_id, item_id, quantity, title_snapshot, author_snapshot, price_snapshot, pubyear_snapshot
        ) VALUES (
            @order_id, @item_id, @quantity, @title, @author, @price, @pubyear
        )
    `;
    return db.prepare(sql).run({
        order_id,
        item_id,
        quantity,
        title: book.title,
        author: book.author,
        price: book.price,
        pubyear: book.pubyear
    });
}

// Выборка всех заказов
function getOrders(status) {
    const sql = `
        SELECT id, order_id, customer, email, phone, address, status,
               unixepoch(created) AS created
        FROM orders
        WHERE status = @status
        ORDER BY created DESC
    `;
    return db.prepare(sql).all({ status });
}

function cancelOrder(orderId) {
    const sql = `
        UPDATE orders SET status = 'cancelled'
        WHERE order_id = @orderId AND status = 'active'
    `;
    return db.prepare(sql).run({ orderId });
}

function cancelOrderWithToken(orderId, tokenHash) {
    const sql = `
        UPDATE orders SET status = 'cancelled'
        WHERE order_id = @orderId
          AND cancellation_token_hash = @tokenHash
          AND status = 'active'
    `;
    return db.prepare(sql).run({ orderId, tokenHash });
}

function canCancelOrderWithToken(orderId, tokenHash) {
    const sql = `
        SELECT 1 FROM orders
        WHERE order_id = @orderId
          AND cancellation_token_hash = @tokenHash
          AND status = 'active'
    `;
    return Boolean(db.prepare(sql).get({ orderId, tokenHash }));
}

function getOrderStatus(orderId) {
    const row = db.prepare('SELECT status FROM orders WHERE order_id = @orderId').get({ orderId });
    return row ? row.status : null;
}

// Выборка товаров из заказа
function getOrderedItems(orderId) {
    const sql = `
        SELECT oi.id, oi.order_id, oi.item_id, oi.quantity,
               COALESCE(oi.title_snapshot, c.title) AS title,
               COALESCE(oi.author_snapshot, c.author) AS author,
               COALESCE(oi.price_snapshot, c.price) AS price,
               COALESCE(oi.pubyear_snapshot, c.pubyear) AS pubyear
        FROM ordered_items oi
        JOIN catalog c ON oi.item_id = c.id
        WHERE oi.order_id = @orderId
    `;
    return db.prepare(sql).all({ orderId });
}

// Добавление администратора
function saveAdmin(login, password, email) {
    const sql = `
        INSERT INTO admins (login, password, email)
        SELECT @login, @password, @email
        WHERE NOT EXISTS (
            SELECT 1 FROM admins WHERE login = @login COLLATE NOCASE
        )
    `;
    return db.prepare(sql).run({ login, password, email });
}

function saveFirstAdmin(login, password, email) {
    const sql = `
        INSERT INTO admins (login, password, email)
        SELECT @login, @password, @email
        WHERE NOT EXISTS (SELECT 1 FROM admins)
    `;
    return db.prepare(sql).run({ login, password, email });
}

// Выборка администратора по логину
function getAdmin(login) {
    const sql = 'SELECT id, login, password, email, created FROM admins WHERE login = @login COLLATE NOCASE';
    return db.prepare(sql).get({ login });
}

function getAdminCount() {
    return db.prepare('SELECT COUNT(*) AS count FROM admins').get().count;
}

// Экспортируем единый объект
module.exports = {
    init,
    addItemToCatalog,
    getCatalog,
    getCatalogItem,
    updateCatalogItem,
    deleteCatalogItem,
    getItemsForBasket,
    saveOrder,
    saveOrderedItems,
    getOrders,
    cancelOrder,
    cancelOrderWithToken,
    canCancelOrderWithToken,
    getOrderStatus,
    getOrderedItems,
    saveAdmin,
    saveFirstAdmin,
    getAdmin,
    getAdminCount
};