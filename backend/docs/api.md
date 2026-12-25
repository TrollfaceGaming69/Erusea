# Erusea API

JSON API for the Erusea React app. In development the base URL is `http://localhost:8000` and the React app runs at `http://localhost:5173`.

## Before you start

The migrations for `admins`, `stores`, `users`, `employees`, `categories`, `products`, `product_details`, `transactions` and `transaction_details` were edited, and new ones add `employee_shifts`, `employee_permissions` and `attendances`, so the database has to be rebuilt once. **This deletes all data in your local database.**

1. Rebuild the tables and add the demo data:

   ```sh
   docker compose run --rm --entrypoint php backend artisan migrate:fresh --seed
   ```

   This starts MySQL if it isn't running and skips the backend's startup script. That script runs `migrate` on every start, which would first try to update the old tables.

2. Start everything:

   ```sh
   docker compose up -d
   ```

The seeder adds these accounts. They all use the password `secret123!`.

| Email | Account |
|---|---|
| `demo-admin@erusea.test` | Admin of "Demo Store", store code `demo-1234` |
| `demo-employee@erusea.test` | Approved employee of Demo Store, role Cashier. Works Monday to Friday, 08:00 to 16:00, has the Manage Transaction permission and two attendance records |
| `demo-applicant@erusea.test` | Registered with Demo Store's code, waiting for approval |

The seeder also adds six demo sales for Demo Store, with codes `DMO001`–`DMO006`.

Demo Store also gets an inventory without images:

| Category | Unit | Products (price, stock) |
|---|---|---|
| Bakery | piece | Croissant butter filling (45,000, 20), Brown bread 400g (37,800, 15), Ciabatta 500g (6,500, 3) |
| Beverages | bottle | Aqua 600Ml (5,000, 48), Susu ultra 1L (27,800, 0) |
| Noodles | pack | Indomie Goreng (3,000, 30), Mie Sedaap Goreng (3,500, 5) |

The demo employee doesn't have Manage Inventory, so they can see this inventory but not change it. Grant it in Employee Management to try changing it as an employee.

## Setting up image uploads (ImageKit)

Category and product images are uploaded to ImageKit by the backend, which saves the image's URL in the database. Until a private key is set, everything else works, and saving with an image answers 503 "Image uploads aren't set up yet. Add the ImageKit private key to backend/.env."

1. In the ImageKit dashboard, open **Developer options → API keys** and copy the **private key**. It starts with `private_`.
2. Add it to `backend/.env` (not `.env.example`, which is committed):

   ```sh
   IMAGEKIT_PRIVATE_KEY=private_xxxxxxxxxxxxxxxxxxxx
   ```

3. Restart the backend so it reads the new value: `docker compose restart backend`. This runs the startup script, which runs `migrate`; that is safe once the database has been rebuilt.

Notes:

- **Folders:** images go into `/Erusea/Categories` and `/Erusea/Products` in your media library. To use another top folder, set `IMAGEKIT_FOLDER` (default `/Erusea`); the `Categories` and `Products` subfolders are used inside it.
- **File names:** a file is named after its store and item, such as `store-1-croissant.webp`, and ImageKit adds a random suffix so uploads never replace each other.
- **Only the private key is needed:** ImageKit's upload reply contains the image's full URL, so no URL endpoint or public key is configured.
- **Keep the key secret:** it gives full access to your media library. It never leaves the backend, and the tests never use it. Every test fakes ImageKit and blocks real requests.
- **Old images are deleted:** replacing or removing an image, or deleting its category or product, deletes the old file from ImageKit after the change is saved. A file that can't be deleted is written to the backend log and doesn't stop the change.

## How logging in works

