import { shortId } from "../formatting.js";

export default function AccountPicker({
  id,
  label,
  accounts,
  value,
  onChange,
  disabled,
  placeholder,
}) {
  const supportsStyledOptions =
    globalThis.CSS?.supports("appearance", "base-select") &&
    globalThis.CSS.supports("selector(::picker(select))");

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        className="account-picker"
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required
      >
        {supportsStyledOptions && (
          <button type="button">
            <selectedcontent />
          </button>
        )}
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {accounts.map((account) => (
          <option value={account.id} key={account.id}>
            {supportsStyledOptions ? (
              <span className="account-option-text">
                {account.name}
                <span className="account-option-id">
                  {" "}
                  · {shortId(account.id)}
                </span>
              </span>
            ) : (
              `${account.name} · ${shortId(account.id)}`
            )}
          </option>
        ))}
      </select>
    </div>
  );
}
