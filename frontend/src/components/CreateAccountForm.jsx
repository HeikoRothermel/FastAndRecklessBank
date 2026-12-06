export default function CreateAccountForm({
  onSubmit,
  onCancel,
  pending,
  error,
  name,
  onNameChange,
}) {
  return (
    <section className="panel" aria-labelledby="create-heading">
      <div className="panel-heading">
        <h2 id="create-heading">Konto anlegen</h2>
      </div>
      <form className="panel-body form-stack" onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="account-name">Kontoname</label>
          <input
            id="account-name"
            autoFocus
            required
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            disabled={pending}
          />
        </div>
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button
            type="button"
            className="secondary"
            disabled={pending}
            onClick={onCancel}
          >
            Abbrechen
          </button>
          <button type="submit" className="primary" disabled={pending}>
            {pending ? "Wird angelegt…" : "Konto erstellen"}
          </button>
        </div>
      </form>
    </section>
  );
}
