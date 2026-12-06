# Fast & Reckless Bank

These instructions apply throughout the repository.

## Test coverage

- Ensure every backend and frontend component has automated tests that cover its expected behavior and relevant failure cases.
- Add tests for new components. When changing a component, review its existing coverage and add or update tests for changed behavior or missing cases.
- Before marking a change complete, run both test suites and verify they pass. If a check fails or cannot run, report the failed command and the reason.

## Formatting and verification

Format changed code with the project's configured formatter, then run the checks below. Keep formatting edits scoped to the files involved in the change.

| Directory | Apply formatting | Verify formatting | Run tests |
| --- | --- | --- | --- |
| `backend/` | `mvn spotless:apply` | `mvn spotless:check` | `mvn test` |
| `frontend/` | `npm run format` | `npm run format:check` | `npm test` |

Install frontend dependencies with `npm ci` when needed. For frontend changes, also run `npm run build`.

Before merging into `master`, verify that the GitHub Actions checks **Backend tests**, **Frontend tests**, and **Code format** pass.

## Backend structure

- Use `AccountController` for account creation and listing. Use
  `MoneyMovementController` for deposits, withdrawals, and transfers.
- Have both controllers handle HTTP requests and delegate business logic to
  `BankService`. Define a private `AccountState` inside the service to hold
  each account's ID, name, and mutable balance. Store accounts in a
  `HashMap<UUID, AccountState>` and return immutable snapshots to callers.
- Store and calculate balances as `long` cents. Accept decimal amounts as
  strings with up to two fractional digits and convert them exactly with
  `BigDecimal.movePointRight(2).longValueExact()`. Reject nonpositive amounts
  and values that cannot be represented in cents. Use `Math.addExact` for
  credits and format response amounts with exactly two fractional digits.

## Concurrent access

- Use one `ReentrantReadWriteLock` to protect the account map and coordinate
  account snapshots. Hold the write lock when adding a map entry or copying
  the account listing. Hold at least the read lock for every map lookup.
  Release explicit locks in `finally` blocks.
- Hold the read lock from account lookup through the end of each money
  movement. Use `synchronized` on the affected `AccountState` for deposits
  and withdrawals so operations on separate accounts can proceed concurrently.
- For transfers, reject identical source and destination accounts and acquire
  both account monitors in ascending UUID order, regardless of transfer
  direction. Check available funds and calculate the credited balance while
  holding both monitors. Update both balances only after all checks pass.
  Apply the same funds check before a withdrawal.
- Acquire the `ReentrantReadWriteLock` before any account monitor when an
  operation needs both. Copy the full account listing under the write lock
  so it reflects a single consistent state.
- Verify that concurrent operations preserve balances, opposing transfers
  complete without deadlocks, failed transfers leave both balances intact,
  and account listings never show a partially applied transfer.