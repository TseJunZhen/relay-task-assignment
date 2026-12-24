package dev.relay;

import jakarta.persistence.*;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "tasks")
class Task {
    enum Status { TODO, IN_PROGRESS, DONE }
    enum Source { MANUAL, AI }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(length = 500, nullable = false, updatable = false)
    String title;

    // Trees are inserted parent first. Reparenting is intentionally not exposed.
    @Column(updatable = false)
    Long parentId;
    Long assigneeId;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    Status status = Status.TODO;

    @Enumerated(EnumType.STRING)
    @Column(length = 10, nullable = false, updatable = false)
    Source skillSource;

    @ManyToMany
    @JoinTable(name = "task_skills",
        joinColumns = @JoinColumn(name = "task_id"),
        inverseJoinColumns = @JoinColumn(name = "skill_id"))
    Set<Skill> skills = new LinkedHashSet<>();

    @Version long version;

    protected Task() {}

    Task(String title, Long parentId, Set<Skill> required, Source source) {
        this.title = title;
        this.parentId = parentId;
        this.skills.addAll(required);
        this.skillSource = source;
    }
}
