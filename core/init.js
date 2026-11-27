// Сообщение об ошибке для пользователя
const ERROR_MSG = 'Срочно обратитесь к администратору! admin@email.info';
/////////////////////////////////////////////////////////////
const path = require('path');
const fs = require('fs');

// Константы путей
const CORE_DIR = path.join(__dirname, '..', 'core');
const VIEWS_DIR = path.join(__dirname, '..', 'views');
const ADMIN_DIR = CORE_DIR + '/admin';
// Путь к логу ошибок
const ERROR_LOG = ADMIN_DIR + '/error.log';

// Статические пути (не требуют инициализации корзины)
const STATIC_PATHS = ['/styles', '/images', '/css', '/admin', '/.well-known'];

// Добавляем пути в поиск модулей
module.paths.push(CORE_DIR);
module.paths.push(VIEWS_DIR);
module.paths.push(ADMIN_DIR);



// Функция логирования ошибок
global.errors_log = function(msg, file, line) {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${msg} в файле ${file} на строке ${line}\n`;
    
    const logDir = path.dirname(ERROR_LOG);
    if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
    }
    
    fs.appendFileSync(ERROR_LOG, logMessage, 'utf8');
    console.error(ERROR_MSG);
}

// Установка глобального перехватчика ошибок
process.on('uncaughtException', (err) => {
    console.log(err)
    errors_log(err.message, err.fileName || 'unknown', err.lineNumber || 'unknown');
    console.error(ERROR_MSG);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    errors_log(String(reason), 'unhandledRejection', '');
    console.error(ERROR_MSG);
});
// Глобальный путь к папке db
global.DB_PATH = path.join(__dirname, '..', 'db');
// Подключаем классы и делаем глобальными
global.Cleaner = require('Cleaner');
global.Eshop = require('Eshop');
global.Book = require('Book');
global.User = require('User');
global.Basket = require('Basket');
global.Order = require('Order');

// Функция инициализации приложения
module.exports = function(fastify) {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
        throw new Error('Укажите JWT_SECRET длиной не менее 32 байт в переменных окружения.');
    }

    fastify.register(require('@fastify/cookie'));
    
    fastify.register(require('@fastify/formbody'));

    fastify.register(require('@fastify/jwt'), {
        secret: jwtSecret,
        cookie: {
            cookieName: 'eshop_token',
            signed: false
        }
    });
    
    // Настройка статических файлов
    // CSS файлы
    fastify.register(require('@fastify/static'), {
        root: path.join(__dirname, '..', 'assets'),
        prefix: '/', // доступны по /../style.css
        decorateReply: false
    });
    
    // Настройка шаблонизатора EJS
    const EJS = require('ejs');
    
    fastify.register(require('@fastify/view'), {
        engine: {
            ejs: EJS
        },
        root: VIEWS_DIR,
        viewExt: 'ejs',
        layout: 'main.ejs'
    });

    
    // Инициализация корзины и проверка доступа к админке
    fastify.addHook('preHandler', async (request, reply) => {
        const pathname = request.url.split('?')[0].toLowerCase();
        // Инициализируем корзину для всех маршрутов, кроме статики
        const isStatic = STATIC_PATHS.some(staticPath => pathname.startsWith(staticPath));
        if (!isStatic) {
            Basket.init(request, reply);
        }

        const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
        if (!isAdminRoute || pathname === '/admin/login') {
            return;
        }

        const isFirstAdminSetup = !Eshop.hasUsers()
            && (pathname === '/admin/create_user' || pathname === '/admin/save_user');
        if (isFirstAdminSetup || await Eshop.isAdmin(request)) {
            return;
        }

        return reply.redirect('/admin/login');
    });
    
    const DB_CONFIG = {
        HOST: '',
        USER: '',
        PASS: '',
        NAME: 'eshop'
    };
    Eshop.init(DB_CONFIG, fastify);
    
    console.log('Система инициализирована');
};