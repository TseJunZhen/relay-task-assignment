package dev.relay;

import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import static dev.relay.Api.*;
import static dev.relay.ApiErrors.invalid;

@Service
class TaskCreator {
    private static final int MAX_DEPTH = 8;
    private static final int MAX_NODES = 50;
    private final TaskRepository tasks;
    private final SkillRepository skills;
    private final SkillClassifier classifier;
    private final TransactionTemplate transaction;

    TaskCreator(TaskRepository tasks, SkillRepository skills, SkillClassifier classifier,
                TransactionTemplate transaction) {
        this.tasks = tasks;
        this.skills = skills;
        this.classifier = classifier;
        this.transaction = transaction;
    }

    List<TaskView> create(NewTask root) {
        List<Skill> catalogue = skills.findAllByOrderByIdAsc();
        var byId = catalogue.stream().collect(Collectors.toMap(s -> s.id, s -> s));
        var byName = catalogue.stream().collect(Collectors.toMap(s -> s.name, s -> s));
        var nodes = new ArrayList<NewTask>();
        validate(root, 1, nodes, byId.keySet());

        // Complete all external I/O before starting the write transaction.
        // Repeated titles share one inference only within this request.
        Map<String, Set<Skill>> predictions = new HashMap<>();
        for (NewTask node : nodes) {
            if (node.skillIds().isEmpty()) {
                predictions.computeIfAbsent(node.title().strip(), title ->
                    classifier.classify(title).stream().map(byName::get).collect(Collectors.toSet()));
            }
        }
        return transaction.execute(tx -> {
            List<TaskView> created = new ArrayList<>();
            insert(root, null, byId, predictions, created);
            return created;
        });
    }

    private void validate(NewTask node, int depth, List<NewTask> nodes, Set<Long> known) {
        if (node == null || node.title() == null || node.title().isBlank()
                || node.title().strip().length() > 500 || node.title().indexOf(0) >= 0) {
            throw invalid("Every task needs a title of 1 to 500 characters.");
        }
        if (depth > MAX_DEPTH || nodes.size() >= MAX_NODES) {
            throw invalid("A task tree can have up to 8 levels and 50 tasks.");
        }
        if (node.skillIds().stream().anyMatch(Objects::isNull) || !known.containsAll(node.skillIds())
                || new HashSet<>(node.skillIds()).size() != node.skillIds().size()) {
            throw invalid("Use distinct skill IDs from the skill directory.");
        }
        nodes.add(node);
        for (NewTask child : node.subtasks()) validate(child, depth + 1, nodes, known);
    }

    private void insert(NewTask node, Long parentId, Map<Long, Skill> byId,
                        Map<String, Set<Skill>> predictions, List<TaskView> created) {
        String title = node.title().strip();
        boolean inferred = node.skillIds().isEmpty();
        Set<Skill> required = inferred ? predictions.get(title)
            : node.skillIds().stream().map(byId::get).collect(Collectors.toSet());
        Task task = tasks.save(new Task(title, parentId, required,
            inferred ? Task.Source.AI : Task.Source.MANUAL));
        created.add(TaskView.from(task));
        for (NewTask child : node.subtasks()) insert(child, task.id, byId, predictions, created);
    }
}
