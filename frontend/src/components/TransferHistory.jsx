import AccountPicker from "./AccountPicker.jsx";
import { euros, shortId } from "../formatting.js";

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "short",
  timeStyle: "short",
});

export default function TransferHistory({
  accounts,
  selectedId,
  onSelectAccount,
  loading,
  history,
}) {
  return (
    <section
      className="panel"
      aria-labelledby="history-heading"
      aria-busy={Boolean(selectedId) && !history}
    >
      <div className="panel-heading history-heading">
        <div>
          <h2 id="history-heading">Überweisungsverlauf</h2>
          <p className="subheading">Letzte 50 ausgehende Überweisungen</p>
        </div>
        {accounts.length > 0 && (
          <AccountPicker
            id="history-account"
            label="Konto"
            accounts={accounts}
            value={selectedId}
            onChange={onSelectAccount}
          />
        )}
      </div>
      {!selectedId && !loading && (
        <p className="panel-state">
          Wähle ein Konto, um seinen Verlauf zu sehen.
        </p>
      )}
      {selectedId && !history && (
        <p role="status" className="panel-state">
          Überweisungsverlauf wird geladen…
        </p>
      )}
      {history?.error && (
        <p role="alert" className="panel-state error">
          {history.error}
        </p>
      )}
      {history?.items?.length === 0 && (
        <p className="panel-state">Keine ausgehenden Überweisungen.</p>
      )}
      {history?.items?.length > 0 && (
        <ol className="rows">
          {history.items.map(({ destinationId, amount, bookedAt }, index) => (
            <li className="data-row" key={`${bookedAt}-${index}`}>
              <div className="row-label">
                <strong title={destinationId}>
                  An{" "}
                  {accounts.find(({ id }) => id === destinationId)?.name ??
                    shortId(destinationId)}
                </strong>
                <time className="metadata" dateTime={bookedAt}>
                  {dateFormat.format(new Date(bookedAt))}
                </time>
              </div>
              <strong className="money">{euros(amount)}</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
