-- Read-only review after migration 0002. Never guess identity from the displayed name.
-- Historical single-account assignments may have collapsed into the same named person.
SELECT a.team_id, p.id AS person_id, p.name,
       array_agg(DISTINCT a.assignee_id) AS original_accounts,
       array_agg(a.id) AS assignments_to_check
FROM public.assignments AS a
JOIN public.team_people AS p ON p.id = a.person_id AND p.team_id = a.team_id
JOIN public.assignment_people AS ap ON ap.assignment_id = a.id AND ap.person_id = p.id
WHERE a.assignee_id IS NOT NULL
GROUP BY a.team_id, p.id, p.name
HAVING count(DISTINCT a.assignee_id) > 1;
