package dev.relay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.*;

class OllamaClassifierTest {
    private final ObjectMapper json = new ObjectMapper();
    private final AtomicReference<String> received = new AtomicReference<>();
    private HttpServer server;
    private OllamaClassifier classifier;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        classifier = new OllamaClassifier(RestClient.builder(), json,
            "http://127.0.0.1:" + server.getAddress().getPort(), "test-model", Duration.ofSeconds(3));
    }

    private void respond(int code, String content) throws Exception {
        byte[] bytes = json.writeValueAsBytes(Map.of("done", true, "message", Map.of("content", content)));
        server.createContext("/api/chat", request -> {
            try (request) {
                received.set(new String(request.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                request.getResponseHeaders().set("Content-Type", "application/json");
                request.sendResponseHeaders(code, bytes.length);
                request.getResponseBody().write(bytes);
            }
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void sendsStructuredChatAndMapsBothSkills() throws Exception {
        respond(200, "{\"category\":\"Both\"}");
        assertThat(classifier.classify("Upload a photo")).containsExactlyInAnyOrder("Frontend", "Backend");
        var request = json.readTree(received.get());
        assertThat(request.get("model").asText()).isEqualTo("test-model");
        assertThat(request.at("/messages/1/content").asText()).isEqualTo("Upload a photo");
        assertThat(request.at("/format/properties/category/enum").size()).isEqualTo(3);
        assertThat(request.get("stream").asBoolean()).isFalse();
    }

    @Test
    void rejectsSkillsOutsideTheCatalogue() throws Exception {
        respond(200, "{\"category\":\"Unknown\"}");
        assertThatThrownBy(() -> classifier.classify("Example"))
            .isInstanceOfSatisfying(ResponseStatusException.class,
                e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY));
    }

    @Test
    void hidesProviderErrors() throws Exception {
        respond(500, "private details");
        assertThatThrownBy(() -> classifier.classify("Example"))
            .isInstanceOfSatisfying(ResponseStatusException.class,
                e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE))
            .hasMessageNotContaining("private details");
    }
}
