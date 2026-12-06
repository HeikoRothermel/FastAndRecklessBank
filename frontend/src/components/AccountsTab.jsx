import AccountList from "./AccountList.jsx";
import CreateAccountForm from "./CreateAccountForm.jsx";
import TransferHistory from "./TransferHistory.jsx";

export default function AccountsTab({
  accounts,
  selectedId,
  selectAccount,
  loading,
  error,
  refresh,
  history,
  showCreate,
  setShowCreate,
  createAccount,
  creating,
  createError,
  accountName,
  setAccountName,
  notice,
  dismissNotice,
}) {
  return (
    <>
      {showCreate && (
        <CreateAccountForm
          onSubmit={createAccount}
          onCancel={() => setShowCreate(false)}
          pending={creating}
          error={createError}
          name={accountName}
          onNameChange={setAccountName}
        />
      )}
      {notice && (
        <div className="feedback success dismissible-feedback">
          <p role="status">{notice}</p>
          <button
            type="button"
            className="dismiss-feedback"
            aria-label="Hinweis schließen"
            onClick={dismissNotice}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
      <AccountList
        accounts={accounts}
        loading={loading}
        error={error}
        onRefresh={refresh}
        refreshDisabled={loading || creating}
      />
      <TransferHistory
        accounts={accounts}
        selectedId={selectedId}
        onSelectAccount={selectAccount}
        loading={loading}
        history={history}
      />
    </>
  );
}