- **Cookie sessions:** the API uses Laravel Sanctum's cookie sessions, not tokens. Logging in sets a session cookie that later requests send back.
- **Requests must come from the frontend:** every `/api/admin/*` and `/api/user/*` request needs a `Referer` (or `Origin`) header of `http://localhost:5173` or `http://127.0.0.1:5173`. Without it there is no session, so the API answers 400.
- **CSRF token:** `POST`, `PATCH` and `DELETE` requests need the CSRF token. Call `GET /sanctum/csrf-cookie`, then send the URL-decoded value of the `XSRF-TOKEN` cookie in an `X-XSRF-TOKEN` header. A missing or expired token gets 419.
- **Admins and employees** log in separately, by email. One browser, or one Postman cookie jar, can be logged in as both at once. They share one session, so logging out either one logs out both.
- **Rate limit:** register and login allow 10 attempts per minute for each email and IP address, across the admin and employee endpoints together. After that they answer 429.

## Testing with Postman

Use the Postman desktop app, or the web app with the Postman Agent, so Postman can reach `localhost` and set the `Referer` header.

### One-time setup

1. Create a collection named **Erusea API** with three collection variables:

   | Variable | Value |
   |---|---|
   | `baseUrl` | `http://localhost:8000` |
   | `frontendUrl` | `http://localhost:5173` |
   | `xsrfToken` | leave empty |

2. In the collection's **Scripts** tab, add this **Pre-request** script. It makes every request look like it comes from the React app:

   ```js
   pm.request.headers.upsert({ key: 'Accept', value: 'application/json' });
   pm.request.headers.upsert({ key: 'Referer', value: pm.collectionVariables.get('frontendUrl') });
   pm.request.headers.upsert({ key: 'X-XSRF-TOKEN', value: pm.collectionVariables.get('xsrfToken') || '' });
   ```

3. Add this **Post-response** script. Laravel issues a new CSRF token when you log out, and this saves the latest token after every request:

   ```js
   const token = pm.cookies.get('XSRF-TOKEN');
   if (token) {
     pm.collectionVariables.set('xsrfToken', decodeURIComponent(token));
   }
   ```

4. Create every request inside this collection. For request bodies, choose **Body → raw → JSON**, except for requests that send an image (see below).

### Walkthrough

Run these in order. Replace `{id}` in a path with the ID from an earlier response.

| # | Request | Body | Expected result |
|---|---|---|---|
| 1 | `GET {{baseUrl}}/sanctum/csrf-cookie` | none | 204. Run it again whenever you get 419 |
| 2 | `POST {{baseUrl}}/api/admin/register` | `{"name": "Budi Santoso", "email": "budi@erusea.test", "password": "secret123!", "password_confirmation": "secret123!"}` | 201, logged in as admin, `store` is `null` |
| 3 | `POST {{baseUrl}}/api/admin/store` | `{"store_name": "Toko Erusea", "store_category": "Grocery", "currency": "IDR", "store_code": "erusea-123"}` | 201 with the store |
| 4 | `POST {{baseUrl}}/api/user/register` | `{"name": "Siti Aminah", "email": "siti@erusea.test", "password": "secret123!", "password_confirmation": "secret123!", "store_code": "erusea-123"}` | 201, `status` is `pending` |
| 5 | `POST {{baseUrl}}/api/user/login` | `{"email": "siti@erusea.test", "password": "secret123!"}` | 403, waiting for approval |
| 6 | `GET {{baseUrl}}/api/admin/applicants` | none | Siti's applicant `id`, name and email |
| 7 | `POST {{baseUrl}}/api/admin/applicants/{id}/approve` | none | 200. `data.id` is Siti's **employee** ID, which differs from her applicant ID |
| 8 | `PATCH {{baseUrl}}/api/admin/employees/{id}` | `{"role": "Cashier", "phone_num": "+62 812-3456-789"}` | 200 with the role and phone number |
| 9 | Request 5 again | same as 5 | 200 with Siti's role, phone number and store |
| 10 | `GET {{baseUrl}}/api/admin/employees` | none | Siti is listed with `status` `Active`. Her `attendance` has today's check-in from request 9 |
| 11 | `PATCH {{baseUrl}}/api/admin/employees/{id}` | `{"shifts": [{"day": "Monday", "start_time": "08:00", "end_time": "16:00"}], "permissions": ["Manage Transaction"]}` | 200. Siti works only on Mondays and has one permission |

