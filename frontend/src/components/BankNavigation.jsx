const pages = [
  { id: "accounts", label: "Konten" },
  { id: "booking", label: "Geld bewegen" },
];

export default function BankNavigation({ page, onChange, disabled }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          F&amp;R
        </span>
        <span>
          Fast &amp; Reckless
          <br />
          Bank
        </span>
      </div>
      <nav className="primary-nav" aria-label="Hauptnavigation">
        {pages.map(({ id, label }) => (
          <button
            type="button"
            key={id}
            aria-current={page === id ? "page" : undefined}
            onClick={() => onChange(id)}
            disabled={disabled}
          >
            <span
              className={`nav-icon ${id === "accounts" ? "card-icon" : "transfer-icon"}`}
              aria-hidden="true"
            >
              {id === "booking" ? "⇄" : null}
            </span>
            {label}
          </button>
        ))}
      </nav>
    </aside>
  );
}
