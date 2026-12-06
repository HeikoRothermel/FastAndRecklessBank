package com.example.demo;

/** Describes an expected banking failure independently of its HTTP response. */
public final class BankException extends RuntimeException {

    public enum Kind {
        INVALID_INPUT,
        ACCOUNT_NOT_FOUND,
        CONFLICT
    }

    private final Kind kind;

    private BankException(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public Kind kind() {
        return kind;
    }

    public static BankException invalidAccountName() {
        return new BankException(Kind.INVALID_INPUT, "Account name is required");
    }

    public static BankException sameTransferAccount() {
        return new BankException(Kind.INVALID_INPUT, "Source and destination accounts must differ");
    }

    public static BankException missingDestinationAccount() {
        return new BankException(Kind.INVALID_INPUT, "Destination account is required");
    }

    public static BankException accountNotFound() {
        return new BankException(Kind.ACCOUNT_NOT_FOUND, "Account not found");
    }

    public static BankException invalidAmountFormat() {
        return new BankException(
                Kind.INVALID_INPUT, "Expected a decimal amount with up to two fractional digits");
    }

    public static BankException nonPositiveAmount() {
        return new BankException(Kind.INVALID_INPUT, "Amount must be positive");
    }

    public static BankException amountOutOfRange() {
        return new BankException(
                Kind.INVALID_INPUT, "Amount or balance exceeds the supported range");
    }

    public static BankException insufficientFunds() {
        return new BankException(Kind.CONFLICT, "Insufficient funds");
    }

    public static BankException amountMustBeText() {
        return new BankException(Kind.INVALID_INPUT, "Amount must be a decimal string");
    }
}
