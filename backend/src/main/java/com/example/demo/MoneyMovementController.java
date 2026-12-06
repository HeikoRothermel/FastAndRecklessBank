package com.example.demo;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Exposes bookings and outgoing history and maps known booking failures to HTTP responses. */
@RestController
public class MoneyMovementController {

    private final BankService bankService;

    public MoneyMovementController(BankService bankService) {
        this.bankService = bankService;
    }

    @PostMapping("/api/accounts/{id}/deposits")
    public BankService.Account deposit(@PathVariable UUID id, @RequestBody AmountRequest request) {
        return bankService.deposit(id, decimalAmount(request.amount()));
    }

    @PostMapping("/api/accounts/{id}/withdrawals")
    public BankService.Account withdraw(@PathVariable UUID id, @RequestBody AmountRequest request) {
        return bankService.withdraw(id, decimalAmount(request.amount()));
    }

    @PostMapping("/api/accounts/{id}/transfers")
    public BankService.Transfer transfer(
            @PathVariable UUID id, @RequestBody TransferRequest request) {
        return bankService.transfer(id, request.destinationId(), decimalAmount(request.amount()));
    }

    @GetMapping("/api/accounts/{id}/transfers")
    public List<BankService.OutgoingTransfer> listOutgoingTransfers(@PathVariable UUID id) {
        return bankService.listOutgoingTransfers(id);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ProblemDetail invalidRequest(IllegalArgumentException error) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, error.getMessage());
    }

    @ExceptionHandler(ArithmeticException.class)
    public ProblemDetail amountOutOfRange() {
        return ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST, "Amount or balance exceeds the supported range");
    }

    @ExceptionHandler(NoSuchElementException.class)
    public ProblemDetail unknownAccount(NoSuchElementException error) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, error.getMessage());
    }

    @ExceptionHandler(BankService.InsufficientFundsException.class)
    public ProblemDetail insufficientFunds(BankService.InsufficientFundsException error) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, error.getMessage());
    }

    // Requiring a JSON string avoids coercing a JSON number into a monetary amount.
    private static String decimalAmount(JsonNode amount) {
        if (amount == null || !amount.isTextual()) {
            throw new IllegalArgumentException("Amount must be a decimal string");
        }
        return amount.textValue();
    }

    public record AmountRequest(JsonNode amount) {}

    public record TransferRequest(UUID destinationId, JsonNode amount) {}
}
