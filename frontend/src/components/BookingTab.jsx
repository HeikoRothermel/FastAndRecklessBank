import AccountPicker from "./AccountPicker.jsx";
import { movements } from "../bookingTypes.js";

function BookingTypePicker({ mode, onChange, disabled }) {
  return (
    <fieldset className="segmented" disabled={disabled}>
      <legend className="sr-only">Buchungsart</legend>
      {movements.map(({ id, label }) => (
        <label key={id}>
          <input
            type="radio"
            name="movement"
            value={id}
            checked={mode === id}
            onChange={() => onChange(id)}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export default function BookingTab({
  accounts,
  selectedId,
  selectAccount,
  mode,
  setMode,
  destinationId,
  setDestinationId,
  amount,
  setAmount,
  submit,
  pending,
  listLoading,
  listError,
  error,
  notice,
  showAccounts,
}) {
  const transfer = mode === "transfers";
  const destinations = accounts.filter(({ id }) => id !== selectedId);
  const targetId = destinations.some(({ id }) => id === destinationId)
    ? destinationId
    : "";
  const title = movements.find(({ id }) => id === mode).label;

  return (
    <section className="panel" aria-labelledby="booking-heading">
      <div className="panel-heading">
        <h2 id="booking-heading">Buchung</h2>
      </div>
      <form
        className="panel-body form-stack"
        onSubmit={submit}
        aria-busy={pending}
      >
        <BookingTypePicker mode={mode} onChange={setMode} disabled={pending} />
        {listError && (
          <p className="feedback error" role="alert">
            {listError}
          </p>
        )}
        {listLoading && (
          <p role="status" className="subheading">
            Konten werden geladen…
          </p>
        )}
        {!listLoading && !listError && !accounts.length && (
          <p className="subheading">
            Lege zuerst ein Konto an.{" "}
            <button
              type="button"
              className="text-button"
              onClick={showAccounts}
            >
              Zur Kontoübersicht
            </button>
          </p>
        )}
        <AccountPicker
          id="booking-account"
          label={transfer ? "Quellkonto" : "Konto"}
          accounts={accounts}
          value={selectedId}
          onChange={selectAccount}
          disabled={pending || !accounts.length}
        />
        {transfer && (
          <AccountPicker
            id="transfer-destination"
            label="Zielkonto"
            accounts={destinations}
            value={targetId}
            onChange={setDestinationId}
            disabled={pending || !destinations.length}
            placeholder={
              destinations.length
                ? "Konto auswählen"
                : "Ein weiteres Konto ist erforderlich"
            }
          />
        )}
        <div className="field">
          <label htmlFor="booking-amount">Betrag in EUR</label>
          <input
            id="booking-amount"
            inputMode="decimal"
            placeholder="0,00"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            disabled={pending}
          />
        </div>
        <button
          type="submit"
          className="primary"
          disabled={
            pending || listLoading || !selectedId || (transfer && !targetId)
          }
        >
          {pending ? "Buchung läuft…" : title}
        </button>
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="feedback success" role="status">
            {notice}
          </p>
        )}
      </form>
    </section>
  );
}
