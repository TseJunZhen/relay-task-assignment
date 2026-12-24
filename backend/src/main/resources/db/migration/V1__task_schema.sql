CREATE TABLE skills (
    id BIGINT PRIMARY KEY,
    name ${texttype}(60) NOT NULL UNIQUE
);

CREATE TABLE developers (
    id BIGINT PRIMARY KEY,
    name ${texttype}(100) NOT NULL
);

CREATE TABLE developer_skills (
    developer_id BIGINT NOT NULL REFERENCES developers(id),
    skill_id BIGINT NOT NULL REFERENCES skills(id),
    PRIMARY KEY (developer_id, skill_id)
);

CREATE TABLE tasks (
    id BIGINT ${identityclause} PRIMARY KEY,
    parent_id BIGINT REFERENCES tasks(id),
    title ${texttype}(500) NOT NULL,
    assignee_id BIGINT REFERENCES developers(id),
    status ${texttype}(20) NOT NULL,
    skill_source ${texttype}(10) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT ck_task_title CHECK (TRIM(title) <> ''),
    CONSTRAINT ck_task_status CHECK (status IN ('TODO', 'IN_PROGRESS', 'DONE')),
    CONSTRAINT ck_task_source CHECK (skill_source IN ('MANUAL', 'AI')),
    CONSTRAINT ck_task_not_self CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX ix_tasks_parent_status ON tasks(parent_id, status);
CREATE INDEX ix_tasks_assignee ON tasks(assignee_id);

CREATE TABLE task_skills (
    task_id BIGINT NOT NULL REFERENCES tasks(id),
    skill_id BIGINT NOT NULL REFERENCES skills(id),
    PRIMARY KEY (task_id, skill_id)
);
