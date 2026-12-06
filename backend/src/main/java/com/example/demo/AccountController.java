package com.example.demo;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Exposes account creation and balance queries over HTTP. */
@RestController
public class AccountController {

    private final BankService bankService;

    public AccountController(BankService bankService) {
        this.bankService = bankService;
    }

    @PostMapping("/api/accounts")
    @ResponseStatus(HttpStatus.CREATED)
    public BankService.Account createAccount(
            @RequestBody(required = false) CreateAccountRequest request) {
        // Preserve the default name for clients that omit the request body entirely.
        String name = request == null ? "Konto" : request.name();
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Account name is required");
        }
        return bankService.createAccount(name.strip());
    }

    @GetMapping("/api/accounts")
    public List<BankService.Account> listAccounts() {
        return bankService.listAccounts();
    }

    @GetMapping("/api/accounts/{id}")
    public BankService.Account getAccount(@PathVariable UUID id) {
        return bankService
                .findAccount(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    public record CreateAccountRequest(String name) {}
}
