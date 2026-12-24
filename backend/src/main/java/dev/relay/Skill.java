package dev.relay;

import jakarta.persistence.*;

@Entity
@Table(name = "skills")
class Skill {
    @Id Long id;
    @Column(nullable = false, length = 60) String name;
}
