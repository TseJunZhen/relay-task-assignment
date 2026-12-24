package dev.relay;

import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

interface DeveloperRepository extends JpaRepository<Developer, Long> {
    @EntityGraph(attributePaths = "skills")
    List<Developer> findAllByOrderByIdAsc();
}
