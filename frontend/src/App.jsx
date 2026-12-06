import { useEffect, useState } from "react";
import "./styles.css";

export default function App() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState("");
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);

  async function createAccount() {
    setIsCreatingAccount(true);
    setAccountError("");

    try {
      const response = await fetch("/api/accounts", { method: "POST" });
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      setAccount(await response.json());
    } catch {
      setAccountError("Konto konnte nicht erstellt werden.");
    } finally {
      setIsCreatingAccount(false);
    }
  }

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
      <button
        type="button"
        onClick={createAccount}
        disabled={isCreatingAccount}
      >
        {isCreatingAccount ? "Konto wird erstellt…" : "Konto erstellen"}
      </button>
      {account && (
        <p role="status">
          Konto-ID: {account.id}
          <br />
          Startguthaben: {account.balance.replace(".", ",")} €
        </p>
      )}
      {accountError && (
        <p className="error" role="alert">
          {accountError}
        </p>
      )}
    </main>
  );
}
