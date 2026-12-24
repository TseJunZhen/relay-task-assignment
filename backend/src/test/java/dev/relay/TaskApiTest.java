package dev.relay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Set;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
class TaskApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TaskRepository tasks;
    @MockitoBean SkillClassifier classifier;

    private ResultActions create(String body) throws Exception {
        return mvc.perform(post("/api/tasks").contentType(APPLICATION_JSON).content(body));
    }

    private JsonNode saved(String body) throws Exception {
        var result = create(body).andExpect(status().isCreated()).andReturn().getResponse();
        var rows = json.readTree(result.getContentAsByteArray());
        assertThat(result.getHeader("Location")).isEqualTo("/api/tasks/" + rows.get(0).get("id"));
        return rows;
    }

    private ResultActions change(long id, String field, String body) throws Exception {
        return mvc.perform(put("/api/tasks/{id}/{field}", id, field).contentType(APPLICATION_JSON).content(body));
    }

    private ResultActions move(long id, String to, int version) throws Exception {
        return change(id, "status", """
            {"status":"%s","version":%d}
            """.formatted(to, version));
    }

    private JsonNode tree() throws Exception {
        return saved("""
            {"title":"Release","skillIds":[1,2],"subtasks":[
              {"title":"API","skillIds":[2],"subtasks":[{"title":"DB","skillIds":[2]}]},
              {"title":"UI","skillIds":[1]}]}
            """);
    }

    @Test
    void seededDirectorySupportsCollectionAndDetailReads() throws Exception {
        mvc.perform(get("/api/developers")).andExpect(status().isOk())
            .andExpect(jsonPath("$[*].name").value(org.hamcrest.Matchers.contains("Alice","Bob","Carol","Dave")))
            .andExpect(jsonPath("$[0].skills[0].name").value("Frontend"))
            .andExpect(jsonPath("$[1].skills[0].name").value("Backend"))
            .andExpect(jsonPath("$[3].skills[0].name").value("Backend"));
        mvc.perform(get("/api/developers/3")).andExpect(jsonPath("$.skills.length()").value(2));
        mvc.perform(get("/api/skills")).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/skills/2")).andExpect(jsonPath("$.name").value("Backend"));
        for (String endpoint : List.of("skills", "developers", "tasks")) {
            mvc.perform(get("/api/" + endpoint + "/9999999")).andExpect(status().isNotFound());
        }
    }

    @Test
    void createsAndReadsAnUnassignedTreeWithoutCallingAI() throws Exception {
        var rows = tree();
        assertThat(rows.size()).isEqualTo(4);
        assertThat(rows.get(0).get("assigneeId").isNull()).isTrue();
        assertThat(rows.get(2).get("parentId")).isEqualTo(rows.get(1).get("id"));
        assertThat(rows.get(3).get("parentId")).isEqualTo(rows.get(0).get("id"));
        mvc.perform(get("/api/tasks/" + rows.get(0).get("id")))
            .andExpect(jsonPath("$.status").value("TODO")).andExpect(jsonPath("$.skillSource").value("MANUAL"));
        mvc.perform(get("/api/tasks")).andExpect(status().isOk())
            .andExpect(jsonPath("$[*].title").value(org.hamcrest.Matchers.hasItem("DB")));
        verifyNoInteractions(classifier);
    }

    @Test
    void checksAllSkillsOnTheServerAndCanUnassign() throws Exception {
        long id = tree().get(0).get("id").asLong();
        for (int developer : List.of(1,2,4)) {
            change(id, "assignee", "{\"assigneeId\":" + developer + ",\"version\":0}")
                .andExpect(status().isConflict());
        }
        change(id, "assignee", "{\"assigneeId\":99,\"version\":0}").andExpect(status().isNotFound());
        change(id, "assignee", "{\"assigneeId\":3,\"version\":0}").andExpect(status().isOk())
            .andExpect(jsonPath("$.assigneeId").value(3)).andExpect(jsonPath("$.version").value(1));
        change(id, "assignee", "{\"version\":1}").andExpect(status().isBadRequest());
        change(id, "assignee", "{\"assigneeId\":null,\"version\":1}")
            .andExpect(status().isOk()).andExpect(jsonPath("$.assigneeId").doesNotExist());
    }

    @Test
    void closesFromLeavesUpAndReopensFromRootDown() throws Exception {
        JsonNode rows = tree();
        long root = rows.get(0).get("id").asLong(), api = rows.get(1).get("id").asLong();
        long db = rows.get(2).get("id").asLong(), ui = rows.get(3).get("id").asLong();
        move(api, "DONE", 0).andExpect(status().isConflict());
        move(db, "DONE", 0).andExpect(status().isOk());
        move(api, "DONE", 0).andExpect(status().isOk());
        move(root, "DONE", 0).andExpect(status().isConflict());
        move(ui, "DONE", 0).andExpect(status().isOk());
        move(root, "DONE", 0).andExpect(status().isOk());
        move(api, "TODO", 1).andExpect(status().isConflict());
        move(root, "IN_PROGRESS", 1).andExpect(status().isOk());
        move(api, "TODO", 1).andExpect(status().isOk());
    }

    @Test
    void staleEditsAndInvalidValuesAreRejected() throws Exception {
        long id = tree().get(0).get("id").asLong();
        move(id, "IN_PROGRESS", 0).andExpect(status().isOk());
        move(id, "TODO", 0).andExpect(status().isConflict());
        move(id, "ARCHIVED", 1).andExpect(status().isBadRequest());
        change(id, "status", "{\"status\":0,\"version\":1}").andExpect(status().isBadRequest());
        change(id, "status", "{\"status\":\"TODO\"}").andExpect(status().isBadRequest());
        change(id, "assignee", "{\"assigneeId\":3,\"version\":0}").andExpect(status().isConflict());
    }

    @Test
    void validatesAllNodesBeforeInference() throws Exception {
        long count = tasks.count();
        for (String child : List.of("null", "{}", "{\"title\":\"   \"}",
            "{\"title\":\"a\",\"skillIds\":[1,1]}", "{\"title\":\"a\",\"skillIds\":[null]}",
            "{\"title\":\"a\",\"skillIds\":[88]}", "{\"title\":\"a\",\"assigneeId\":1}")) {
            create("{\"title\":\"auto\",\"subtasks\":[" + child + "]}")
                .andExpect(status().isBadRequest());
        }
        create("{\"title\":\"" + "x".repeat(501) + "\"}").andExpect(status().isBadRequest());
        create("{\"title\":\"x\",\"subtasks\":[".repeat(8) + "{\"title\":\"y\"}" + "]}".repeat(8))
            .andExpect(status().isBadRequest());
        create("{\"title\":\"x\",\"subtasks\":[" + "{\"title\":\"y\"},".repeat(49) + "{\"title\":\"y\"}]}")
            .andExpect(status().isBadRequest());
        verifyNoInteractions(classifier);
        assertThat(tasks.count()).isEqualTo(count);
    }

    @Test
    void infersOnlyMissingSkillsOutsideTheWriteTransactionAndReusesTitles() throws Exception {
        when(classifier.classify("UI")).thenAnswer(i -> {
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return Set.of("Frontend");
        });
        when(classifier.classify("Upload")).thenReturn(Set.of("Frontend","Backend"));
        var rows = saved("""
          {"title":" UI ","subtasks":[{"title":"Manual","skillIds":[2],"subtasks":[
            {"title":"Upload","skillIds":[]},{"title":"UI"}]}]}
          """);
        assertThat(rows.get(0).get("skillSource").asText()).isEqualTo("AI");
        assertThat(rows.get(1).get("skillSource").asText()).isEqualTo("MANUAL");
        assertThat(rows.get(2).get("skills").size()).isEqualTo(2);
        verify(classifier).classify("UI");
        verify(classifier).classify("Upload");
        verifyNoMoreInteractions(classifier);
    }

    @Test
    void failedChildInferenceLeavesNoParentOrSiblings() throws Exception {
        long before = tasks.count();
        when(classifier.classify("fail")).thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Retry"));
        create("""
          {"title":"Root","skillIds":[1],"subtasks":[{"title":"First","skillIds":[2]},{"title":"fail"}]}
          """).andExpect(status().isServiceUnavailable());
        assertThat(tasks.count()).isEqualTo(before);
    }

    @Test
    void concurrentParentCompletionAndChildReopenCannotBothSucceed() throws Exception {
        var rows = saved("""
            {"title":"race","skillIds":[1],"subtasks":[{"title":"child","skillIds":[1]}]}
            """);
        long parent = rows.get(0).get("id").asLong(), child = rows.get(1).get("id").asLong();
        move(child, "DONE", 0).andExpect(status().isOk());
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var complete = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return move(parent, "DONE", 0).andReturn().getResponse().getStatus();
            });
            var reopen = pool.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return move(child, "TODO", 1).andReturn().getResponse().getStatus();
            });
            assertThat(List.of(complete.get(15, TimeUnit.SECONDS), reopen.get(15, TimeUnit.SECONDS)))
                .containsExactlyInAnyOrder(200,409);
        }
    }
}
