class Basket {
    static #basket = {};
    static #count = 0;
    static #orderId = null;
    static #NAME = 'basket';
    static #request = null;
    static #reply = null;

    static size() {
        return Basket.#count;
    }

    static #updateCount() {
        Basket.#count = Object.values(Basket.#basket)
            .reduce((count, quantity) => count + Number(quantity), 0);
    }

    static getOrderId() {
        return Basket.#orderId;
    }

    static get() {
        return Basket.#basket;
    }
    
    static init(request, reply) {
        Basket.#request = request;
        Basket.#reply = reply;
        
        const cookie = request.cookies ? request.cookies[Basket.#NAME] : null;
        
        if (cookie) {
            Basket.#read(cookie);
        } else {
            Basket.#create();
        }
    }

    static #create() {
        Basket.#basket = {};
        Basket.#count = 0;
        Basket.#orderId = require('crypto').randomBytes(8).toString('hex');
        Basket.#save();
    }

    static #save() {
        // Сериализуем и кодируем в base64
        const json = JSON.stringify({
            ...Basket.#basket,
            'order-id': Basket.#orderId
        });
        const encoded = Buffer.from(json).toString('base64');
        
        // Отправляем куку
        Basket.#reply.setCookie(Basket.#NAME, encoded, {
            path: '/',
            httpOnly: true,
            maxAge: 60 * 60 * 24 * 7
        });
    }

    static #read(encoded) {
        const json = Buffer.from(encoded, 'base64').toString('utf8');
        Basket.#basket = JSON.parse(json);
        
        Basket.#orderId = Basket.#basket['order-id'];
        delete Basket.#basket['order-id'];
        Basket.#updateCount();
    }

    static add(id, quantity = 1) {
        Basket.#basket[id] = Number(Basket.#basket[id] || 0) + quantity;
        Basket.#updateCount();
        Basket.#save();
    }

    static remove(id) {
        if (!Basket.#basket[id]) {
            return false;
        }

        delete Basket.#basket[id];
        Basket.#updateCount();
        Basket.#save();
        return true;
    }

    static changeQuantity(id, delta) {
        const quantity = Number(Basket.#basket[id] || 0);
        if (!quantity || ![-1, 1].includes(delta)) {
            return false;
        }

        if (quantity + delta <= 0) {
            delete Basket.#basket[id];
        } else {
            Basket.#basket[id] = quantity + delta;
        }

        Basket.#updateCount();
        Basket.#save();
        return true;
    }

    static clear() {
        Basket.#basket = {};
        Basket.#count = 0;
        Basket.#orderId = null;
        Basket.#reply.clearCookie(Basket.#NAME, { path: '/' });
    }

    static quantity(id) {
        return Basket.#basket[id];
    }
}

module.exports = Basket;