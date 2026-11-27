const path = require('path');
const crypto = require('crypto');
const db = require(path.join(global.DB_PATH, 'db'));
const bcrypt = require('bcrypt');

class Eshop {
    static #db = null;
    static #fastify = null;

    static init(DB_CONFIG, fastify) {
        Eshop.#db = db.init(path.join(global.DB_PATH, DB_CONFIG.NAME + '.db'));
        Eshop.#fastify = fastify;
    }
    static addItemToCatalog(book) {
        // Очищаем данные
        const title = Cleaner.str(book.title);
        const author = Cleaner.str(book.author);
        const price = Cleaner.uint(book.price);
        const pubyear = Cleaner.uint(book.pubyear);
        
        return db.addItemToCatalog(title, author, price, pubyear);
    }

    static getItemFromCatalog(id) {
        id = Cleaner.uint(id);
        if (!id) return null;

        const row = db.getCatalogItem(id);
        return row ? new Book(row) : null;
    }

    static updateItemInCatalog(book) {
        const id = Cleaner.uint(book.id);
        const title = Cleaner.str(book.title);
        const author = Cleaner.str(book.author);
        const price = Cleaner.uint(book.price);
        const pubyear = Cleaner.uint(book.pubyear);
        if (!id || !title || !author) return false;

        return db.updateCatalogItem(id, title, author, price, pubyear).changes > 0;
    }

    static deleteItemFromCatalog(id) {
        id = Cleaner.uint(id);
        if (!id) return 'not_found';

        return db.deleteCatalogItem(id);
    }

    static getItemsFromCatalog() {
        const rows = db.getCatalog();
        return rows.map(row => new Book(row));
    }
    static addItemToBasket(id) {
        id = Cleaner.uint(id);
        if(!id) return false;
        Basket.add(id);
        return true;
    }
    static getItemsFromBasket() {
        const basket = Basket.get();
        const ids = Object.keys(basket).map(id => parseInt(id));
        if (ids.length === 0) {
            return [];
        }
        
        const items = db.getItemsForBasket(ids);
        // Добавляем количество из корзины
        return items.map(item => {
            const id = String(item.id);
            item.quantity = basket[id] || 0;
            return item;
        });
    }
    static removeItemFromBasket(id) {
        id = Cleaner.uint(id);
        if (!id) return false;
        return Basket.remove(id);
    }

    static updateBasketQuantity(id, delta) {
        id = Cleaner.uint(id);
        if (!id || ![-1, 1].includes(delta)) return false;

        const quantity = Basket.quantity(id);
        if (!quantity || !Basket.changeQuantity(id, delta)) return false;

        return quantity + delta <= 0 ? 'removed' : 'updated';
    }

    static saveOrder(orderData) {
        const order_id = Basket.getOrderId();
        const cancellationToken = crypto.randomBytes(32).toString('hex');
        const cancellationTokenHash = crypto.createHash('sha256')
            .update(cancellationToken)
            .digest('hex');
        const items = Object.entries(Basket.get()).map(([itemId, quantity]) => {
            const id = Cleaner.uint(itemId);
            const book = db.getCatalogItem(id);
            if (!id || !book) {
                throw new Error('В корзине есть книга, которой больше нет в каталоге.');
            }

            return { id, quantity, book };
        });
        if (items.length === 0) {
            throw new Error('Нельзя оформить заказ с пустой корзиной.');
        }
        
        db.saveOrder(
            order_id,
            orderData.customer,
            orderData.email,
            orderData.phone,
            orderData.address,
            cancellationTokenHash,
            items
        );
    
        // Очищаем корзину
        Basket.clear();
        
        return { order_id, cancellationToken };
    }
    
    static getOrders(status = 'active') {
        const ordersData = db.getOrders(status);
        const orders = [];
        
        for (const orderData of ordersData) {
            const items = db.getOrderedItems(orderData.order_id);
            const order = new Order(orderData);
            order.items = items.map(item => new Book(item));
            order.total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
            orders.push(order);
        }
        
        return orders;
    }

    static cancelOrder(orderId) {
        return db.cancelOrder(orderId).changes > 0;
    }

    static getOrderStatus(orderId) {
        return db.getOrderStatus(orderId);
    }

    static canCancelOrderForCustomer(orderId, cancellationToken) {
        if (!/^[a-f0-9]{64}$/.test(cancellationToken || '')) {
            return false;
        }

        const cancellationTokenHash = crypto.createHash('sha256')
            .update(cancellationToken)
            .digest('hex');
        return db.canCancelOrderWithToken(orderId, cancellationTokenHash);
    }

    static cancelOrderForCustomer(orderId, cancellationToken) {
        if (!/^[a-f0-9]{64}$/.test(cancellationToken || '')) {
            return false;
        }

        const cancellationTokenHash = crypto.createHash('sha256')
            .update(cancellationToken)
            .digest('hex');
        return db.cancelOrderWithToken(orderId, cancellationTokenHash).changes > 0;
    }

    static async userAdd(user, firstAdmin = false) {
        const password = await Eshop.createHash(user.password);
        const result = firstAdmin
            ? db.saveFirstAdmin(user.login, password, user.email)
            : db.saveAdmin(user.login, password, user.email);

        if (!result.changes) {
            return null;
        }

        return Eshop.userGet(user);
    }

    static async userCheck(user) {
        const storedUser = db.getAdmin(user.login);
        if (!storedUser) {
            return false;
        }

        return bcrypt.compare(user.password, storedUser.password);
    }

    static userGet(user) {
        const storedUser = db.getAdmin(user.login);
        return storedUser ? new User(storedUser) : null;
    }

    static createHash(password) {
        return bcrypt.hash(password, 10);
    }

    static async isAdmin(request) {
        try {
            await request.jwtVerify();
            return Number.isInteger(request.user.userId);
        } catch (error) {
            return false;
        }
    }

    static logIn(user, reply) {
        const token = Eshop.#fastify.jwt.sign(
            { userId: user.id, login: user.login },
            { expiresIn: '1h' }
        );

        reply.setCookie('eshop_token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            path: '/',
            maxAge: 60 * 60
        });
    }

    static logOut(reply) {
        reply.clearCookie('eshop_token', { path: '/' });
    }

    static hasUsers() {
        return db.getAdminCount() > 0;
    }

}
module.exports = Eshop;