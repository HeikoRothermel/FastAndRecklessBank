import { useEffect, useState } from "react";
import "./styles.css";

export default function App() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState("");
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);

  async function createAccount(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get("name").trim();
    if (!name) {
      setAccountError("Bitte gib einen Kontonamen ein.");
      return;
    }

    setIsCreatingAccount(true);
    setAccountError("");

    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      setAccount(await response.json());
      form.reset();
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
      <form onSubmit={createAccount}>
        <label htmlFor="account-name">Kontoname</label>{" "}
        <input
          id="account-name"
          name="name"
          required
          disabled={isCreatingAccount}
        />{" "}
        <button type="submit" disabled={isCreatingAccount}>
          {isCreatingAccount ? "Konto wird erstellt…" : "Konto erstellen"}
        </button>
      </form>
      {account && (
        <p role="status">
          Kontoname: {account.name}
          <br />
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
