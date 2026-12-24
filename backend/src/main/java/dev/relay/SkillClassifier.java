package dev.relay;

import java.util.Set;

interface SkillClassifier {
    Set<String> classify(String title);
}
