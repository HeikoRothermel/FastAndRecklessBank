package com.example.demo;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class AccountControllerTest {

    private final MockMvc mockMvc =
            MockMvcBuilders.standaloneSetup(new AccountController(new BankService()))
                    .setControllerAdvice(new BankingErrorHandler())
                    .build();

    @Test
    void listsNoAccountsWhenEmpty() throws Exception {
        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void listsEachCreatedAccountWithItsBalance() throws Exception {
        UUID firstId = createAccount();
        UUID secondId = createAccount();

        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath(
                                "$[*].id",
                                containsInAnyOrder(firstId.toString(), secondId.toString())))
                .andExpect(jsonPath("$[*].balance", containsInAnyOrder("0.00", "0.00")));
    }

    @Test
    void returnsDetailsForAnExistingAccount() throws Exception {
        UUID id = createAccount();

        mockMvc.perform(get("/api/accounts/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.name").value("Konto"))
                .andExpect(jsonPath("$.balance").value("0.00"));
    }

    @Test
    void returnsNotFoundForAnUnknownAccount() throws Exception {
        mockMvc.perform(get("/api/accounts/{id}", UUID.randomUUID()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Account not found"));
    }

    @Test
    void createsAccountWithIdAndOpeningBalance() throws Exception {
        createAccount();
    }

    @Test
    void createsAccountWithSubmittedName() throws Exception {
        mockMvc.perform(
                        post("/api/accounts")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"name\":\"  Urlaub  \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Urlaub"))
                .andExpect(jsonPath("$.balance").value("0.00"));
    }

    @Test
    void rejectsBlankAccountName() throws Exception {
        mockMvc.perform(
                        post("/api/accounts")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"name\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Account name is required"));
    }

    @Test
    void concurrentRequestsReturnDistinctAccountIds() throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(8);
        try {
            List<Callable<UUID>> requests = new ArrayList<>();
            for (int i = 0; i < 32; i++) {
                requests.add(this::createAccount);
            }

            var ids = new HashSet<UUID>();
            for (Future<UUID> response : executor.invokeAll(requests, 5, TimeUnit.SECONDS)) {
                ids.add(response.get());
            }
            assertEquals(requests.size(), ids.size());
        } finally {
            executor.shutdownNow();
        }
    }

    private UUID createAccount() throws Exception {
        String response =
                mockMvc.perform(post("/api/accounts"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.name").value("Konto"))
                        .andExpect(jsonPath("$.balance").value("0.00"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return UUID.fromString(JsonPath.read(response, "$.id"));
    }
}
