# Spring Boot + React Dummy App

A small sample application with a Spring Boot API and a React frontend.
You can use the frontend to create accounts, list them, and view their details.

## Prerequisites

- JDK 17 or later
- Maven 3.9 or later
- Node.js 24.x with npm

## Run locally

Start the backend in one terminal.

```sh
cd backend
mvn spring-boot:run
```

Start the frontend in a second terminal.

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL shown by Vite in your browser. Vite proxies `/api` requests
to Spring Boot at `http://127.0.0.1:8081`.

## Troubleshooting

Open the browser developer tools and filter the Console for `[Bank API]`.
A warning indicates a network failure. An error indicates an unexpected
response or an HTTP 5xx failure. If a request ID is present, use it to find
the corresponding error in the Spring Boot terminal.
Expected booking rejections are displayed in the form.

### Enable browser debug logging

1. Open the running app and go to **DevTools → Console**.
2. Enable **Verbose** in the Console's log-level menu.
3. Run this command in the Console.

   ```js
   sessionStorage.setItem("bank-api-debug", "1")
   ```

4. Click **Aktualisieren** in the account overview and look for `[Bank API]`
   entries. Each new HTTP response logs its method, route template, status,
   and time to receive the response headers.

Debug logging is off by default. It stays enabled across reloads in the
current tab. To turn it off immediately, run this command in the same Console.

```js
sessionStorage.removeItem("bank-api-debug")
```

## Tests

```sh
cd backend
mvn test
```

```sh
cd frontend
npm ci
npm test
npm run build
```
