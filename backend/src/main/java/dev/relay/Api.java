package dev.relay;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

/** HTTP contracts. Never serialize a managed entity or a recursive entity graph. */
final class Api {
    private Api() {}

    record NewTask(String title, List<Long> skillIds, List<NewTask> subtasks) {
        NewTask {
            if (skillIds == null) skillIds = List.of();
            if (subtasks == null) subtasks = List.of();
        }
    }

    record Assignment(@JsonProperty(required = true) Long assigneeId, Long version) {}
    record Transition(Task.Status status, Long version) {}

    record SkillView(Long id, String name) {
        static SkillView from(Skill skill) {
            return new SkillView(skill.id, skill.name);
        }

        static List<SkillView> sorted(Set<Skill> skills) {
            return skills.stream().map(SkillView::from)
                .sorted(Comparator.comparing(SkillView::id)).toList();
        }
    }

    record DeveloperView(Long id, String name, List<SkillView> skills) {
        static DeveloperView from(Developer developer) {
            return new DeveloperView(developer.id, developer.name, SkillView.sorted(developer.skills));
        }
    }

    record TaskView(Long id, Long parentId, String title, List<SkillView> skills,
                    Task.Source skillSource, Task.Status status, Long assigneeId, long version) {
        static TaskView from(Task t) {
            return new TaskView(t.id, t.parentId, t.title, SkillView.sorted(t.skills),
                t.skillSource, t.status, t.assigneeId, t.version);
        }
    }
}