To see errors, try these:

- **Request 2 again:** 422, "This email is already registered".
- **Request 3 again:** 409, because the admin already has a store.
- **Request 4 with `"store_code": "wrong-123"`:** 422, "No store uses this code".
- **Request 8 with `{}`:** 422, "Send a role, phone number, shifts or permissions".
- **Request 11 with `"end_time": "07:00"`:** 422, "End time must be after start time".

### Inventory walkthrough

Continue as the admin from the walkthrough above, or log in as `demo-admin@erusea.test`.

Requests that send an image use **Body → form-data**: add each field as a **Text** row, and the image as a **File** row named `image`. In form data, send `remove_image` as `1` or `0`, not `true`.

| # | Request | Body | Expected result |
|---|---|---|---|
| 12 | `POST {{baseUrl}}/api/admin/categories` | JSON `{"category_name": "Bakery", "unit": "piece"}` | 201 with the category, `img_url` is `null` |
| 13 | `POST {{baseUrl}}/api/admin/categories` | form-data: `category_name` = `Dairy`, `unit` = `bottle`, `image` = a JPG, PNG or WebP file up to 2 MB | 201 with an `img_url` on `ik.imagekit.io`. Without a private key: 503 and nothing saved |
| 14 | `POST {{baseUrl}}/api/admin/products` | JSON `{"id_cat": <Bakery's id>, "product_name": "Croissant", "price": 45000, "stock": 20, "measurement_unit": "piece"}` | 201 with the product, its price, stock and unit |
| 15 | `POST {{baseUrl}}/api/admin/products/{id}` | form-data: `_method` = `PATCH`, `stock` = `3`, `image` = a file | 200. The product has the new image and stock. Without a file, a JSON `PATCH` works too |
| 16 | `GET {{baseUrl}}/api/user/products` as Siti (request 9) | none | 200, the same products the admin sees |
| 17 | `PATCH {{baseUrl}}/api/user/products/{id}` as Siti | JSON `{"stock": 0}` | 403, "You don't have permission to manage inventory." Grant her Manage Inventory with request 11 and it works |
| 18 | `DELETE {{baseUrl}}/api/admin/categories/{Bakery's id}` | none | 200. Bakery, its products and their images are deleted |

To see errors, try these:

- **Request 12 again, or with `"BAKERY"`:** 422, "Category already exists".
- **Request 14 with `"price": 0`:** 422, "Please enter a valid price".
- **Request 13 with a file over 2 MB:** 422, "Image must be 2 MB or smaller". Nothing is uploaded.
- **Request 18 again:** 404, "No category with this ID in your store."

## Responses

| Result | Shape |
|---|---|
| Success | `{"message": "...", "data": ...}`. `data` is `null` when there is nothing to return |
| Validation error (422) | `{"message": "...", "errors": {"field": ["one message"]}}`. Each field reports only its first broken rule |
| Other errors | `{"message": "..."}` |

| Status | Meaning |
|---|---|
| 200 | Done |
| 201 | Created |
| 204 | Done, no body (`/sanctum/csrf-cookie`) |
| 400 | No `Referer` or `Origin` header from the frontend, so no login session is possible |
| 401 | Not logged in, or logged in as the wrong kind of account |
| 403 | The employee account is still waiting for the admin's approval, or the employee doesn't have the permission the request needs |
| 404 | No such applicant, employee, category, product or transaction in your store |
| 409 | The admin already has a store, or hasn't created one yet |
| 419 | The CSRF token is missing or expired. Call `/sanctum/csrf-cookie` again |
| 422 | Validation failed, or the email or password is wrong |
| 429 | Too many register or login attempts. Wait a minute |
| 502 | ImageKit couldn't be reached or refused the upload, so nothing was saved. Try again |
| 503 | Image uploads aren't set up, because `IMAGEKIT_PRIVATE_KEY` is empty. Nothing was saved |

