# Relay

Relay is a task assignment SPA. Create a tree of tasks in one form, leave skills blank for local AI classification, assign eligible developers and finish work from the leaves up.

**Stack variation.** The brief specifies a Node.js / TypeScript backend and a TypeScript frontend. This implementation uses Java 21 with Spring Boot and React with JavaScript and Redux Toolkit. PostgreSQL is the default persistent database. Node.js is a frontend build tool only. SQL Server is an optional deployment profile.

## Run with Docker Compose

From the directory containing this README, use Docker with Compose v2 and Linux containers.

```sh
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080) once the app has started. The first run needs internet access to download images, build dependencies and the roughly 1 GB Qwen model. No provider account or API key is required. The model stays in a named volume. Allow for additional memory and startup time on CPU-only hosts.

- The database and Ollama stay on the Compose network. Only the web app is published, on loopback.
- The one-shot model-init service exits successfully after checking or pulling the configured model. The app waits for it and a healthy database.
- Use `docker compose ps -a` and `docker compose logs -f model-init app` to inspect startup. For a failed pull, restore connectivity and run `docker compose up --build` again.
- `docker compose down` stops the application and keeps the data. Adding `-v` deletes the local task database and model cache.
- This is a single-workspace exercise with no sign-in. Keep it local. Use a restricted application account, authentication, authorization, TLS and request limits before exposing a service.

### Try a complete flow

1. Open **New task**. Enter “Edit my profile”, then select Frontend and Backend. Add a subtask called “Save changes through the API”. Under that subtask add “Create an audit log table”. Leave the two subtasks' skills blank.
2. Save once. The parent starts unassigned. A sparkle marks any skills inferred by the model. Verify that Carol is the only person eligible for both skills.
3. Try to finish the parent. The Done option explains what is blocking it. Complete the deepest subtask, its parent and finally the root. Reopen them in the opposite order.
4. Collapse a branch and search for a nested title. Filtering includes matching descendants even while their branch is collapsed. Refresh to confirm persistence.

### Configuration

Defaults work without an environment file. Copy `.env.example` to `.env` to override Compose settings. The local environment file is ignored by Git. For standalone Java runs, use process environment variables.

| Setting | Default in Compose | Meaning |
|---|---|---|
| APP_PORT | 8080 | Published loopback port |
| SAMPLE_DATA | true | Insert ten demonstration tasks if the task table is empty. Set false before first boot for an empty list. |
| DB_PASSWORD | relay_dev | Local PostgreSQL password, set before the first volume initialization |
| OLLAMA_MODEL | qwen2.5:1.5b | Model tag used by the initializer and app |
| OLLAMA_TIMEOUT | 120s | Read timeout per inference request |
| OLLAMA_URL | http://ollama:11434 | Service address in Compose. Standalone default is http://127.0.0.1:11434. |

Flyway always seeds the directory. The demonstration tasks are optional and separate from the schema migrations.

| Developer | ID | Skills |
|---|---|---|
| Alice | 1 | Frontend |
| Bob | 2 | Backend |
| Carol | 3 | Frontend, Backend |
| Dave | 4 | Backend |

### Optional SQL Server

Use this local development option on a compatible x86-64 host with Docker Compose 2.24.4+ and Microsoft SQL Server 2022 Developer Edition. The override sets ACCEPT_EULA=Y. Use it only if you accept Microsoft's terms. Set a strong `MSSQL_PASSWORD` in your local `.env` and stop the PostgreSQL stack first.

```sh
docker compose down
docker compose -f compose.yaml -f compose.sqlserver.yaml up --build
```

The database health check initializes a separate relay database. The app selects the sqlserver profile. This option uses the SQL Server JDBC driver, nationalized text, an identity column, a local trusted certificate and an isolated volume. It uses the database administrator for local setup only. To connect an existing instance, create an empty relay database, set `SPRING_PROFILES_ACTIVE=sqlserver` and supply `DB_URL`, `DB_USER` and `DB_PASSWORD` to the Java process. The two databases do not synchronize.

## Architecture

```mermaid
flowchart TD
  UI["React SPA and RTK Query"] -->|"HTTP /api"| API["Spring MVC controllers"]
  API -->|"Create tree"| Create["TaskCreator"]
  Create -->|"Titles missing skills"| AI["Ollama chat API"]
  AI -->|"Validated skill category"| Create
  Create -->|"One write transaction"| DB["Spring Data JPA and PostgreSQL"]
  API -->|"Read and update"| Rules["TaskService and directory"]
  Rules -->|"Version checks and row locks"| DB
