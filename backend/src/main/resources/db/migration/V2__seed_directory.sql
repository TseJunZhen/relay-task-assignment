INSERT INTO skills (id, name) VALUES (1, 'Frontend'), (2, 'Backend');
INSERT INTO developers (id, name) VALUES (1, 'Alice'), (2, 'Bob'), (3, 'Carol'), (4, 'Dave');

INSERT INTO developer_skills (developer_id, skill_id)
VALUES (1, 1), (2, 2), (3, 1), (3, 2), (4, 2);