Passwords, remember tokens and ImageKit file IDs are never returned.

## Endpoints

### Session

| Method | Path | Success | Notes |
|---|---|---|---|
| GET | `/sanctum/csrf-cookie` | 204 | Sets the `XSRF-TOKEN` cookie |
| GET | `/api/health` | 200 | Backend and database status, used by the Docker healthcheck |

### Admin (`/api/admin`)

| Method | Path | Needs | Body | Success |
|---|---|---|---|---|
| POST | `/register` | nothing | `name`, `email`, `password`, `password_confirmation` | 201, logs the admin in |
| POST | `/login` | nothing | `email`, `password`, `remember` (optional, true or false) | 200 |
| POST | `/logout` | admin login | none | 200 |
| GET | `/me` | admin login | none | 200 |
| POST | `/store` | admin login, no store yet | `store_name`, `store_category`, `currency`, `store_code` | 201, or 409 if the admin already has a store |
| GET | `/applicants` | admin login and a store | none | 200, oldest registration first |
| POST | `/applicants/{id}/approve` | admin login and a store | none | 200, returns the new employee |
| POST | `/applicants/{id}/decline` | admin login and a store | none | 200, deletes the registration so the email can register again |
| GET | `/employees` | admin login and a store | none | 200, in the order they joined |
| PATCH | `/employees/{id}` | admin login and a store | Any of `role`, `phone_num`, `shifts`, `permissions` | 200, returns the updated employee |

Endpoints that need a store answer 409 until the admin creates one. Applicant and employee IDs from another store answer 404.

### Employee (`/api/user`)

| Method | Path | Needs | Body | Success |
|---|---|---|---|---|
| POST | `/register` | nothing | `name`, `email`, `password`, `password_confirmation`, `store_code` | 201. The account stays pending and isn't logged in |
| POST | `/login` | nothing | `email`, `password`, `remember` (optional) | 200, or 403 while the account is pending |
| POST | `/logout` | employee login | none | 200. Records today's check-out. The employee shows as Inactive straight away |
| GET | `/me` | employee login | none | 200 |

A wrong password gets the same 422 message as an unknown email. Only the right password reveals that an account is pending.

### Inventory (under both `/api/admin` and `/api/user`)