```

### Data and invariants

- The two many-to-many links are developer_skills and task_skills. Each composite key rejects duplicate links. A task has zero or one assignee. Foreign keys enforce membership in the directory.
- A nullable tasks.parent_id references tasks.id. Each subtask has the same fields and rules as a root. Only new children can be attached during creation. The API never accepts parent IDs or reparenting, so a request cannot create cycles.
- The client offers developers whose skills cover the entire requirement. The server repeats the check for every assignment. An explicit null clears the assignee.
- All new tasks are TODO. A task can become DONE only when every direct child is DONE. Since every child satisfies the same rule, completion holds recursively. Reopening a child of a completed task returns 409 until its parent is reopened. Completing the last child does not silently close its parent.
- Status writes first follow immutable parent IDs using scalar queries, then lock the root with PESSIMISTIC_WRITE. Under the default READ COMMITTED isolation, the next writer sees the committed state before applying its check. This serializes status changes within one tree and permits parallel work on unrelated trees. A JPA version field also rejects stale edits to the same row. This matters because a parent and a child have different row versions.
- The API validates the full tree before calling the model. Missing skills are inferred once per distinct trimmed title per request. Explicit choices take priority. External calls complete before the transaction opens. TransactionTemplate saves the whole tree parent first. A bad title, unknown skill, inference failure or database rollback leaves no partial tree.
- Each title has 1–500 characters after trimming. A request contains one root, at most 50 nodes and 8 levels including the root. The UI mirrors these bounds. Required skill IDs must be unique. The two seeded skill names are the fixed classification vocabulary.

### Why these components

| Component | Role and trade-off |
|---|---|
| Spring Boot 3.5, Spring MVC | Synchronous REST endpoints, JSON binding, typed inputs and central error handling. A single service is enough for this scope. |
| Hibernate, Spring Data JPA | Repository queries, transaction-scoped entities, version checks and database locks. Entity graphs fetch skills for list reads without a query per row. |
| Flyway | Versioned SQL creates the schema and seed data. Hibernate validates it. SQL placeholders isolate the small vendor differences. |
| React, RTK Query, Vite | Recursive editor state stays local. Query caching, mutations and refresh after a write share one store. Vite produces static assets served by Spring on the same origin. |
| Ollama, Qwen2.5, Spring RestClient | Local inference avoids sending titles to an external provider. A small constrained model trades some accuracy for CPU compatibility. |
| Inter and Lucide | Locally bundled font and SVG icons, with no external font or script requests at runtime. |
| H2, JUnit, Vitest, Playwright | Portable preview, backend rule tests, UI tests and real browser flows. PostgreSQL remains the reference database. |

### Skill inference

The backend sends only a system instruction and the current title to the local [Ollama chat API](https://docs.ollama.com/api/chat). The request uses a [JSON schema](https://docs.ollama.com/capabilities/structured-outputs), non-streaming replies, temperature zero and a short output budget. It limits CPU inference to two threads. The only accepted categories are Frontend, Backend and Both. Both maps to the two separate database skills.

A provider failure returns 503 and an invalid classification returns 502. The editor preserves the draft, so the user can retry or explicitly choose skills for all remaining nodes. There is no keyword fallback. A valid model prediction can still be wrong. For deterministic assignments, choose skills when creating the task.

## HTTP API

All paths are relative to the application origin. Send JSON with Content-Type application/json. IDs are numbers. The seed maps skill ID 1 to Frontend and 2 to Backend.

| Method | Path | Result |
|---|---|---|
| GET | /api/tasks | All tasks in ascending ID order. Use parentId to rebuild the tree. |
| GET | /api/tasks/{id} | A single task row |
| POST | /api/tasks | 201, Location of the root, plus all inserted rows in preorder |
| PUT | /api/tasks/{id}/assignee | Assign or clear a developer. Return the current row. |
| PUT | /api/tasks/{id}/status | Set TODO, IN_PROGRESS or DONE. Return the current row. |
| GET | /api/developers | Developer directory including skills |
| GET | /api/developers/{id} | One developer including skills |
| GET | /api/skills | Skill directory |
| GET | /api/skills/{id} | One skill |

Create a tree with mixed explicit and inferred requirements. Missing, null or empty skillIds request inference. Omit subtasks for a leaf.

```json
{
  "title": "Edit a user profile",
  "skillIds": [1, 2],
  "subtasks": [
    {
      "title": "Create a REST endpoint for profile changes",
      "subtasks": [
        { "title": "Persist profile updates", "skillIds": [2] }
      ]
    }
  ]
}
```

A task response contains the following fields. The ID is illustrative.

```json
{
  "id": 11,
  "parentId": null,
  "title": "Edit a user profile",
  "skills": [{"id": 1, "name": "Frontend"}, {"id": 2, "name": "Backend"}],
  "skillSource": "MANUAL",
  "status": "TODO",
  "assigneeId": null,
  "version": 0
}
```

Use the latest returned version for each change. The following bodies are successive examples for the same task.

```http
PUT /api/tasks/11/assignee
Content-Type: application/json

