package com.example.demo;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.UUID;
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
        var executor = Executors.newFixedThreadPool(2);
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        try {
            var first = executor.submit(() -> awaitAndDeposit(ready, start));
            var second = executor.submit(() -> awaitAndDeposit(ready, start));
            if (!ready.await(5, TimeUnit.SECONDS)) {
                throw new AssertionError("Deposit requests did not start in time");
            }
            start.countDown();
            assertThat(
                    List.of(first.get(5, TimeUnit.SECONDS), second.get(5, TimeUnit.SECONDS)),
                    containsInAnyOrder("10.00", "20.00"));
            assertBalance("20.00");
        } finally {
            executor.shutdownNow();
        }
    }

    private String awaitAndDeposit(CountDownLatch ready, CountDownLatch start) throws Exception {
        ready.countDown();
        start.await();
        String response =
                deposit(accountId, "\"10.00\"")
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return JsonPath.read(response, "$.balance");
    }

    private ResultActions deposit(UUID id, String amountJson) throws Exception {
        return mockMvc.perform(
                post("/api/accounts/{id}/deposits", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":" + amountJson + "}"));
    }

    private void assertBalance(String expected) throws Exception {
        mockMvc.perform(get("/api/accounts/{id}", accountId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balance").value(expected));
    }
}
