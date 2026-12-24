package dev.relay;

import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import static dev.relay.Api.*;

@RestController
@RequestMapping("/api/tasks")
class TaskController {
    private final TaskService service;
    private final TaskCreator creator;

    TaskController(TaskService service, TaskCreator creator) {
        this.service = service;
        this.creator = creator;
    }

    @GetMapping
    List<TaskView> list() {
        return service.list();
    }

    @GetMapping("/{id}")
    TaskView one(@PathVariable long id) {
        return service.one(id);
    }

    @PostMapping
    ResponseEntity<List<TaskView>> create(@RequestBody NewTask body) {
        List<TaskView> rows = creator.create(body);
        return ResponseEntity.created(URI.create("/api/tasks/" + rows.getFirst().id())).body(rows);
    }

    @PutMapping("/{id}/assignee")
    TaskView assign(@PathVariable long id, @RequestBody Assignment body) {
        return service.assign(id, body);
    }

    @PutMapping("/{id}/status")
    TaskView updateStatus(@PathVariable long id, @RequestBody Transition body) {
        return service.transition(id, body);
    }
}
