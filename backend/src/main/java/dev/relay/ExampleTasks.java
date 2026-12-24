package dev.relay;

import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import static dev.relay.Task.Status.*;

@Component
@ConditionalOnProperty(name = "relay.samples", havingValue = "true")
class ExampleTasks implements ApplicationRunner {
    private final TaskRepository tasks;
    private final SkillRepository skills;

    ExampleTasks(TaskRepository tasks, SkillRepository skills) {
        this.tasks = tasks;
        this.skills = skills;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (tasks.count() != 0) return;
        Map<String, Skill> catalogue = skills.findAll().stream().collect(Collectors.toMap(s -> s.name, s -> s));
        var front = Set.of(catalogue.get("Frontend"));
        var back = Set.of(catalogue.get("Backend"));
        var both = Set.copyOf(catalogue.values());
        add("Add keyboard navigation to search", null, front, DONE, 1L);
        add("Record account changes in the audit log", null, back, DONE, 4L);
        add("Send a welcome email after signup", null, back, TODO, null);
        add("Build the responsive homepage", null, front, IN_PROGRESS, 1L);
        Task profile = add("Let users edit their profile", null, both, IN_PROGRESS, 3L);
        add("Design the profile settings form", profile.id, front, DONE, 1L);
        Task photos = add("Support profile photo uploads", profile.id, back, IN_PROGRESS, 2L);
        add("Validate file type and size", photos.id, back, DONE, 2L);
        add("Save images to object storage", photos.id, back, TODO, null);
        add("Show an upload progress indicator", profile.id, front, TODO, null);
    }

    private Task add(String title, Long parent, Set<Skill> required, Task.Status status, Long assignee) {
        var task = new Task(title, parent, required, Task.Source.MANUAL);
        task.status = status;
        task.assigneeId = assignee;
        return tasks.save(task);
    }
}
