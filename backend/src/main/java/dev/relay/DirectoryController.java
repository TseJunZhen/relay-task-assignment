package dev.relay;

import java.util.List;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import static dev.relay.Api.*;
import static dev.relay.ApiErrors.missing;

@RestController
@RequestMapping("/api")
@Transactional(readOnly = true)
class DirectoryController {
    private final DeveloperRepository developers;
    private final SkillRepository skills;

    DirectoryController(DeveloperRepository developers, SkillRepository skills) {
        this.developers = developers;
        this.skills = skills;
    }

    @GetMapping("/developers")
    List<DeveloperView> developers() {
        return developers.findAllByOrderByIdAsc().stream().map(DeveloperView::from).toList();
    }

    @GetMapping("/developers/{id}")
    DeveloperView developer(@PathVariable long id) {
        return developers.findById(id).map(DeveloperView::from).orElseThrow(() -> missing("Developer"));
    }

    @GetMapping("/skills")
    List<SkillView> skills() {
        return skills.findAllByOrderByIdAsc().stream().map(SkillView::from).toList();
    }

    @GetMapping("/skills/{id}")
    SkillView skill(@PathVariable long id) {
        return skills.findById(id).map(SkillView::from).orElseThrow(() -> missing("Skill"));
    }
}
