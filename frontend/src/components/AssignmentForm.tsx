import { useRef, useState, type FormEvent } from 'react'
import { changesFrom } from '../lib/workspace.ts'
import {
  addPerson,
  ApiError,
  listAssignments,
  createAssignment,
  errorMessage,
  updateAssignment,
  type Assignment,
  type Person,
  type Priority,
} from '../lib/api.ts'
import { Modal } from './Modal.tsx'

const TASK_OPTIONS = ['Frontend', 'Backend', 'API', 'Admin', 'QA', 'DevOps', 'Database', 'UI/UX']

export function AssignmentForm({
  teamId,
  people,
  assignment,
  onClose,
  onSaved,
  today,
  onPerson,
}: {
  today: string
  onPerson: (p: Person) => void
  teamId: string
  people: Person[]
  assignment: Assignment | null
  onClose: () => void
  onSaved: (assignment: Assignment) => void
}) {
  const [form, setForm] = useState(() => ({
    projectName: assignment?.projectName ?? '',
    personIds: assignment?.assignees.map((person) => person.id) ?? [],
    assignDate: assignment?.assignDate ?? today,
    deadline: assignment?.deadline ?? '',
    priority: assignment?.priority ?? ('Medium' as Priority),
    tasks: assignment?.tasks.filter((task) => TASK_OPTIONS.includes(task)) ?? [],
    customTasks: assignment?.tasks.filter((task) => !TASK_OPTIONS.includes(task)).join(', ') ?? '',
    notes: assignment?.notes ?? '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [moreDetails, setMoreDetails] = useState(false)

  const [person, setPerson] = useState('')
  const [sourceKey] = useState(() => 'create:' + crypto.randomUUID())
  const [latest, setLatest] = useState<Assignment | null>(null)
  const [expired, setExpired] = useState(false)
  const initial = useRef(form)
  function close() {
    if (
      (!person.trim() && JSON.stringify(form) === JSON.stringify(initial.current)) ||
      window.confirm('Discard your unsaved changes?')
    )
      onClose()
  }
  async function add() {
    if (!person.trim()) {
      setError('Enter a person’s name.')
      return
    }
    if (form.personIds.length >= 50) {
      setError('Select up to 50 people.')
      return
    }
    setBusy(true)
    try {
      const saved = await addPerson(teamId, person.trim())
      onPerson(saved)
      setPerson('')
      update('personIds', [...form.personIds, saved.id])
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setError('')
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const useLatest = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'merge'
    if (latest && !useLatest) {
      setError('Review the current version below before applying your changes.')
      return
    }
    if (person.trim()) {
      setError('Add the new person or clear the name before saving.')
      return
    }
    const tasks = [
      ...new Set([
        ...form.tasks,
        ...form.customTasks
          .split(',')
          .map((task) => task.trim())
          .filter(Boolean),
      ]),
    ]
    if (!form.projectName.trim()) {
      setError('Enter a title.')
      return
    }
    if (tasks.length > 30) {
      setError('Use up to 30 categories. Open More details to change them.')
      return
    }
    if (tasks.some((task) => task.length > 60)) {
      setError('Each category must be 60 characters or fewer. Open More details to change it.')
      return
    }
    if (form.personIds.length > 50) {
      setError('Assign no more than 50 people.')
      return
    }
    if (form.deadline < form.assignDate) {
      setMoreDetails(true)
      setError('The deadline must be on or after the start date.')
      return
    }
    setBusy(true)
    setExpired(false)
    setError('')
    try {
      const input = {
        projectName: form.projectName.trim(),
        personIds: form.personIds,
        assignDate: form.assignDate,
        deadline: form.deadline,
        priority: form.priority,
        tasks,
        notes: form.notes.trim(),
      }
      if (!assignment) {
        onSaved(await createAssignment(teamId, { ...input, sourceKey }))
        return
      }
      const patch = changesFrom(assignment, input)
      if (!Object.keys(patch).length) {
        onClose()
        return
      }
      onSaved(await updateAssignment(latest ?? assignment, patch))
    } catch (err) {
      setExpired(err instanceof ApiError && err.status === 401)
      setError(errorMessage(err, 'Could not save this assignment. Please try again.'))
      if (assignment && err instanceof ApiError && err.status === 409) {
        try {
          const current = (await listAssignments(teamId)).find((item) => item.id === assignment.id)
          setLatest(current ?? null)
          if (!current) setError('This assignment has been archived or removed. Your draft is still here.')
        } catch {
          setError('Could not load the latest version. Retry to compare changes.')
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={assignment ? 'Edit assignment' : 'Add assignment'}
      description="Give it a title and deadline. You can assign someone now or later."
      onClose={close}
      busy={busy}
    >
      <form
        className="form assignment-form"
        onSubmit={submit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement).id === 'inline-person') {
            e.preventDefault()
            void add()
          }
        }}
      >
        <fieldset className="form-fieldset" disabled={busy}>
          <label className="field">
            <span>
              Title <span className="required">*</span>
            </span>
            <input
              data-autofocus
              value={form.projectName}
              onChange={(event) => update('projectName', event.target.value)}
              placeholder="e.g. Website redesign"
              maxLength={160}
              required
            />
          </label>
          <label className="field">
            <span>
              Deadline <span className="required">*</span>
            </span>
            <input
              type="date"
              value={form.deadline}
              min={form.assignDate}
              onChange={(event) => update('deadline', event.target.value)}
              required
            />
          </label>
          <fieldset className="task-box">
            <legend>
              Assign to <span className="selection-count">{form.personIds.length} selected</span>
            </legend>

            {people.length === 0 ? (
              <p className="field-hint">Unassigned. You can add someone later.</p>
            ) : (
              <div className="task-grid">
                {people.map((person) => (
                  <label className="task-option" key={person.id}>
                    <input
                      type="checkbox"
                      checked={form.personIds.includes(person.id)}
                      onChange={() =>
                        update(
                          'personIds',
                          form.personIds.includes(person.id)
                            ? form.personIds.filter((id) => id !== person.id)
                            : [...form.personIds, person.id],
                        )
                      }
                    />
                    <span className="mini-avatar" aria-hidden="true">
                      {person.name.charAt(0).toUpperCase()}
                    </span>
                    <span>{person.name}</span>
                  </label>
                ))}
              </div>
            )}
            <details className="inline-person-details">
              <summary>Add a new person</summary>
              <div className="inline-actions">
                <input
                  id="inline-person"
                  aria-label="New person name"
                  placeholder="New person’s name"
                  value={person}
                  maxLength={80}
                  onChange={(e) => {
                    setError('')
                    setPerson(e.target.value)
                  }}
                />
                <button className="btn btn-secondary" type="button" onClick={add}>
                  Add person
                </button>
              </div>
              <small className="field-hint">
                Saves this person to the team. Invite them separately to give them access.
              </small>
            </details>
          </fieldset>
          <details
            className="assignment-more"
            open={moreDetails}
            onToggle={(e) => setMoreDetails(e.currentTarget.open)}
          >
            <summary>
              More details <span className="optional">Optional</span>
            </summary>
            <div className="form">
              <div className="field-row">
                <label className="field">
                  <span>
                    Start date <span className="required">*</span>
                  </span>
                  <input
                    type="date"
                    value={form.assignDate}
                    onChange={(event) => update('assignDate', event.target.value)}
                    required
                  />
                </label>
              </div>
              <label className="field">
                <span>Priority</span>
                <select
                  value={form.priority}
                  onChange={(event) => update('priority', event.target.value as Priority)}
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
              </label>
              <fieldset className="task-box">
                <legend>
                  Categories <span className="optional">Optional</span>
                </legend>
                <div className="task-grid task-grid-tags">
                  {TASK_OPTIONS.map((task) => (
                    <label className="task-option" key={task}>
                      <input
                        type="checkbox"
                        checked={form.tasks.includes(task)}
                        onChange={() =>
                          update(
                            'tasks',
                            form.tasks.includes(task)
                              ? form.tasks.filter((value) => value !== task)
                              : [...form.tasks, task],
                          )
                        }
                      />
                      <span>{task}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                <span>
                  Other categories <span className="optional">Optional</span>
                </span>
                <input
                  value={form.customTasks}
                  onChange={(event) => update('customTasks', event.target.value)}
                  placeholder="e.g. Research, accessibility"
                />
                <small className="field-hint">Separate tags with commas.</small>
              </label>
              <label className="field">
                <span>
                  Notes <span className="optional">Optional</span>
                </span>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) => update('notes', event.target.value)}
                  maxLength={5000}
                  placeholder="Add context, useful links, or anything the team should know."
                />
              </label>
            </div>
          </details>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {expired && (
            <a href="/" target="_blank" rel="noopener">
              Sign in in another tab, then retry here
            </a>
          )}
          {latest && (
            <div className="notice">
              <strong>Current saved version</strong>
              <p>
                {latest.projectName} · {latest.priority} · {latest.assignDate} – {latest.deadline}
              </p>
              <p>
                {latest.assignees.map((p) => p.name).join(', ') || 'Unassigned'} · {latest.tasks.join(', ')}
              </p>
              <p>{latest.notes || 'No notes'}</p>
              <p>
                Applying your changes replaces only fields you edited, including any that someone else also
                changed.
              </p>
            </div>
          )}
          <div className="form-footer">
            <button className="btn btn-secondary" type="button" onClick={close}>
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" value={latest ? 'merge' : 'save'}>
              {busy
                ? 'Saving…'
                : latest
                  ? 'Apply my changes'
                  : assignment
                    ? 'Save changes'
                    : 'Add assignment'}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}
