package com.example.demo;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class MoneyMovementControllerTest {

    private final BankService bankService = new BankService();
    private final MockMvc mockMvc =
            MockMvcBuilders.standaloneSetup(
                            new MoneyMovementController(bankService),
                            new AccountController(bankService))
                    .setControllerAdvice(new BankingErrorHandler())
                    .build();
    private final UUID accountId = bankService.createAccount("Urlaub").id();

    @Test
    void depositsExactCentsAndReturnsUpdatedBalanceOnBothReadEndpoints() throws Exception {
        deposit(accountId, "\"5.00\"").andExpect(status().isOk());
        deposit(accountId, "\"10.25\"")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(accountId.toString()))
                .andExpect(jsonPath("$.balance").value("15.25"));

        assertBalance("15.25");
        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(accountId.toString()))
                .andExpect(jsonPath("$[0].balance").value("15.25"));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "\"0\"",
                "\"-1.00\"",
                "\"0.001\"",
                "\"1.000\"",
                "10.25",
                "null",
                "\"92233720368547758.08\""
            })
    void rejectsInvalidAmountsWithoutChangingBalance(String amountJson) throws Exception {
        deposit(accountId, "\"5.00\"").andExpect(status().isOk());
        deposit(accountId, amountJson).andExpect(status().isBadRequest());
        assertBalance("5.00");
    }

    @Test
    void rejectsUnknownAccount() throws Exception {
        deposit(UUID.randomUUID(), "\"10.00\"").andExpect(status().isNotFound());
        assertBalance("0.00");
    }

    @Test
    void rejectsBalanceOverflowWithoutChangingBalance() throws Exception {
        deposit(accountId, "\"92233720368547758.07\"").andExpect(status().isOk());
        deposit(accountId, "\"0.01\"").andExpect(status().isBadRequest());
        assertBalance("92233720368547758.07");
    }

    @Test
    void concurrentDepositsBothIncreaseBalance() throws Exception {
        assertThat(
                runConcurrently(
                        () -> {
                            String response =
                                    deposit(accountId, "\"10.00\"")
                                            .andExpect(status().isOk())
                                            .andReturn()
                                            .getResponse()
                                            .getContentAsString();
                            return JsonPath.<String>read(response, "$.balance");
                        }),
                containsInAnyOrder("10.00", "20.00"));
        assertBalance("20.00");
    }

    @Test
    void withdrawsExactAvailableBalance() throws Exception {
        deposit(accountId, "\"5.25\"").andExpect(status().isOk());
        withdraw(accountId, "\"5.25\"")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(accountId.toString()))
                .andExpect(jsonPath("$.balance").value("0.00"));
        assertBalance("0.00");
        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].balance").value("0.00"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"\"0\"", "\"-1.00\"", "\"0.001\"", "10.25"})
    void rejectsInvalidWithdrawalAmountsWithoutChangingBalance(String amountJson) throws Exception {
        deposit(accountId, "\"5.00\"").andExpect(status().isOk());
        withdraw(accountId, amountJson)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").isNotEmpty());
        assertBalance("5.00");
    }

    @Test
    void rejectsWithdrawalFromUnknownAccount() throws Exception {
        withdraw(UUID.randomUUID(), "\"1.00\"")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Account not found"));
    }

    @Test
    void rejectsWithdrawalWithInsufficientFundsWithoutChangingBalance() throws Exception {
        deposit(accountId, "\"5.00\"").andExpect(status().isOk());
        withdraw(accountId, "\"5.01\"")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Insufficient funds"));
        assertBalance("5.00");
    }

    @Test
    void concurrentWithdrawalsCannotSpendTheSameFunds() throws Exception {
        deposit(accountId, "\"100.00\"").andExpect(status().isOk());

        assertThat(
                runConcurrently(
                        () ->
                                withdraw(accountId, "\"80.00\"")
                                        .andReturn()
                                        .getResponse()
                                        .getStatus()),
                containsInAnyOrder(200, 409));
        assertBalance("20.00");
    }

    @Test
    void transferReturnsBothUpdatedBalances() throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        deposit(accountId, "\"100.00\"").andExpect(status().isOk());

        transfer(accountId, destinationId, "\"30.00\"")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source.id").value(accountId.toString()))
                .andExpect(jsonPath("$.source.balance").value("70.00"))
                .andExpect(jsonPath("$.destination.id").value(destinationId.toString()))
                .andExpect(jsonPath("$.destination.balance").value("30.00"));
        assertBalance("70.00");
        assertBalance(destinationId, "30.00");
    }

    @ParameterizedTest
    @ValueSource(strings = {"\"0\"", "\"-1.00\"", "\"0.001\"", "10.25"})
    void rejectsInvalidTransfersWithoutChangingEitherBalance(String amountJson) throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        deposit(accountId, "\"100.00\"").andExpect(status().isOk());

        transfer(accountId, destinationId, amountJson).andExpect(status().isBadRequest());
        assertBalance("100.00");
        assertBalance(destinationId, "0.00");
    }

    @Test
    void rejectsUnknownAccountsAndTransfersToTheSameAccount() throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        UUID unknownId = UUID.randomUUID();
        deposit(accountId, "\"100.00\"").andExpect(status().isOk());

        transfer(accountId, accountId, "\"30.00\"").andExpect(status().isBadRequest());
        transfer(accountId, unknownId, "\"30.00\"").andExpect(status().isNotFound());
        transfer(unknownId, destinationId, "\"30.00\"").andExpect(status().isNotFound());
        assertBalance("100.00");
        assertBalance(destinationId, "0.00");
        mockMvc.perform(get("/api/accounts/{id}/transfers", accountId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void insufficientFundsLeaveBothBalancesUnchanged() throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        deposit(accountId, "\"20.00\"").andExpect(status().isOk());
        deposit(destinationId, "\"5.00\"").andExpect(status().isOk());

        transfer(accountId, destinationId, "\"30.00\"")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Insufficient funds"));
        assertBalance("20.00");
        assertBalance(destinationId, "5.00");
    }

    @Test
    void destinationOverflowLeavesBothBalancesUnchanged() throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        deposit(accountId, "\"100.00\"").andExpect(status().isOk());
        deposit(destinationId, "\"92233720368547758.06\"").andExpect(status().isOk());
        transfer(accountId, destinationId, "\"0.01\"").andExpect(status().isOk());

        transfer(accountId, destinationId, "\"0.01\"").andExpect(status().isBadRequest());
        assertBalance("99.99");
        assertBalance(destinationId, "92233720368547758.07");
        mockMvc.perform(get("/api/accounts/{id}/transfers", accountId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].amount").value("0.01"));
    }

    @Test
    void historyContainsOnlySuccessfulOutgoingTransfers() throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        mockMvc.perform(get("/api/accounts/{id}/transfers", accountId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
        deposit(accountId, "\"100.00\"").andExpect(status().isOk());
        withdraw(accountId, "\"1.00\"").andExpect(status().isOk());
        transfer(accountId, destinationId, "\"30.25\"").andExpect(status().isOk());
        transfer(destinationId, accountId, "\"10.00\"").andExpect(status().isOk());
        transfer(accountId, destinationId, "\"100.00\"").andExpect(status().isConflict());
        transfer(accountId, destinationId, "\"0.001\"").andExpect(status().isBadRequest());

        String response =
                mockMvc.perform(get("/api/accounts/{id}/transfers", accountId))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.length()").value(1))
                        .andExpect(jsonPath("$[0].destinationId").value(destinationId.toString()))
                        .andExpect(jsonPath("$[0].amount").value("30.25"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        Instant.parse(JsonPath.read(response, "$[0].bookedAt"));
        assertBalance("78.75");
        assertBalance(destinationId, "20.25");
    }

    @Test
    void historyReturnsLatestFiftyTransfersInReverseBookingOrder() throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        deposit(accountId, "\"2000.00\"").andExpect(status().isOk());
        for (int booking = 1; booking <= 51; booking++) {
            transfer(accountId, destinationId, "\"" + booking + ".00\"").andExpect(status().isOk());
        }

        String response =
                mockMvc.perform(get("/api/accounts/{id}/transfers", accountId))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.length()").value(50))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        List<String> amounts = JsonPath.read(response, "$[*].amount");
        for (int index = 0; index < 50; index++) {
            assertEquals((51 - index) + ".00", amounts.get(index));
        }
        mockMvc.perform(get("/api/accounts/{id}/transfers", destinationId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void historyForUnknownAccountReturnsNotFound() throws Exception {
        mockMvc.perform(get("/api/accounts/{id}/transfers", UUID.randomUUID()))
                .andExpect(status().isNotFound());
    }

    @Test
    void opposingTransfersCompleteAndAccountListingsPreserveTotalBalance() throws Exception {
        UUID destinationId = bankService.createAccount("Alltag").id();
        deposit(accountId, "\"100.00\"").andExpect(status().isOk());
        deposit(destinationId, "\"100.00\"").andExpect(status().isOk());

        runConcurrently(
                () -> transferRepeatedly(accountId, destinationId),
                () -> transferRepeatedly(destinationId, accountId));

        assertBalance("100.00");
        assertBalance(destinationId, "100.00");
    }

    private int transferRepeatedly(UUID sourceId, UUID destinationId) throws Exception {
        for (int i = 0; i < 30; i++) {
            transfer(sourceId, destinationId, "\"1.00\"").andExpect(status().isOk());
            BigDecimal total =
                    bankService.listAccounts().stream()
                            .map(account -> new BigDecimal(account.balance()))
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
            assertEquals(new BigDecimal("200.00"), total);
        }
        return 30;
    }

    private <T> List<T> runConcurrently(Callable<T> request) throws Exception {
        return runConcurrently(request, request);
    }

    private <T> List<T> runConcurrently(Callable<T> firstRequest, Callable<T> secondRequest)
            throws Exception {
        var executor =
                Executors.newFixedThreadPool(
                        2,
                        task -> {
                            var thread = new Thread(task);
                            thread.setDaemon(true);
                            return thread;
                        });
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        try {
            var first = executor.submit(() -> awaitStart(firstRequest, ready, start));
            var second = executor.submit(() -> awaitStart(secondRequest, ready, start));
            assertTrue(ready.await(5, TimeUnit.SECONDS), "Requests did not start in time");
            start.countDown();
            return List.of(first.get(5, TimeUnit.SECONDS), second.get(5, TimeUnit.SECONDS));
        } finally {
            executor.shutdownNow();
        }
    }

    private <T> T awaitStart(Callable<T> request, CountDownLatch ready, CountDownLatch start)
            throws Exception {
        ready.countDown();
        start.await();
        return request.call();
    }

    private ResultActions deposit(UUID id, String amountJson) throws Exception {
        return moveMoney(id, "deposits", amountJson);
    }

    private ResultActions withdraw(UUID id, String amountJson) throws Exception {
        return moveMoney(id, "withdrawals", amountJson);
    }

    private ResultActions transfer(UUID sourceId, UUID destinationId, String amountJson)
            throws Exception {
        return mockMvc.perform(
                post("/api/accounts/{id}/transfers", sourceId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                "{\"destinationId\":\""
                                        + destinationId
                                        + "\",\"amount\":"
                                        + amountJson
                                        + "}"));
    }

    private ResultActions moveMoney(UUID id, String movement, String amountJson) throws Exception {
        return mockMvc.perform(
                post("/api/accounts/{id}/{movement}", id, movement)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":" + amountJson + "}"));
    }

    private void assertBalance(String expected) throws Exception {
        assertBalance(accountId, expected);
    }

    private void assertBalance(UUID id, String expected) throws Exception {
        mockMvc.perform(get("/api/accounts/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balance").value(expected));
    }
}
