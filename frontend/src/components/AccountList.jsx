import { euros, shortId } from "../formatting.js";

export default function AccountList({
  accounts,
  loading,
  error,
  onRefresh,
  refreshDisabled,
}) {
  return (
    <section
      className="panel"
      aria-labelledby="accounts-heading"
      aria-busy={loading}
    >
      <div className="panel-heading">
        <h2 id="accounts-heading">Konten</h2>
        <button
          type="button"
          className="secondary compact"
          onClick={onRefresh}
          disabled={refreshDisabled}
        >
          Aktualisieren
        </button>
      </div>
      {error && (
        <p className="panel-state error" role="alert">
          {error}
        </p>
      )}
      {loading && (
        <p className="panel-state" role="status">
          Konten werden geladen…
        </p>
      )}
      {!loading && !error && !accounts.length && (
        <p className="panel-state">
          Noch keine Konten. Lege ein Konto an, um loszulegen.
        </p>
      )}
      {accounts.length > 0 && (
        <ul className="rows">
          {accounts.map((account) => (
            <li className="data-row" key={account.id}>
              <span className="account-mark" aria-hidden="true">
                {Array.from(account.name)[0]?.toLocaleUpperCase("de-DE")}
              </span>
              <div className="row-label">
                <strong>{account.name}</strong>
                <span className="metadata" title={account.id}>
                  {shortId(account.id)}
                </span>
              </div>
              <strong className="money">{euros(account.balance)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
