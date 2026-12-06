package com.example.demo;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.LongBinaryOperator;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/** Owns the in-memory accounts and books balance changes in whole cents. */
@Service
public class BankService {

    private static final Pattern DECIMAL_AMOUNT = Pattern.compile("[0-9]+(?:\\.[0-9]{1,2})?");
    private static final int TRANSFER_HISTORY_LIMIT = 50;

    private final ConcurrentHashMap<UUID, AccountState> accounts = new ConcurrentHashMap<>();

    // Bookings and account creation share the read lock.
    // A listing takes the write lock for a consistent snapshot across accounts.
    private final ReentrantReadWriteLock accountsLock = new ReentrantReadWriteLock();

    public Account createAccount(String name) {
        accountsLock.readLock().lock();
        try {
            AccountState account;
            Account snapshot;
            do {
                account = new AccountState(UUID.randomUUID(), name);
                snapshot = account.snapshot();
            } while (accounts.putIfAbsent(snapshot.id(), account) != null);
            return snapshot;
        } finally {
            accountsLock.readLock().unlock();
        }
    }

    public List<Account> listAccounts() {
        accountsLock.writeLock().lock();
        try {
            return accounts.values().stream().map(AccountState::snapshot).toList();
        } finally {
            accountsLock.writeLock().unlock();
        }
    }

    public Optional<Account> findAccount(UUID id) {
        AccountState account = accounts.get(id);
        if (account == null) {
            return Optional.empty();
        }
        synchronized (account) {
            return Optional.of(account.snapshot());
        }
    }

    public Account deposit(UUID id, String amount) {
        return changeBalance(id, parseAmount(amount), Math::addExact);
    }

    public Account withdraw(UUID id, String amount) {
        return changeBalance(id, parseAmount(amount), BankService::subtractAvailableBalance);
    }

    public List<OutgoingTransfer> listOutgoingTransfers(UUID id) {
        return requireAccount(id).outgoingTransfers();
    }

    public Transfer transfer(UUID sourceId, UUID destinationId, String amount) {
        if (destinationId == null) {
            throw new IllegalArgumentException("Destination account is required");
        }
        int accountOrder = sourceId.compareTo(destinationId);
        if (accountOrder == 0) {
            throw new IllegalArgumentException("Source and destination accounts must differ");
        }
        long cents = parseAmount(amount);

        accountsLock.readLock().lock();
        try {
            AccountState source = requireAccount(sourceId);
            AccountState destination = requireAccount(destinationId);
            // Opposite transfers must acquire the account monitors in the same UUID order.
            AccountState first = accountOrder < 0 ? source : destination;
            AccountState second = accountOrder < 0 ? destination : source;
            synchronized (first) {
                synchronized (second) {
                    // Finish the funds and overflow checks before changing either balance or
                    // appending history.
                    long sourceBalance = subtractAvailableBalance(source.balanceInCents, cents);
                    long destinationBalance = Math.addExact(destination.balanceInCents, cents);
                    OutgoingTransfer outgoingTransfer =
                            new OutgoingTransfer(
                                    destinationId, formatAmount(cents), Instant.now().toString());
                    source.recordOutgoingTransfer(outgoingTransfer);
                    source.balanceInCents = sourceBalance;
                    destination.balanceInCents = destinationBalance;
                    return new Transfer(source.snapshot(), destination.snapshot());
                }
            }
        } finally {
            accountsLock.readLock().unlock();
        }
    }

    private static long parseAmount(String amount) {
        if (amount == null || !DECIMAL_AMOUNT.matcher(amount).matches()) {
            throw new IllegalArgumentException(
                    "Expected a decimal amount with up to two fractional digits");
        }
        long cents = new BigDecimal(amount).movePointRight(2).longValueExact();
        if (cents <= 0) {
            throw new IllegalArgumentException("Amount must be positive");
        }
        return cents;
    }

    private Account changeBalance(UUID id, long cents, LongBinaryOperator updateBalance) {
        accountsLock.readLock().lock();
        try {
            AccountState account = requireAccount(id);
            synchronized (account) {
                account.balanceInCents = updateBalance.applyAsLong(account.balanceInCents, cents);
                return account.snapshot();
            }
        } finally {
            accountsLock.readLock().unlock();
        }
    }

    private AccountState requireAccount(UUID id) {
        AccountState account = accounts.get(id);
        if (account == null) {
            throw new NoSuchElementException("Account not found");
        }
        return account;
    }

    private static long subtractAvailableBalance(long balance, long cents) {
        if (cents > balance) {
            throw new InsufficientFundsException();
        }
        return balance - cents;
    }

    private static String formatAmount(long cents) {
        return BigDecimal.valueOf(cents, 2).toPlainString();
    }

    /** Signals a debit that exceeds the account's available balance. */
    static final class InsufficientFundsException extends RuntimeException {

        InsufficientFundsException() {
            super("Insufficient funds");
        }
    }

    /** Immutable account snapshot with a fixed-scale decimal balance for API consumers. */
    public record Account(UUID id, String name, String balance) {}

    /** Both account snapshots from the same completed transfer. */
    public record Transfer(Account source, Account destination) {}

    /** A retained source-account booking with its timestamp in ISO-8601 UTC. */
    public record OutgoingTransfer(UUID destinationId, String amount, String bookedAt) {}

    /**
     * Mutable account state. Use its monitor for bookings and individual reads. The listing lock
     * also permits a balance snapshot.
     */
    private static final class AccountState {

        private final UUID id;
        private final String name;
        private long balanceInCents = 0;
        private OutgoingTransfer[] history;
        private int historySize;
        // This is the next slot to write and the oldest slot once the buffer is full.
        private int nextSlot;

        private AccountState(UUID id, String name) {
            this.id = id;
            this.name = name;
        }

        private Account snapshot() {
            return new Account(id, name, formatAmount(balanceInCents));
        }

        // The caller holds this account's monitor.
        private void recordOutgoingTransfer(OutgoingTransfer transfer) {
            if (history == null) {
                history = new OutgoingTransfer[TRANSFER_HISTORY_LIMIT];
            }
            history[nextSlot] = transfer;
            nextSlot = (nextSlot + 1) % TRANSFER_HISTORY_LIMIT;
            historySize = Math.min(historySize + 1, TRANSFER_HISTORY_LIMIT);
        }

        private synchronized List<OutgoingTransfer> outgoingTransfers() {
            if (historySize == 0) {
                return List.of();
            }
            List<OutgoingTransfer> result = new ArrayList<>(historySize);
            for (int offset = 1; offset <= historySize; offset++) {
                int slot = (nextSlot + TRANSFER_HISTORY_LIMIT - offset) % TRANSFER_HISTORY_LIMIT;
                result.add(history[slot]);
            }
            return List.copyOf(result);
        }
    }
}
