package com.example.demo;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

@ExtendWith(OutputCaptureExtension.class)
class BankingErrorHandlerTest {

    @Test
    void correlatesAnUnexpectedFailureWithoutExposingAccountData(CapturedOutput output)
            throws Exception {
        UUID accountId = UUID.randomUUID();
        BankService failingService =
                new BankService() {
                    @Override
                    public Account deposit(UUID id, String amount) {
                        throw new IllegalArgumentException("private exception message");
                    }
                };
        String response =
                mockMvc(failingService)
                        .perform(
                                post("/api/accounts/{id}/deposits", accountId)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"amount\":\"1.00\"}"))
                        .andExpect(status().isInternalServerError())
                        .andExpect(
                                jsonPath("$.detail")
                                        .value("Ein unerwarteter Fehler ist aufgetreten."))
                        .andExpect(
                                content().string(not(containsString("private exception message"))))
                        .andExpect(
                                content().string(not(containsString("IllegalArgumentException"))))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String requestId = JsonPath.read(response, "$.requestId");
        UUID.fromString(requestId);
        assertTrue(
                output.getAll()
                        .contains(
                                "requestId="
                                        + requestId
                                        + " method=POST route=/api/accounts/{id}/deposits"));
        assertFalse(output.getAll().contains(accountId.toString()));
        assertFalse(output.getAll().contains("private exception message"));
    }

    @Test
    void normalRejectionsAndMalformedRequestsStayOutOfTheErrorLog(CapturedOutput output)
            throws Exception {
        BankService bankService = new BankService();
        UUID accountId = bankService.createAccount("Konto").id();
        MockMvc mockMvc = mockMvc(bankService);
        mockMvc.perform(
                        post("/api/accounts/{id}/withdrawals", accountId)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"amount\":\"1.00\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Insufficient funds"));
        mockMvc.perform(
                        post("/api/accounts/{id}/withdrawals", accountId)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"amount\":"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/accounts/not-a-uuid")).andExpect(status().isBadRequest());
        assertFalse(output.getAll().contains("Unexpected banking error"));
    }

    private MockMvc mockMvc(BankService bankService) {
        return MockMvcBuilders.standaloneSetup(
                        new AccountController(bankService),
                        new MoneyMovementController(bankService))
                .setControllerAdvice(new BankingErrorHandler())
                .build();
    }
}
