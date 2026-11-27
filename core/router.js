//const Book = require('Book');
//const Eshop = require('Eshop');
const msgs = require('./messages');
const cancellationCookieName = orderId => `order_cancel_${orderId}`;
// Маршруты определяются через переданный экземпляр fastify
module.exports = function(fastify) {
    // Главная страница
    fastify.get('/', (request, reply) => {
        reply.redirect('/catalog');
    });

    // Каталог товаров
    fastify.get('/catalog', (request, reply) => {
        try {
            const books = Eshop.getItemsFromCatalog();
            let message = '';
            const notice = request.query.status === 'added'
                ? msgs.BASKET_ITEM_ADD_OK
                : '';
            
            if (books.length === 0) {
                message = msgs.CATALOG_SHOW_EMPTY;
            }
            // Получаем количество товаров в корзине
            const basketCount = Basket.size();
            reply.view('catalog', { 
                books: books,
                message: message,
                notice: notice,
                basketCount: basketCount
            });
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.view('catalog', { 
                books: [],
                message: msgs.CATALOG_SHOW_ERROR,
                notice: '',
                basketCount: 0
            });
        }
    });

    // Корзина
    fastify.get('/basket', (request, reply) => {
        try {
            const items = Eshop.getItemsFromBasket();
            let message = '';
            const notice = {
                removed: msgs.BASKET_ITEM_REMOVED_OK,
                updated: msgs.BASKET_QUANTITY_UPDATED
            }[request.query.status] || '';
            let total = 0;
            
            if (items.length === 0) {
                message = msgs.BASKET_SHOW_EMPTY;
            } else {
                total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
            }
            
            reply.view('basket', {
                items: items,
                message: message,
                notice: notice,
                total: total
            });
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.view('basket', {
                items: [],
                message: msgs.BASKET_SHOW_ERROR,
                notice: '',
                total: 0
            });
        }
    });

    // Админка - главная
    fastify.get('/admin', (request, reply) => {
        reply.view('admin');
    });

    // Форма входа администратора
    fastify.get('/admin/login', (request, reply) => {
        reply.view('login', {
            error: '',
            firstAdmin: !Eshop.hasUsers()
        });
    });

    // Вход администратора
    fastify.post('/admin/login', {
        schema: {
            body: {
                type: 'object',
                required: ['login', 'password'],
                properties: {
                    login: { type: 'string', minLength: 1, maxLength: 255 },
                    password: { type: 'string', minLength: 1, maxLength: 72 }
                }
            }
        }
    }, async (request, reply) => {
        if (Buffer.byteLength(request.body.password, 'utf8') > 72) {
            reply.code(401);
            return reply.view('login', {
                error: 'Неверный логин или пароль.',
                firstAdmin: !Eshop.hasUsers()
            });
        }

        const user = new User({
            ...request.body,
            login: request.body.login.trim()
        });
        if (!await Eshop.userCheck(user)) {
            reply.code(401);
            return reply.view('login', {
                error: 'Неверный логин или пароль.',
                firstAdmin: !Eshop.hasUsers()
            });
        }

        const authenticatedUser = Eshop.userGet(user);
        Eshop.logIn(authenticatedUser, reply);
        return reply.redirect('/admin');
    });

    // Создание администратора (первый — при пустой таблице, остальные — после входа)
    fastify.get('/admin/create_user', (request, reply) => {
        reply.view('create_user', { firstAdmin: !Eshop.hasUsers() });
    });

    fastify.post('/admin/save_user', {
        schema: {
            body: {
                type: 'object',
                required: ['login', 'password', 'email'],
                properties: {
                    login: { type: 'string', minLength: 3, maxLength: 255 },
                    password: { type: 'string', minLength: 8, maxLength: 72 },
                    email: { type: 'string', format: 'email', minLength: 3, maxLength: 50 }
                }
            }
        }
    }, async (request, reply) => {
        if (Buffer.byteLength(request.body.password, 'utf8') > 72) {
            reply.code(400);
            return reply.view('create_user', {
                firstAdmin: !Eshop.hasUsers(),
                error: 'Пароль не должен превышать 72 байта.'
            });
        }

        const firstAdmin = !Eshop.hasUsers();
        const user = new User({
            ...request.body,
            login: request.body.login.trim(),
            email: request.body.email.trim()
        });
        if (!user.login) {
            reply.code(400);
            return reply.view('create_user', {
                firstAdmin,
                error: 'Логин не может быть пустым.'
            });
        }

        const createdUser = await Eshop.userAdd(user, firstAdmin);
        if (!createdUser) {
            reply.code(409);
            return reply.view('create_user', {
                firstAdmin: !Eshop.hasUsers(),
                error: 'Пользователь с таким логином уже существует или первый администратор уже создан.'
            });
        }

        if (firstAdmin) {
            Eshop.logIn(createdUser, reply);
            return reply.redirect('/admin');
        }

        return reply.redirect('/admin');
    });

    // Выход администратора
    fastify.get('/admin/logout', (request, reply) => {
        Eshop.logOut(reply);
        return reply.redirect('/admin/login');
    });

    // Админка - форма добавления товара
    fastify.get('/admin/add_item_to_catalog', (request, reply) => {
        reply.view('add_item_to_catalog');
    });

    fastify.get('/admin/catalog', (request, reply) => {
        const notices = {
            updated: msgs.CATALOG_ITEM_UPDATE_OK,
            deleted: msgs.CATALOG_ITEM_DELETE_OK
        };
        const errors = {
            in_use: msgs.CATALOG_ITEM_DELETE_IN_USE,
            not_found: msgs.CATALOG_ITEM_NOT_FOUND
        };

        try {
            return reply.view('admin_catalog', {
                books: Eshop.getItemsFromCatalog(),
                notice: notices[request.query.status] || '',
                error: errors[request.query.status] || ''
            });
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            return reply.code(500).view('admin_catalog', {
                books: [],
                notice: '',
                error: msgs.CATALOG_SHOW_ERROR
            });
        }
    });

    fastify.get('/admin/edit_item_to_catalog', {
        schema: {
            querystring: {
                type: 'object',
                required: ['id'],
                properties: {
                    id: { type: 'string', pattern: '^[1-9][0-9]*$', maxLength: 10 }
                }
            }
        }
    }, (request, reply) => {
        const book = Eshop.getItemFromCatalog(request.query.id);
        if (!book) {
            return reply.code(404).send(msgs.CATALOG_ITEM_NOT_FOUND);
        }

        return reply.view('edit_item_to_catalog', { book, error: '' });
    });

    fastify.post('/admin/update_item_in_catalog', {
        schema: {
            body: {
                type: 'object',
                required: ['id', 'title', 'author', 'price', 'pubyear'],
                properties: {
                    id: { type: 'string', pattern: '^[1-9][0-9]*$', maxLength: 10 },
                    title: { type: 'string', minLength: 1, maxLength: 255 },
                    author: { type: 'string', minLength: 1, maxLength: 255 },
                    price: { type: 'string', pattern: '^[0-9]{1,6}$' },
                    pubyear: { type: 'string', pattern: '^[0-9]{1,4}$' }
                }
            }
        }
    }, (request, reply) => {
        const book = new Book(request.body);
        if (!Eshop.updateItemInCatalog(book)) {
            return reply.code(404).view('edit_item_to_catalog', {
                book,
                error: msgs.CATALOG_ITEM_UPDATE_ERROR
            });
        }

        return reply.redirect('/admin/catalog?status=updated');
    });

    fastify.post('/admin/delete_item_from_catalog', {
        schema: {
            body: {
                type: 'object',
                required: ['id'],
                properties: {
                    id: { type: 'string', pattern: '^[1-9][0-9]*$', maxLength: 10 }
                }
            }
        }
    }, (request, reply) => {
        const result = Eshop.deleteItemFromCatalog(request.body.id);
        return reply.redirect(`/admin/catalog?status=${result}`);
    });

    // Админка - сохранение товара
    fastify.post('/admin/save_item_to_catalog', (request, reply) => {
        try {
            // Создаём объект Book из данных формы
            const book = new Book(request.body);
            // Сохраняем в каталог (очистка внутри Eshop)
            Eshop.addItemToCatalog(book);
            // Заголовок Refresh: через 3 секунды перенаправляем
            reply.header('Refresh', '3; url=/admin/add_item_to_catalog');
            // Отправляем сообщение об успехе
            reply.send(msgs.CATALOG_ITEM_ADD_OK);
        } catch (err) {
            // Логируем ошибку
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            // Отправляем сообщение об ошибке (без редиректа)
            reply.status(500).send(msgs.CATALOG_ITEM_ADD_ERROR);
        }
    });

    // Добавление товара в корзину
    fastify.get('/add_item_to_basket', (request, reply) => {
         try {
            //const id = Cleaner.int(request.query.id);
            if (Eshop.addItemToBasket(request.query.id)) {
                return reply.redirect('/catalog?status=added');
            } else {
                reply.status(400).send(msgs.BASKET_ITEM_ADD_ERROR);
            }
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.status(500).send(msgs.BASKET_ITEM_ADD_ERROR);
        }
    });

    // Удаление товара из корзины
    fastify.get('/remove_item_from_basket', (request, reply) => {
        try {
            const id = Cleaner.int(request.query.id);
            
            if (Eshop.removeItemFromBasket(id)) {
                return reply.redirect('/basket?status=removed');
            } else {
                reply.status(400).send(msgs.BASKET_ITEM_REMOVED_ERROR);
            }
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.status(500).send(msgs.BASKET_ITEM_REMOVED_ERROR);
        }
    });

    fastify.post('/update_basket_quantity', {
        schema: {
            body: {
                type: 'object',
                required: ['item_id', 'delta'],
                properties: {
                    item_id: { type: 'string', pattern: '^[1-9][0-9]*$', maxLength: 10 },
                    delta: { type: 'string', enum: ['-1', '1'] }
                }
            }
        }
    }, (request, reply) => {
        const result = Eshop.updateBasketQuantity(request.body.item_id, Number(request.body.delta));
        if (!result) {
            return reply.code(400).send(msgs.BASKET_ITEM_REMOVED_ERROR);
        }

        return reply.redirect(`/basket?status=${result}`);
    });

    // Форма создания заказа
    fastify.get('/create_order', (request, reply) => {
        try {
            if (Basket.size() === 0) {
                return reply.redirect('/catalog');
            }
            reply.view('create_order');
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.status(500).send(msgs.ORDER_SAVED_ERROR);
        }
    });

    // Сохранение заказа
    fastify.post('/save_order', (request, reply) => {
        try {
            const orderData = {
                customer: Cleaner.str(request.body.customer),
                email: Cleaner.str(request.body.email),
                phone: Cleaner.str(request.body.phone),
                address: Cleaner.str(request.body.address)
            };

            if (Basket.size() === 0) {
                return reply.code(400).send(msgs.ORDER_SAVED_ERROR);
            }
            
            // Проверяем, что все поля заполнены
            if (!orderData.customer || !orderData.email || !orderData.phone || !orderData.address) {
                reply.status(400).send('Все поля обязательны для заполнения');
                return;
            }
            
            const order = Eshop.saveOrder(orderData);
            const cookieName = cancellationCookieName(order.order_id);
            reply.setCookie(cookieName, order.cancellationToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'strict',
                path: '/',
                maxAge: 60 * 60 * 24 * 30
            });
            return reply.redirect(`/order_confirmation?order_id=${encodeURIComponent(order.order_id)}`);
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.status(500).send(msgs.ORDER_SAVED_ERROR);
        }
    });

    // Подтверждение заказа и управление им покупателем
    fastify.get('/order_confirmation', {
        schema: {
            querystring: {
                type: 'object',
                required: ['order_id'],
                properties: {
                    order_id: { type: 'string', pattern: '^[a-f0-9]{16}$' }
                }
            }
        }
    }, (request, reply) => {
        const orderId = request.query.order_id;
        const orderStatus = Eshop.getOrderStatus(orderId);
        if (!orderStatus) {
            return reply.code(404).send('Заказ не найден');
        }

        const cancellationToken = request.cookies[cancellationCookieName(orderId)];
        const canCancel = orderStatus === 'active'
            && Eshop.canCancelOrderForCustomer(orderId, cancellationToken);
        const notice = orderStatus === 'cancelled'
            ? msgs.ORDER_CUSTOMER_CANCELLED_OK
            : '';

        return reply.view('order_confirmation', {
            orderId,
            orderStatus,
            canCancel,
            notice
        });
    });

    fastify.post('/cancel_order', {
        schema: {
            body: {
                type: 'object',
                required: ['order_id'],
                properties: {
                    order_id: { type: 'string', pattern: '^[a-f0-9]{16}$' }
                }
            }
        }
    }, (request, reply) => {
        const orderId = request.body.order_id;
        const cookieName = cancellationCookieName(orderId);
        const cancellationToken = request.cookies[cookieName];
        if (!Eshop.cancelOrderForCustomer(orderId, cancellationToken)) {
            return reply.code(403).send(msgs.ORDER_CANCELLED_ERROR);
        }

        reply.clearCookie(cookieName, { path: '/' });
        return reply.redirect(`/order_confirmation?order_id=${encodeURIComponent(orderId)}`);
    });

    // Админка - список заказов
    fastify.get('/admin/orders', (request, reply) => {
        try {
            const orders = Eshop.getOrders('active');
            const notice = request.query.status === 'cancelled'
                ? msgs.ORDER_CANCELLED_OK
                : '';
            reply.view('orders', { orders, cancelledOrders: false, notice });
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.view('orders', { orders: [], cancelledOrders: false, notice: '' });
        }
    });

    fastify.get('/admin/cancelled_orders', (request, reply) => {
        try {
            const orders = Eshop.getOrders('cancelled');
            reply.view('orders', { orders, cancelledOrders: true, notice: '' });
        } catch (err) {
            errors_log(err.message, __filename, err.lineNumber || 'unknown');
            reply.view('orders', { orders: [], cancelledOrders: true, notice: '' });
        }
    });

    fastify.post('/admin/cancel_order', {
        schema: {
            body: {
                type: 'object',
                required: ['order_id'],
                properties: {
                    order_id: { type: 'string', minLength: 1, maxLength: 50 }
                }
            }
        }
    }, (request, reply) => {
        if (!Eshop.cancelOrder(request.body.order_id)) {
            return reply.code(409).send(msgs.ORDER_CANCELLED_ERROR);
        }

        return reply.redirect('/admin/orders?status=cancelled');
    });

    
    // Обработка 404 - все остальные маршруты
    fastify.setNotFoundHandler((request, reply) => {
        reply.status(404).send('404 - Страница не найдена');
    });
};