Admins and employees use the same paths under their own prefix, for example `/api/admin/products` and `/api/user/products`. Each always works on the logged-in account's own store.

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/categories` | none | 200, by name |
| POST | `/categories` | `category_name`, `unit`, `desc` (optional), `image` (optional file) | 201 |
| PATCH | `/categories/{id}` | Any of `category_name`, `unit`, `desc`, `image`, `remove_image` | 200 |
| DELETE | `/categories/{id}` | none | 200. Also deletes its products |
| GET | `/products` | none | 200, by name, every category |
| POST | `/products` | `id_cat`, `product_name`, `price`, `measurement_unit`, and optionally `stock` (default 0), `desc`, `image` | 201 |
| PATCH | `/products/{id}` | Any of the same fields, plus `remove_image` | 200 |
| DELETE | `/products/{id}` | none | 200 |

- **Who can do it:** reading needs an admin with a store, or an approved employee. Adding, editing and deleting needs an admin, or an employee with the Manage Inventory permission. Other employees get 403 "You don't have permission to manage inventory."
- **Images:** a request with an `image` file must be `multipart/form-data`. An edit with a file is sent as `POST` with a `_method=PATCH` field, because PHP only reads uploaded files from `POST` requests. Without a file, JSON works for every request.
- **Changing images:** `image` replaces the current image, and `remove_image` (`true`, or `1` in form data) clears it. Leaving both out keeps it. The image is uploaded before anything is saved; if the save then fails, the new file is deleted again.
- **Edits:** a field you don't send stays as it is. An empty `desc` clears the description.
- **Other stores:** a category or product ID from another store answers 404.
- **Deleting a product keeps its sales:** `transaction_details.id_pro_detail` is set to null, and each line keeps its saved name, unit and prices. Its `img_url` becomes null.

### Transactions (under both `/api/admin` and `/api/user`)

Admins and employees use the same paths under their own prefix, for example `/api/admin/transactions` and `/api/user/transactions`. Each always works on the logged-in account's own store.

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/transactions` | admin with a store, any approved employee | `?search=&method=cash\|debit&range=day\|week\|month&page=`. 6 per page, newest first. Response has `data` and `meta` (`current_page`, `last_page`, `per_page`, `total`) |
| GET | `/transactions/summary` | same | `{today_total, today_count, recent}`; `recent` contains the 5 newest sales |
| GET | `/transactions/{code}` | same | One sale with `items`. 404 for a sale from another store |
| POST | `/api/user/transactions` | approved employees only | `transaction_code` (3 capital letters + 3 digits), `payment_method` (`cash` or `debit`), `items` (`[{id_product, quantity}]`), `total`. 201 with the sale. 422 "Only N left of X" for short stock; 409 "Prices have changed..." with the server `total`; 409 "This order code is already used." with `code_taken: true` |
| DELETE | `/transactions/{code}` | admins, and employees with Manage Transaction | Removes the sale and its lines. Stock is not restored |

- **Prices and totals:** the server recomputes prices, subtotal, PPN 11% and total from the database.
- **Date filters:** `day`, `week` and `month` use `ATTENDANCE_TIMEZONE`. Weeks start on Monday.
- **Transaction:** `{code, transaction_date, payment_method, cashier_name, subtotal, tax, total, items?[{name, unit, unit_price, quantity, subtotal, img_url}]}`.

### Data shapes

- **Admin** (`/api/admin/register`, `/login`, `/me`): `{"id", "name", "email", "store"}`. `store` is `null` until the admin creates it.
- **Store:** `{"id", "store_name", "store_code", "store_category", "currency"}`.
- **Employee's own account** (`/api/user/register`, `/login`, `/me`): `{"id", "name", "email", "status", "role", "phone_num", "permissions", "store"}`.
  - `status` is `pending` or `approved`.
  - `role` and `phone_num` are `null` until the admin sets them.
  - `permissions` lists what the admin has allowed, for example `["Manage Inventory"]`. It is `[]` while the account is pending.
- **Category:** `{"id", "category_name", "unit", "desc", "img_url"}`. `desc` and `img_url` are `null` when empty.
- **Product:** `{"id", "id_cat", "product_name", "desc", "img_url", "price", "stock", "measurement_unit"}`.
  - `id_cat` is the product's category.
  - `price` is a number, such as `45000` or `12500.5`. The database keeps it with exactly two decimals.
  - `price`, `stock` and `measurement_unit` are stored in the product's one `product_details` row.
- **Image URLs** are ImageKit URLs, such as `https://ik.imagekit.io/<your_id>/Erusea/Products/store-1-croissant_Ab12Cd.webp`. Add `?tr=w-200,h-132` to get a resized copy; the React app does this for every thumbnail.
- **Applicant:** `{"id", "name", "email", "applied_at"}`.
- **Employee, as the admin sees them:** `{"id", "name", "email", "role", "phone_num", "status", "joined_at", "shifts", "permissions", "attendance"}`.
  - `id` is the employee ID used by `PATCH /employees/{id}`.
  - `name` and `email` are read from the employee's account.
  - `status` is `Active` if the employee made a request in the last 5 minutes, otherwise `Inactive`.
  - `joined_at` is when the admin approved them.
  - `shifts` lists the working days, Monday first: `[{"day": "Monday", "start_time": "08:00", "end_time": "16:00"}]`. A day that isn't listed is a day off, so a new employee has `[]`.
  - `permissions` lists the granted permissions in the overlay's order, for example `["Manage Transaction"]`.
  - `attendance` covers the last 30 days, newest first: `[{"date": "2026-12-04", "check_in": "08:05", "check_out": "16:02", "status": "late"}]`. `check_in` and `check_out` are `null` when missing, and `status` is `present`, `late` or `absent`.

