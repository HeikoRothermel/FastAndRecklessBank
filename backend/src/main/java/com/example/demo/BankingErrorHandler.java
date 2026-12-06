package com.example.demo;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Arrays;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** Maps banking failures to HTTP responses and correlates unexpected errors with the server log. */
@RestControllerAdvice(assignableTypes = {AccountController.class, MoneyMovementController.class})
public class BankingErrorHandler extends ResponseEntityExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(BankingErrorHandler.class);

    @ExceptionHandler(BankException.class)
    public ProblemDetail bankingFailure(BankException error) {
        HttpStatus status =
                switch (error.kind()) {
                    case INVALID_INPUT -> HttpStatus.BAD_REQUEST;
                    case ACCOUNT_NOT_FOUND -> HttpStatus.NOT_FOUND;
                    case CONFLICT -> HttpStatus.CONFLICT;
                };
        return ProblemDetail.forStatusAndDetail(status, error.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> unexpectedFailure(
            Exception error, HttpServletRequest request) {
        String requestId = UUID.randomUUID().toString();
        // Use the route template and code location to diagnose errors
        // without logging account IDs or exception messages.
        Object route = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        String location =
                Arrays.stream(error.getStackTrace())
                        .filter(frame -> frame.getClassName().startsWith("com.example.demo."))
                        .findFirst()
                        .map(StackTraceElement::toString)
                        .orElse("unknown");
        LOG.error(
                "Unexpected banking error: requestId={} method={} route={} type={} location={}",
                requestId,
                request.getMethod(),
                route,
                error.getClass().getSimpleName(),
                location);

        ProblemDetail problem =
                ProblemDetail.forStatusAndDetail(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "Ein unerwarteter Fehler ist aufgetreten.");
        problem.setProperty("requestId", requestId);
        return ResponseEntity.internalServerError().body(problem);
    }
}
