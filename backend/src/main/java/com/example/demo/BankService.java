package com.example.demo;

import java.math.BigDecimal;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.LongBinaryOperator;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

@Service
public class BankService {

    private static final Pattern DECIMAL_AMOUNT = Pattern.compile("[0-9]+(?:\\.[0-9]{1,2})?");

    private final ConcurrentHashMap<UUID, AccountState> accounts = new ConcurrentHashMap<>();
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
            AccountState first = accountOrder < 0 ? source : destination;
            AccountState second = accountOrder < 0 ? destination : source;
            synchronized (first) {
                synchronized (second) {
                    long sourceBalance = subtractAvailableBalance(source.balanceInCents, cents);
                    long destinationBalance = Math.addExact(destination.balanceInCents, cents);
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

    static final class InsufficientFundsException extends RuntimeException {

        InsufficientFundsException() {
            super("Insufficient funds");
        }
    }

    public record Account(UUID id, String name, String balance) {}

    public record Transfer(Account source, Account destination) {}

    private static final class AccountState {

        private final UUID id;
        private final String name;
        private long balanceInCents = 0;

        private AccountState(UUID id, String name) {
            this.id = id;
            this.name = name;
        }

        private Account snapshot() {
            return new Account(id, name, BigDecimal.valueOf(balanceInCents, 2).toPlainString());
        }
    }
}
