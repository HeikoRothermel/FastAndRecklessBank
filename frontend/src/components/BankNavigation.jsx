const pages = [
  { id: "accounts", label: "Konten" },
  { id: "booking", label: "Geld bewegen" },
];

export default function BankNavigation({
  page,
  onChange,
  disabled,
  theme,
  onToggleTheme,
}) {
  const dark = theme === "dark";
  const action = dark ? "Helles Design" : "Dunkles Design";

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
      <button
        type="button"
        className="theme-toggle"
        aria-label={`${action} aktivieren`}
        title={`${action} aktivieren`}
        onClick={onToggleTheme}
      >
        <span className="theme-icon" aria-hidden="true">
          {dark ? "☀" : "☾"}
        </span>
        <span className="theme-toggle-label">{action}</span>
      </button>
    </aside>
  );
}
