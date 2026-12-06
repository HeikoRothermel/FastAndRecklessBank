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
