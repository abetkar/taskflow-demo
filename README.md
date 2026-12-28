# Vue 3 + Vite

This template should help get you started developing with Vue 3 in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

Learn more about IDE Support for Vue in the [Vue Docs Scaling up Guide](https://vuejs.org/guide/scaling-up/tooling.html#ide-support).


## TaskFlow — D1 CRUD (КП 2/13)

Frontend: Vue 3, Framework7, PWA. Server: Cloudflare Worker and D1.

1. In Cloudflare create your D1 database taskflow-db and replace YOUR-DATABASE-UUID in taskflow-api/wrangler.jsonc with its database ID.
2. Run from taskflow-api/: npm install, npx wrangler d1 migrations apply taskflow-db --local, npm run dev.
3. From the repository root: npm install, copy .env.example to .env.local if needed, then npm run dev -- --port 5173 --strictPort.
4. Open http://localhost:5173 and select “Серверні дані”.
5. With the local Worker running, run node test-d1.cjs from taskflow-api/. For a production build of the frontend, run npm run build from the root.

The source is intended for local testing. Do not deploy the API before access control is implemented. Local D1 data, credentials and runtime files are not included.


## TaskFlow — автентифікація та авторизація (КП 2/14)

Практична №11 продовжує попередню гілку. Назва TaskFlow, PWA та старі сторінки збережені. Для локального запуску відкрийте taskflow-api, збережіть власний D1 database_id у локальній конфігурації, зробіть резервну копію даних, виконайте npm install, npx wrangler d1 migrations apply DB --local та npx wrangler dev --port 8787. У корені frontend виконайте npm install та npm run dev; відкрийте http://localhost:5173. Тільки навчальні акаунти; не використовуйте справжні паролі.

Перевірка: node test-auth.cjs у каталозі Worker та npm run build у корені. Синхронізація IndexedDB і production deployment не входять до роботи. Не комітьте локальну D1 або файли секретів.
