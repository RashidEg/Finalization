# Книжный интернет-магазин

## Запуск в VS Code
Установите зависимости:

   ```sh
   npm install
   ```

5. Создайте JWT-секрет командой в терминале:

   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

6. В корне этой папки, рядом с `package.json`, создайте файл `.env` и добавьте в него строку:

   ```env
   JWT_SECRET=вставьте_сюда_сгенерированный_секрет
   ```

7. Запустите приложение:

   ```sh
   npm start
   ```

8. Откройте в браузере [http://localhost:3000/admin/login](http://localhost:3000/admin/login).

