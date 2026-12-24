package dev.relay;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static dev.relay.Api.*;
import static dev.relay.ApiErrors.*;
import static dev.relay.Task.Status.DONE;

@Service
@Transactional(readOnly = true)
class TaskService {
    private final TaskRepository tasks;
    private final DeveloperRepository developers;

    TaskService(TaskRepository tasks, DeveloperRepository developers) {
        this.tasks = tasks;
        this.developers = developers;
    }

    List<TaskView> list() {
        return tasks.findAllByOrderByIdAsc().stream().map(TaskView::from).toList();
    }

    TaskView one(long id) {
        return TaskView.from(get(id));
    }

    @Transactional
    TaskView assign(long id, Assignment change) {
        Task task = get(id);
        checkVersion(task, change.version());
        if (change.assigneeId() != null) {
            Developer developer = developers.findById(change.assigneeId())
                .orElseThrow(() -> missing("Developer"));
            if (!developer.canDo(task)) {
                throw conflict("The assignee must have every required skill.");
            }
        }
        task.assigneeId = change.assigneeId();
        tasks.flush(); // Return the incremented @Version, including for rapid follow-up edits.
        return TaskView.from(task);
    }

    @Transactional
    TaskView transition(long id, Transition change) {
        if (change.status() == null) throw invalid("A status is required.");
        // Serialize the check and write across this tree only. A row version alone
        // cannot catch a parent completion racing with a child being reopened.
        lockTree(id);
        Task task = get(id);
        checkVersion(task, change.version());
        if (change.status() == DONE && tasks.existsByParentIdAndStatusNot(id, DONE)) {
            throw conflict("Complete all subtasks before marking this task done.");
        }
        if (change.status() != DONE && task.parentId != null && get(task.parentId).status == DONE) {
            throw conflict("Reopen the parent task first.");
        }
        task.status = change.status();
        tasks.flush();
        return TaskView.from(task);
    }

    private void lockTree(long id) {
        long current = id;
        while (true) {
            long parent = tasks.parentOrSelf(current).orElseThrow(() -> missing("Task"));
            if (parent == current) break;
            current = parent;
        }
        tasks.lockById(current).orElseThrow(() -> missing("Task"));
    }

    private Task get(long id) {
        return tasks.findById(id).orElseThrow(() -> missing("Task"));
    }

    private void checkVersion(Task task, Long version) {
        if (version == null || version < 0) throw invalid("Include the task version from the last read.");
        if (task.version != version) throw conflict("This task changed. Refresh the list and try again.");
    }
}
