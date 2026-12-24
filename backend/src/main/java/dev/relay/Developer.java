package dev.relay;

import jakarta.persistence.*;
import java.util.Set;

@Entity
@Table(name = "developers")
class Developer {
    @Id Long id;
    @Column(nullable = false, length = 100) String name;

    @ManyToMany
    @JoinTable(name = "developer_skills",
        joinColumns = @JoinColumn(name = "developer_id"),
        inverseJoinColumns = @JoinColumn(name = "skill_id"))
    Set<Skill> skills;

    boolean canDo(Task task) {
        var ids = skills.stream().map(skill -> skill.id).toList();
        return task.skills.stream().allMatch(skill -> ids.contains(skill.id));
    }
}
