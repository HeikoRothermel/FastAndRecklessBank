# Spring Boot + React Dummy App

Eine kleine Beispielanwendung mit einer Spring-Boot-API und einem React-Frontend.
Das Frontend ruft `GET /api/hello` auf und zeigt die Antwort der API an.

## Voraussetzungen

- JDK 17 oder neuer
- Maven 3.9 oder neuer
- Node.js 24.x mit npm

## Lokal starten

In einem Terminal das Backend starten:

```sh
cd backend
mvn spring-boot:run
```

In einem zweiten Terminal das Frontend starten:

```sh
cd frontend
npm ci
npm run dev
```

Die von Vite angezeigte lokale URL im Browser öffnen. Vite leitet `/api` an
Spring Boot unter `http://127.0.0.1:8081` weiter.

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
