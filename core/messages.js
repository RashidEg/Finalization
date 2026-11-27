// Сообщения для каталога
const CATALOG_ITEM_ADD_OK = 'Товар добавлен в каталог';
const CATALOG_ITEM_ADD_ERROR = 'Ошибка при добавлении товара в каталог';
const CATALOG_ITEM_UPDATE_OK = 'Изменения книги сохранены';
const CATALOG_ITEM_UPDATE_ERROR = 'Не удалось сохранить изменения книги';
const CATALOG_ITEM_DELETE_OK = 'Книга удалена из каталога';
const CATALOG_ITEM_DELETE_IN_USE = 'Книгу нельзя удалить: она есть в истории заказов';
const CATALOG_ITEM_NOT_FOUND = 'Книга не найдена';
const CATALOG_SHOW_ERROR = 'Ошибка при показе каталога';
const CATALOG_SHOW_EMPTY = 'Каталог пуст';

// Сообщения для корзины
const BASKET_ITEM_ADD_OK = 'Товар добавлен в вашу корзину';
const BASKET_ITEM_ADD_ERROR = 'Ошибка при добавлении товара вашу корзину';
const BASKET_SHOW_ERROR = 'Ошибка при показе вашей корзины';
const BASKET_ITEM_REMOVED_OK = 'Товар из вашей корзины удалён';
const BASKET_ITEM_REMOVED_ERROR = 'Ошибка при удалении товара из вашей корзины';
const BASKET_SHOW_EMPTY = 'Корзина пуста';
const BASKET_QUANTITY_UPDATED = 'Количество товара обновлено';

// Сообщения для заказов
const ORDER_SAVED_OK = 'Ваш заказ успешно оформлен';
const ORDER_SAVED_ERROR = 'Ошибка при оформлении вашего заказа';
const ORDERS_SHOW_ERROR = 'Ошибка при показе заказов';
const ORDER_CANCELLED_OK = 'Заказ отменён';
const ORDER_CANCELLED_ERROR = 'Не удалось отменить заказ';
const ORDER_CUSTOMER_CANCELLED_OK = 'Заказ отменён. Подтверждение об отмене сохранено.';


module.exports = {
    CATALOG_ITEM_ADD_OK,
    CATALOG_ITEM_ADD_ERROR,
    CATALOG_ITEM_UPDATE_OK,
    CATALOG_ITEM_UPDATE_ERROR,
    CATALOG_ITEM_DELETE_OK,
    CATALOG_ITEM_DELETE_IN_USE,
    CATALOG_ITEM_NOT_FOUND,
    CATALOG_SHOW_ERROR,
    CATALOG_SHOW_EMPTY,
    BASKET_ITEM_ADD_OK,
    BASKET_ITEM_ADD_ERROR,
    BASKET_SHOW_ERROR,
    BASKET_SHOW_EMPTY,
    BASKET_ITEM_REMOVED_OK,
    BASKET_ITEM_REMOVED_ERROR,
    BASKET_QUANTITY_UPDATED,
    ORDER_SAVED_OK,
    ORDER_SAVED_ERROR,
    ORDERS_SHOW_ERROR,
    ORDER_CANCELLED_OK,
    ORDER_CANCELLED_ERROR,
    ORDER_CUSTOMER_CANCELLED_OK
};