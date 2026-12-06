import { useEffect, useState } from "react";
import "./styles.css";

export default function App() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadGreeting() {
      try {
        const response = await fetch("/api/hello", {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const data = await response.json();
        if (!controller.signal.aborted) {
          setMessage(data.message);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError(
            "Backend nicht erreichbar. Läuft Spring Boot auf Port 8081?",
          );
        }
      }
    }

    loadGreeting();
    return () => controller.abort();
  }, []);

  return (
    <main className="card">
      <p className="eyebrow">Beispielanwendung</p>
      <h1>Spring Boot + React</h1>
      <p>
        Die React-Oberfläche fragt eine Nachricht bei der Spring-Boot-API ab.
      </p>
      {message && (
        <p className="message" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!message && !error && <p role="status">Backend wird abgefragt…</p>}
    </main>
  );
}
