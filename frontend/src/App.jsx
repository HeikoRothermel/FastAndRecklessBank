import { useEffect, useRef, useState } from "react";
import { requestJson } from "./api.js";
import { movements } from "./bookingTypes.js";
import AccountsTab from "./components/AccountsTab.jsx";
import BankNavigation from "./components/BankNavigation.jsx";
import BookingTab from "./components/BookingTab.jsx";
import { euros } from "./formatting.js";
import { useColorTheme } from "./useColorTheme.js";
import "./styles.css";

/** Coordinates shared account data, navigation, and booking state across both tabs. */
export default function App() {
  const createAccountButton = useRef(null);
  const { theme, toggleTheme } = useColorTheme();
  const [page, setPage] = useState("accounts");
  const [accounts, setAccounts] = useState([]);
  const [selection, setSelection] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [history, setHistory] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [accountNotice, setAccountNotice] = useState("");
  const [mode, setMode] = useState("deposits");
  const [destinationId, setDestinationId] = useState("");
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingNotice, setBookingNotice] = useState("");

  const selectedId =
    accounts.find(({ id }) => id === selection)?.id ?? accounts[0]?.id ?? "";

  useEffect(() => {
    const controller = new AbortController();
    requestJson(
      "/api/accounts",
      { signal: controller.signal },
      "Konten konnten nicht geladen werden.",
    )
      .then((items) => {
        if (!controller.signal.aborted) {
          setAccounts(items);
          setListLoading(false);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setListError(error.message);
          setListLoading(false);
        }
      });
    return () => controller.abort();
  }, [refreshVersion]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    const key = { id: selectedId, version: historyVersion };
    requestJson(
      `/api/accounts/${selectedId}/transfers`,
      { signal: controller.signal },
      "Überweisungsverlauf konnte nicht geladen werden.",
    )
      .then((items) => {
        if (!controller.signal.aborted) setHistory({ ...key, items });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setHistory({ ...key, error: error.message });
      });
    return () => controller.abort();
  }, [selectedId, historyVersion]);

  function selectAccount(id) {
    setSelection(id);
    setDestinationId((target) => (target === id ? "" : target));
    setBookingError("");
    setBookingNotice("");
  }

  function refresh() {
    setListLoading(true);
    setListError("");
    setRefreshVersion((version) => version + 1);
    setHistoryVersion((version) => version + 1);
  }

  async function createAccount(event) {
    event.preventDefault();
    const name = accountName.trim();
    if (!name) {
      setCreateError("Bitte gib einen Kontonamen ein.");
      return;
    }
    setCreating(true);
    setCreateError("");
    setAccountNotice("");
    try {
      const account = await requestJson(
        "/api/accounts",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        },
        "Konto konnte nicht erstellt werden.",
      );
      setAccounts((current) => [
        ...current.filter(({ id }) => id !== account.id),
        account,
      ]);
      selectAccount(account.id);
      setAccountNotice(`Konto „${account.name}“ wurde angelegt.`);
      setAccountName("");
      setShowCreate(false);
    } catch (error) {
      setCreateError(error.message);
    } finally {
      setCreating(false);
    }
  }

  async function book(event) {
    event.preventDefault();
    const isTransfer = mode === "transfers";
    const decimalAmount = amount.trim().replace(",", ".");
    if (!decimalAmount) {
      setBookingError("Bitte gib einen Betrag ein.");
      return;
    }
    setPending(true);
    setBookingError("");
    setBookingNotice("");
    try {
      const request = isTransfer
        ? { amount: decimalAmount, destinationId }
        : { amount: decimalAmount };
      const result = await requestJson(
        `/api/accounts/${selectedId}/${mode}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        },
        "Die Buchung konnte nicht bestätigt werden. Prüfe den Saldo vor einem erneuten Versuch.",
      );
      const updated = isTransfer
        ? [result.source, result.destination]
        : [result];
      setAccounts((current) =>
        current.map(
          (account) => updated.find(({ id }) => id === account.id) ?? account,
        ),
      );
      if (isTransfer) setHistoryVersion((version) => version + 1);
      const confirmation = movements.find(({ id }) => id === mode).confirmation;
      setBookingNotice(
        `${confirmation} ${updated.map((account) => `${account.name}: ${euros(account.balance)}`).join(" · ")}`,
      );
      setAmount("");
      setDestinationId("");
    } catch (error) {
      setBookingError(error.message);
    } finally {
      setPending(false);
    }
  }

  function changePage(nextPage) {
    if (!pending && !creating) setPage(nextPage);
  }

  const overview = page === "accounts";
  // Hide results for the previous account or refresh while the new history request is pending.
  const visibleHistory =
    history?.id === selectedId && history.version === historyVersion
      ? history
      : null;

  return (
    <div className="app-shell" data-theme={theme}>
      <BankNavigation
        page={page}
        onChange={changePage}
        disabled={pending || creating}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main>
        <header className="hero">
          <div className="content-width hero-content">
            <h1>{overview ? "Kontoübersicht" : "Geld bewegen"}</h1>
            {overview && (
              <button
                ref={createAccountButton}
                type="button"
                className="primary"
                aria-expanded={showCreate}
                disabled={listLoading || creating}
                onClick={() => {
                  setShowCreate(true);
                  setCreateError("");
                  setAccountNotice("");
                }}
              >
                <span className="plus" aria-hidden="true">
                  +
                </span>{" "}
                Konto anlegen
              </button>
            )}
          </div>
        </header>
        <div className="content-width main-content">
          {overview ? (
            <AccountsTab
              accounts={accounts}
              selectedId={selectedId}
              selectAccount={selectAccount}
              loading={listLoading}
              error={listError}
              refresh={refresh}
              history={visibleHistory}
              showCreate={showCreate}
              setShowCreate={setShowCreate}
              createAccount={createAccount}
              creating={creating}
              createError={createError}
              accountName={accountName}
              setAccountName={setAccountName}
              notice={accountNotice}
              dismissNotice={() => {
                setAccountNotice("");
                createAccountButton.current?.focus();
              }}
            />
          ) : (
            <BookingTab
              accounts={accounts}
              selectedId={selectedId}
              selectAccount={selectAccount}
              mode={mode}
              setMode={(id) => {
                setMode(id);
                setBookingError("");
                setBookingNotice("");
              }}
              destinationId={destinationId}
              setDestinationId={setDestinationId}
              amount={amount}
              setAmount={setAmount}
              submit={book}
              pending={pending}
              listLoading={listLoading}
              listError={listError}
              error={bookingError}
              notice={bookingNotice}
              showAccounts={() => changePage("accounts")}
            />
          )}
        </div>
      </main>
    </div>
  );
}
