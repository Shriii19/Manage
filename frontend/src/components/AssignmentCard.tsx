import { useEffect, useState } from 'react'
import { errorMessage, historyFor, type Activity, type Assignment } from '../lib/api.ts'
import { deadlineLabel, formatDate, getStatus } from '../lib/assignment-view.ts'
import { Icon } from './Icon.tsx'
import { Modal } from './Modal.tsx'

export function AssignmentCard({
  item,
  canManage,
  pending,
  today,
  onEdit,
  onArchive,
  onToggle,
  onDelete,
  onDetails,
}: {
  item: Assignment
  canManage: boolean
  pending: boolean
  today: string
  onEdit: () => void
  onArchive: () => void
  onToggle: () => void
  onDelete: () => void
  onDetails: () => void
}) {
  const status = getStatus(item, today)
  return (
    <article className={'assignment-card card-' + status} aria-label={item.projectName} aria-busy={pending}>
      <div className="card-title">
        {canManage && !item.archivedAt && (
          <button
            className="mark icon-button"
            disabled={pending}
            onClick={onToggle}
            role="checkbox"
            aria-checked={Boolean(item.completedAt)}
            aria-label={(item.completedAt ? 'Reopen ' : 'Complete ') + item.projectName}
          >
            <Icon name={pending ? 'clock' : item.completedAt ? 'circleCheck' : 'check'} size={18} />
          </button>
        )}
        <div>
          <h2>
            <button className="title-button" onClick={onDetails}>
              {item.projectName}
            </button>
          </h2>
          {item.tasks.length > 0 && (
            <div className="card-tags">
              {item.tasks.slice(0, 3).join(' · ')}
              {item.tasks.length > 3 ? ' +' + (item.tasks.length - 3) : ''}
            </div>
          )}
        </div>
      </div>
      <div className="card-people">
        <span className="mini-avatar" aria-hidden="true">
          {item.assignees[0]?.name.slice(0, 1).toUpperCase() || '–'}
        </span>
        {item.assignees.map((p) => p.name).join(', ') || 'Unassigned'}
      </div>
      <span className={'priority priority-' + item.priority}>
        <span aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {item.priority}
      </span>
      <div className="card-deadline">
        <span className={'chip status-' + status}>{deadlineLabel(item, today)}</span>
        <time dateTime={item.deadline}>{formatDate(item.deadline)}</time>
      </div>
      <div className="actions">
        {canManage && (
          <>
            {!item.archivedAt && (
              <button
                className="card-action"
                disabled={pending}
                onClick={onEdit}
                aria-label={'Edit ' + item.projectName}
                title="Edit"
              >
                <Icon name="edit" />
                Edit
              </button>
            )}
            <button
              className="card-action"
              disabled={pending}
              onClick={onArchive}
              aria-label={(item.archivedAt ? 'Restore ' : 'Archive ') + item.projectName}
              title={item.archivedAt ? 'Restore' : 'Archive'}
            >
              <Icon name={item.archivedAt ? 'restore' : 'archive'} />
              {item.archivedAt ? 'Restore' : 'Archive'}
            </button>
            {item.archivedAt && (
              <button
                className="card-action text-danger"
                disabled={pending}
                onClick={onDelete}
                aria-label={'Delete ' + item.projectName}
                title="Delete permanently"
              >
                <Icon name="trash" />
                Delete
              </button>
            )}
          </>
        )}
      </div>
    </article>
  )
}

export function AssignmentDetails({ item, onClose }: { item: Assignment; onClose: () => void }) {
  const [events, setEvents] = useState<Activity[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    historyFor(item)
      .then((data) => {
        if (active) setEvents(data)
      })
      .catch((e) => {
        if (active) setError(errorMessage(e))
      })
    return () => {
      active = false
    }
  }, [item, attempt])
  const names: Record<string, string> = {
    projectName: 'Title',
    tasks: 'Categories',
    personIds: 'People',
    notes: 'Notes',
    assignDate: 'Start date',
    deadline: 'Deadline',
    priority: 'Priority',
  }
  return (
    <Modal title={item.projectName} onClose={onClose}>
      <div className="details">
        <p>
          {item.priority} priority · {item.completedAt ? 'Completed' : 'Unfinished'}
        </p>
        <strong>
          Start {formatDate(item.assignDate)} · Due {formatDate(item.deadline)}
        </strong>
        <p>{item.assignees.map((p) => p.name).join(', ') || 'Unassigned'}</p>
        <p>{item.tasks.join(' · ')}</p>
        <h3>Notes</h3>
        <p className="full-notes">{item.notes || 'No notes yet.'}</p>
        <h3>Activity</h3>
        {error ? (
          <div>
            <p className="error" role="alert">
              {error}
            </p>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setError('')
                setEvents(null)
                setAttempt((value) => value + 1)
              }}
            >
              Retry activity
            </button>
          </div>
        ) : !events ? (
          <p>Loading activity…</p>
        ) : !events.length ? (
          <p>No recorded changes yet.</p>
        ) : (
          events.map((e) => (
            <div className="event" key={e.id}>
              <strong>
                {e.action} · {e.actor || 'Former account'}
              </strong>
              <p>{e.fields.map((field) => names[field] ?? field).join(', ')}</p>
              <small>{new Date(e.createdAt).toLocaleString()}</small>
            </div>
          ))
        )}
      </div>
    </Modal>
  )
}
