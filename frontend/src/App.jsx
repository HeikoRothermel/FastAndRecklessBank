import { useEffect, useState } from "react";
import "./styles.css";

export default function App() {
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState("");
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);
  const [listError, setListError] = useState("");
  const [selection, setSelection] = useState(null);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [movementError, setMovementError] = useState("");
  const [pendingMovement, setPendingMovement] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState("");
  const [historyRevision, setHistoryRevision] = useState(0);
  const selectedAccountId = selectedAccount?.id;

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

      const createdAccount = await response.json();
      setAccount(createdAccount);
      setAccounts((current) =>
        current.some(({ id }) => id === createdAccount.id)
          ? current
          : [...current, createdAccount],
      );
      form.reset();
    } catch {
      setAccountError("Konto konnte nicht erstellt werden.");
    } finally {
      setIsCreatingAccount(false);
    }
  }

  async function moveMoney(event, requestedMovement) {
    event.preventDefault();
    const form = event.currentTarget;
    const movement =
      requestedMovement ?? (event.nativeEvent.submitter?.value || "deposits");
    const formData = new FormData(form);
    const amount = formData.get("amount").trim().replace(",", ".");
    const isTransfer = movement === "transfers";
    const request = isTransfer
      ? { amount, destinationId: formData.get("destinationId") }
      : { amount };
    setMovementError("");
    setPendingMovement(movement);

    try {
      const response = await fetch(
        `/api/accounts/${selectedAccount.id}/${movement}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        },
      );
      if (response.status === 400) {
        setMovementError(
          "Der Betrag muss positiv, centgenau und im zulässigen Bereich sein.",
        );
        return;
      }
      if (response.status === 409) {
        setMovementError(
          isTransfer
            ? "Das verfügbare Guthaben reicht für diese Überweisung nicht aus."
            : "Das verfügbare Guthaben reicht für diese Auszahlung nicht aus.",
        );
        return;
      }
      if (response.status === 404) {
        setMovementError(
          isTransfer
            ? "Das Quell- oder Zielkonto wurde nicht gefunden."
            : "Das ausgewählte Konto wurde nicht gefunden.",
        );
        return;
      }
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const result = await response.json();
      const updatedAccount = isTransfer ? result.source : result;
      const updatedAccounts = isTransfer
        ? [result.source, result.destination]
        : [updatedAccount];
      setSelectedAccount(updatedAccount);
      setAccounts((current) =>
        current.map(
          (account) =>
            updatedAccounts.find(({ id }) => id === account.id) ?? account,
        ),
      );
      if (isTransfer) {
        setHistory(null);
        setHistoryError("");
        setHistoryRevision((revision) => revision + 1);
      }
      form.reset();
    } catch {
      setMovementError(
        "Die Buchung konnte nicht bestätigt werden. Prüfe den Saldo vor einem erneuten Versuch.",
      );
    } finally {
      setPendingMovement(null);
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadAccounts() {
      try {
        const response = await fetch("/api/accounts", {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const loadedAccounts = await response.json();
        if (!controller.signal.aborted) {
          setAccounts((current) => {
            const accountsById = new Map(
              loadedAccounts.map((account) => [account.id, account]),
            );
            for (const account of current) {
              accountsById.set(account.id, account);
            }
            return [...accountsById.values()];
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setListError("Konten konnten nicht geladen werden.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingAccounts(false);
        }
      }
    }

    loadAccounts();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selection) {
      return;
    }

    const controller = new AbortController();

    async function loadDetails() {
      try {
        const response = await fetch(`/api/accounts/${selection.id}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const details = await response.json();
        if (!controller.signal.aborted) {
          setSelectedAccount(details);
          setAccounts((current) =>
            current.map((account) =>
              account.id === details.id ? details : account,
            ),
          );
        }
      } catch {
        if (!controller.signal.aborted) {
          setDetailError("Kontodetails konnten nicht geladen werden.");
        }
      }
    }

    loadDetails();
    return () => controller.abort();
  }, [selection]);

  useEffect(() => {
    if (!selectedAccountId) {
      return;
    }

    const controller = new AbortController();

    async function loadHistory() {
      try {
        const response = await fetch(
          `/api/accounts/${selectedAccountId}/transfers`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const outgoingTransfers = await response.json();
        if (!controller.signal.aborted) {
          setHistory(outgoingTransfers);
        }
      } catch {
        if (!controller.signal.aborted) {
          setHistoryError("Überweisungsverlauf konnte nicht geladen werden.");
        }
      }
    }

    loadHistory();
    return () => controller.abort();
  }, [selectedAccountId, historyRevision]);

  const transferDestinations = accounts.filter(
    ({ id }) => id !== selectedAccount?.id,
  );

  return (
    <main className="card">
      <h1>Fast &amp; Reckless Bank</h1>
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
      <section aria-labelledby="accounts-heading">
        <h2 id="accounts-heading">Konten</h2>
        {isLoadingAccounts && <p role="status">Konten werden geladen…</p>}
        {listError && <p role="alert">{listError}</p>}
        {!isLoadingAccounts && !listError && accounts.length === 0 && (
          <p>Es sind keine Konten vorhanden.</p>
        )}
        {accounts.length > 0 && (
          <ul>
            {accounts.map(({ id, name, balance }) => (
              <li key={id}>
                <button
                  type="button"
                  disabled={pendingMovement !== null}
                  aria-pressed={id === selection?.id}
                  onClick={() => {
                    setSelectedAccount(null);
                    setDetailError("");
                    setMovementError("");
                    setHistory(null);
                    setHistoryError("");
                    setSelection({ id });
                  }}
                >
                  {name} ({id})
                </button>{" "}
                {balance.replace(".", ",")} €
              </li>
            ))}
          </ul>
        )}
        {selection && (
          <section aria-labelledby="details-heading">
            <h3 id="details-heading">Kontodetails</h3>
            {detailError && <p role="alert">{detailError}</p>}
            {!selectedAccount && !detailError && (
              <p role="status">Kontodetails werden geladen…</p>
            )}
            {selectedAccount && (
              <>
                <dl>
                  <dt>Kontoname</dt>
                  <dd>{selectedAccount.name}</dd>
                  <dt>Konto-ID</dt>
                  <dd>{selectedAccount.id}</dd>
                  <dt>Aktueller Saldo</dt>
                  <dd>{selectedAccount.balance.replace(".", ",")} €</dd>
                </dl>
                <form onSubmit={moveMoney}>
                  <label htmlFor="movement-amount">Betrag (€)</label>{" "}
                  <input
                    id="movement-amount"
                    name="amount"
                    inputMode="decimal"
                    required
                    disabled={pendingMovement !== null}
                  />{" "}
                  <button
                    type="submit"
                    value="deposits"
                    disabled={pendingMovement !== null}
                  >
                    {pendingMovement === "deposits"
                      ? "Einzahlung läuft…"
                      : "Einzahlen"}
                  </button>{" "}
                  <button
                    type="submit"
                    value="withdrawals"
                    disabled={pendingMovement !== null}
                  >
                    {pendingMovement === "withdrawals"
                      ? "Auszahlung läuft…"
                      : "Auszahlen"}
                  </button>
                </form>
                {transferDestinations.length > 0 && (
                  <form onSubmit={(event) => moveMoney(event, "transfers")}>
                    <h4>Überweisung</h4>
                    <label htmlFor="transfer-destination">Zielkonto</label>{" "}
                    <select
                      id="transfer-destination"
                      name="destinationId"
                      defaultValue=""
                      required
                      disabled={pendingMovement !== null}
                    >
                      <option value="" disabled>
                        Konto auswählen
                      </option>
                      {transferDestinations.map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name} ({id})
                        </option>
                      ))}
                    </select>{" "}
                    <label htmlFor="transfer-amount">
                      Überweisungsbetrag (€)
                    </label>{" "}
                    <input
                      id="transfer-amount"
                      name="amount"
                      inputMode="decimal"
                      required
                      disabled={pendingMovement !== null}
                    />{" "}
                    <button type="submit" disabled={pendingMovement !== null}>
                      {pendingMovement === "transfers"
                        ? "Überweisung läuft…"
                        : "Überweisen"}
                    </button>
                  </form>
                )}
                {movementError && (
                  <p className="error" role="alert">
                    {movementError}
                  </p>
                )}
                <section aria-labelledby="outgoing-transfers-heading">
                  <h4 id="outgoing-transfers-heading">
                    Ausgehende Überweisungen
                  </h4>
                  {historyError && <p role="alert">{historyError}</p>}
                  {!history && !historyError && (
                    <p role="status">Überweisungsverlauf wird geladen…</p>
                  )}
                  {history?.length === 0 && (
                    <p>Keine ausgehenden Überweisungen.</p>
                  )}
                  {history?.length > 0 && (
                    <ol>
                      {history.map(
                        ({ destinationId, amount, bookedAt }, index) => (
                          <li key={`${bookedAt}-${index}`}>
                            {amount.replace(".", ",")} € an {destinationId}{" "}
                            <time dateTime={bookedAt}>
                              {new Date(bookedAt).toLocaleString("de-DE")}
                            </time>
                          </li>
                        ),
                      )}
                    </ol>
                  )}
                </section>
              </>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
