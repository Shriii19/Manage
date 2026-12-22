import type { Assignment, AssignmentInput, AssignmentPatch } from './api.ts'

export function preference(key: string) {
  try {
    return localStorage.getItem('project-assignments-' + key)
  } catch {
    return null
  }
}
export function remember(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem('project-assignments-' + key)
    else localStorage.setItem('project-assignments-' + key, value)
  } catch {
    /* Preferences are optional in private browsing. */
  }
}
export function mergeById<T extends { id: string }>(current: T[], added: T[]) {
  const rows = new Map(current.map((item) => [item.id, item]))
  for (const item of added) rows.set(item.id, item)
  return Array.from(rows.values())
}
export function changesFrom(item: Assignment, form: AssignmentInput): AssignmentPatch {
  const patch: AssignmentPatch = {}
  for (const key of ['projectName', 'assignDate', 'deadline', 'notes'] as const) {
    if (item[key] !== form[key]) patch[key] = form[key]
  }
  if (item.priority !== form.priority) patch.priority = form.priority
  const equal = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))
  if (
    !equal(
      item.assignees.map((p) => p.id),
      form.personIds,
    )
  )
    patch.personIds = form.personIds
  if (!equal(item.tasks, form.tasks)) patch.tasks = form.tasks
  return patch
}
export function csvFor(rows: Assignment[]) {
  const escape = (s: string) => {
    const safe = /^[=+@-]/.test(s.trimStart()) ? "'" + s : s
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return [
    ['Project', 'Assignees', 'Priority', 'Start', 'Deadline', 'Completed', 'Workstreams', 'Notes'],
    ...rows.map((item) => [
      item.projectName,
      item.assignees.map((p) => p.name).join(', '),
      item.priority,
      item.assignDate,
      item.deadline,
      item.completedAt ?? '',
      item.tasks.join(', '),
      item.notes,
    ]),
  ]
    .map((fields) => fields.map(escape).join(','))
    .join('\r\n')
}
export function exportCsv(rows: Assignment[]) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', csvFor(rows)], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'assignments.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
