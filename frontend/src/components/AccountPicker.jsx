export default function AccountPicker({
  id,
  label,
  accounts,
  value,
  onChange,
  disabled,
  placeholder,
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {accounts.map((account) => (
          <option value={account.id} key={account.id}>
            {account.name}
          </option>
        ))}
      </select>
    </div>
  );
}
