import {
  addPerson,
  createAssignment,
  errorMessage,
  listPeople,
  ApiError,
  type Assignment,
  type Person,
  type Priority,
} from './api.ts'

export type LegacyEntry = {
  id: string
  projectName: string
  assignedTo?: string
  assignDate: string
  deadline: string
  priority: Priority
  tasks: string[]
  notes?: string
  description?: string
  completed: boolean
}
const keys = ['project-assignments-react-v1', 'project-assignment-tracker-v1']
const marker = (id: string) => 'manage-imported:' + id

export function parseLegacy(raw: string): LegacyEntry[] {
  const rows: unknown = JSON.parse(raw)
  if (
    !Array.isArray(rows) ||
    rows.some(
      (row) =>
        !row ||
        typeof row.id !== 'string' ||
        !row.id.trim() ||
        typeof row.projectName !== 'string' ||
        !Array.isArray(row.tasks),
    )
  )
    throw new Error('Choose an assignment backup with valid record IDs, names and tags.')
  return rows
}
export function readLegacyAssignments() {
  const entries = new Map<string, LegacyEntry>()
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key)
      if (raw)
        for (const row of parseLegacy(raw))
          if (!localStorage.getItem(marker(row.id))) entries.set(row.id, row)
    } catch {
      /* Leave unreadable data intact. */
    }
  }
  return [...entries.values()]
}
export async function importLegacyAssignments(teamId: string, people: Person[], entries: LegacyEntry[]) {
  const imported: Assignment[] = [],
    addedPeople: Person[] = [],
    remaining: LegacyEntry[] = [],
    failures: string[] = []
  const names = new Map(people.map((p) => [p.name.trim().toLowerCase(), p.id]))
  let storageWarning = false
  for (const row of entries) {
    try {
      const name = row.assignedTo?.trim() ?? ''
      const key = name.toLowerCase()
      let id = names.get(key)
      if (name && !id) {
        let person: Person | undefined
        try {
          person = await addPerson(teamId, name)
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 409)) throw err
          person = (await listPeople(teamId)).find((p) => p.name.toLowerCase() === key)
          if (!person) throw err
        }
        id = person.id
        names.set(key, id)
        addedPeople.push(person)
      }
      const saved = await createAssignment(teamId, {
        sourceKey: 'legacy:' + row.id,
        projectName: row.projectName,
        personIds: id ? [id] : [],
        assignDate: row.assignDate,
        deadline: row.deadline,
        priority: row.priority,
        tasks: row.tasks,
        notes: (row.notes ?? row.description ?? '').trim(),
        completed: row.completed ?? false,
      })
      imported.push(saved)
      // Originals remain readable by the old tracker. The server also deduplicates if this write fails.
      try {
        localStorage.setItem(marker(row.id), teamId)
      } catch {
        storageWarning = true
      }
    } catch (err) {
      remaining.push(row)
      failures.push(row.projectName + ' — ' + errorMessage(err))
    }
  }
  return { imported, addedPeople, remaining, failures, storageWarning }
}