Dates use the ISO 8601 format in UTC, for example `2026-12-01T09:30:00.000000Z`. Shift times and attendance dates and times are local times in the attendance time zone (see below), written as `HH:MM` and `YYYY-MM-DD`.

### How attendance is recorded

- **Check-in:** the employee's first request of the day records it. That covers logging in and opening the app with a remembered login. Later requests that day change nothing.
- **Late or Present:** a check-in after that weekday's shift start is `late`. Any other check-in is `present`, including one on a day off.
- **Check-out:** logging out records it on today's record. Logging out again later that day moves it to the later time.
- **Absent:** absent days aren't stored. They are worked out each time the employee is read: a past working day in the last 30 days with no check-in. Today is never absent, and counting starts the day after that day was added to the schedule, so changing a schedule doesn't create absences in the past.
- **Current schedule:** late and absent are judged against the schedule as it is now. Changing a day's times doesn't change records that already exist.
- **Time zone:** days and times use `ATTENDANCE_TIMEZONE` from `.env`, `Asia/Jakarta` if it isn't set. The rest of the app stays in UTC.

## Validation rules

The rules and messages match the React forms. Spaces at the start and end of text fields are removed before checking, except in passwords.

| Field | Used by | Rule | Message when broken |
|---|---|---|---|
| `name` | both registrations | Required. Letters and spaces only. Up to 255 characters | "Name is required", "Name must consist of characters only" |
| `email` | both registrations | Required. A valid address with a dot in the domain. Up to 255 characters. Not already used by an account of the same kind. Saved in lowercase | "Email is required", "Please enter a valid email address", "This email is already registered" |
| `password` | both registrations | Required. 8 to 72 characters, with a number and a special character (see below) | "Password is required", "Password must be 8 characters long and must contain a number and a special character" |
| `password_confirmation` | both registrations | Required. Same as `password` | "Please confirm your password", "Passwords do not match" |
| `store_code` | employee registration | Required. Must belong to a store | "Verification code is required", "No store uses this code" |
| `email`, `password` | both logins | Required. A wrong email or password is rejected | "Email is required", "Password is required", "The email or password is incorrect" |
| `store_name` | store creation | Required. Any characters. Up to 255 | "Store name is required" |
| `store_category` | store creation | One of: Grocery, Beverages, Food, Hardware, Electronics, Bakery, Pharmacy, Clothing, Stationery, Other | "Please select a store category" |
| `currency` | store creation | `USD` or `IDR` | "Please select a currency" |
| `store_code` | store creation | Required. 8 to 255 characters, with a letter, a number and a special character (a space doesn't count). Not used by another store | "Store code is required", "Store code must be at least 8 characters and contain a letter, a number and a special character", "This store code is already taken" |
| `role` | employee update | `Cashier`, `Stock Keeper` or `Manager`, written exactly like that. Can be changed, not cleared | "Role must be one of: Cashier, Stock Keeper, Manager" |
| `phone_num` | employee update | Digits, single spaces and single dashes, with an optional `+` at the start. Up to 20 characters. `null` clears it | "Phone number may only contain digits, spaces and dashes, with an optional + at the start" |
| `shifts` | employee update | A list. It replaces the whole schedule, so every day not in it becomes a day off. `[]` makes every day a day off | "Shifts must be a list of working days" |
| `shifts.*.day` | employee update | Required. `Monday` to `Sunday`, written exactly like that. Each day at most once | "Each shift needs a day", "Day must be one of: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday", "Each day can only have one shift" |
| `shifts.*.start_time`, `shifts.*.end_time` | employee update | Required. `HH:MM` on a 24-hour clock. The end must be after the start, so a shift can't run past midnight | "Enter both times as HH:MM (24-hour)", "End time must be after start time" |
| `permissions` | employee update | A list. It replaces all granted permissions. `[]` removes them all | "Permissions must be a list" |
| `permissions.*` | employee update | `Manage Transaction` or `Manage Inventory`, written exactly like that. Each at most once | "Permission must be one of: Manage Transaction, Manage Inventory", "Each permission can only be granted once" |
| `role`, `phone_num`, `shifts` or `permissions` | employee update | At least one of the four. A field you don't send stays as it is | "Send a role, phone number, shifts or permissions" |
| `category_name` | category add and edit | Required when adding. Up to 255 characters. Not used by another category of the store, in any letter case | "Category name is required", "Category already exists" |
| `unit` | category add and edit | Required when adding. Up to 50 characters | "Unit is required", "Unit must not be longer than 50 characters" |
| `id_cat` | product add and edit | Required when adding. A category of the same store | "Please select a category" |
| `product_name` | product add and edit | Required when adding. Up to 255 characters | "Product name is required" |
| `price` | product add and edit | Required when adding. A number above 0, with at most 2 decimals, below 10,000,000,000,000 | "Please enter a valid price" |
| `stock` | product add and edit | A whole number from 0 to 2,147,483,647. 0 when not sent while adding | "Stock must be a whole number of 0 or more" |
| `measurement_unit` | product add and edit | Required when adding. Up to 50 characters | "Unit is required" |
| `desc` | category and product | Optional. Up to 1000 characters. Empty clears it | "Description must not be longer than 1000 characters" |
| `image` | category and product | Optional. A JPG, PNG or WebP file, up to 2 MB and 4000 × 4000 pixels | "Image must be a JPG, PNG or WebP file", "Image must be 2 MB or smaller", "Image must be at most 4000 × 4000 pixels" |
| `remove_image` | category and product edit | Optional. `true` or `false` (`1` or `0` in form data) | "remove_image must be true or false" |

Passwords accept these special characters, the same set as the React form: ``!@#$%^&*()_+-=[]{};':"\|,.<>/?``

The same email may hold one admin account and one employee account. In MySQL, store codes match without regard to letter case, so `Erusea-123` and `erusea-123` are the same code.

## Notes for connecting the React app

- **Field names:** the login forms must send `email`; the current Name field on the login page has to become Email. Registration must send `password_confirmation`, and employee registration must send the store code as `store_code`. Login can send `remember`.
- **Use relative URLs:** call relative `/api/...` URLs, so the Vite dev server's proxy in `frontend/vite.config.ts` forwards them to the backend. The browser then treats them as same-origin requests, which Laravel 13 accepts without the `X-XSRF-TOKEN` header. The proxy only forwards `/api`, so also add `/sanctum` if the app calls `/sanctum/csrf-cookie`.
- **Store creation:** the store code step should send the whole form. On 422, show each field's message under that field. On 409, the store already exists, so continue to the dashboard.
- **Inventory:** `frontend/src/lib/api.ts` picks `/api/admin` or `/api/user` from the role saved at login, and sends every add and edit as form data so an image can go along. `frontend/src/context/InventoryContext.tsx` loads the inventory once and updates it from each response.
- **Images in the app:** the overlays reject files over 2 MB as soon as they're picked, then shrink the image in the browser (longest side 1200 px, WebP) before uploading. Pages show images through `frontend/src/components/InventoryImage.tsx`, which asks ImageKit for the displayed size, loads lazily and shows a skeleton until the image arrives.