package com.example.demo;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import org.springframework.stereotype.Service;

@Service
public class BankService {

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

    public record Account(UUID id, String name, String balance) {}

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
