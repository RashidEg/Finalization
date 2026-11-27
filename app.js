const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const fastify = require('fastify')();

// Подключение инициализации (здесь настраивается всё необходимое)
// Сначала инициализация (регистрирует статику и шаблонизатор)
require('./core/init')(fastify);

// Подключение роутера
// Потом роутер (обрабатывает динамические маршруты)
require('./core/router')(fastify);

// Запуск сервера
const start = async () => {
    try {
        await fastify.listen({ port: 3000 });
        console.log('Сервер запущен на http://localhost:3000');
    } catch (err) {
        console.error('Ошибка запуска сервера:', err);
        process.exit(1);
    }
};

start();