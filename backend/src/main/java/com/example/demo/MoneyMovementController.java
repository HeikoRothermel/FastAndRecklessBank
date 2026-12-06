package com.example.demo;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Exposes booking operations and outgoing transfer history over HTTP. */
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

    // Requiring a JSON string avoids coercing a JSON number into a monetary amount.
    private static String decimalAmount(JsonNode amount) {
        if (amount == null || !amount.isTextual()) {
            throw BankException.amountMustBeText();
        }
        return amount.textValue();
    }

    public record AmountRequest(JsonNode amount) {}

    public record TransferRequest(UUID destinationId, JsonNode amount) {}
}
