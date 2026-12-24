package dev.relay;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

interface TaskRepository extends JpaRepository<Task, Long> {
    @EntityGraph(attributePaths = "skills")
    List<Task> findAllByOrderByIdAsc();

    boolean existsByParentIdAndStatusNot(Long parentId, Task.Status status);

    // Project scalar IDs while locating the root, never cache a pre-lock entity.
    @Query("select coalesce(t.parentId, t.id) from Task t where t.id = :id")
    Optional<Long> parentOrSelf(long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Task t where t.id = :id")
    Optional<Task> lockById(long id);
}
