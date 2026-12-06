package com.example.demo;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class MoneyMovementController {

    private final BankService bankService;

    public MoneyMovementController(BankService bankService) {
        this.bankService = bankService;
    }

    @PostMapping("/api/accounts/{id}/deposits")
    public BankService.Account deposit(@PathVariable UUID id, @RequestBody DepositRequest request) {
        if (request.amount() == null || !request.amount().isTextual()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Amount must be a decimal string");
        }
        try {
            return bankService.deposit(id, request.amount().textValue());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage(), ex);
        } catch (ArithmeticException ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Amount or balance exceeds the supported range", ex);
        } catch (NoSuchElementException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage(), ex);
        }
    }

    public record DepositRequest(JsonNode amount) {}
}