{"assigneeId":3,"version":0}
```

```http
PUT /api/tasks/11/status
Content-Type: application/json

{"status":"IN_PROGRESS","version":1}
```

To unassign, send `{"assigneeId":null,"version":2}`. A missing assigneeId is rejected. A successful no-op may keep the version unchanged. See [requests.http](requests.http) for a runnable sequence using your IDE's HTTP client.

| Response | Handling |
|---|---|
| 400 | Correct the input, title, status, version or skill IDs |
| 404 | Check the task, developer or skill ID |
| 409 | Resolve the skill or hierarchy conflict, or fetch the current version before resubmitting |
| 502 / 503 | Retry local classification or explicitly specify skills for every node |

Domain errors use a problem response with a human-readable detail field. A 409 is never automatically overwritten by the UI.

## Development and verification

Use JDK 21, Maven 3.9 and Node.js 22.14+ or 24 for development. To reproduce the combined JAR and run isolated local tests from the repository root, use the following commands.

```sh
cd frontend
npm ci
npm test
npm run build
cd ../backend
mvn -Pwith-ui clean verify
cd ../frontend
npx playwright install chromium --only-shell
npm run e2e
```

The default Java suite uses an in-memory H2 database. Set TEST_DB_URL, TEST_DB_USER and TEST_DB_PASSWORD to run the same tests against a **disposable** PostgreSQL database. Tests insert data. The included workflow provisions PostgreSQL, builds the JAR, runs the browser tests, validates Compose and builds the application image.

- For a local preview, run `java -jar backend/target/relay.jar --spring.profiles.active=demo` from the root after the combined build. H2 stores data under ./data. With no local Ollama, select skills manually for every task. To enable inference, run Ollama on port 11434 and pull `qwen2.5:1.5b`.
- For hot reload, run `mvn spring-boot:run -Dspring-boot.run.profiles=demo` from backend, then `npm run dev` from frontend. Vite proxies /api to port 8080.
- For a live model test, use a disposable running stack. In frontend, run `BASE_URL=http://127.0.0.1:8080 LIVE_AI=1 npm run e2e` in a POSIX shell. The browser suite writes tasks. Without BASE_URL, Playwright starts a temporary H2 preview on port 18080. The live case runs only when LIVE_AI is set.
- For local PostgreSQL development, create a relay database owned by a relay user. Set DB_URL, DB_USER and DB_PASSWORD, then run the JAR without the demo profile. The default JDBC URL is jdbc:postgresql://localhost:5432/relay.

### Known limits

The full list is fetched at once, which keeps filtering and tree rendering simple for a small team. A larger dataset should paginate by root while loading complete child branches. Inference is synchronous and sequential for distinct titles. The first model load can be slow and many missing skills can increase latency. For larger batches, use a bounded work queue, persisted progress and idempotent creation. Currently a lost response after a committed POST can lead to duplicates if the request is retried. Check the list before resubmitting.

This scope covers creation, read, assignment and status changes. Title edits, skill changes after creation, deletion and reparenting are outside the implemented workflow.
