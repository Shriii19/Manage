import { useState, useEffect, useMemo } from 'react'
import {
  acceptInvite,
  deleteAssignment,
  errorMessage,
  getMe,
  listAssignments,
  listPeople,
  updateAssignment,
  type Assignment,
  type Team,
  type Person,
  type Priority,
} from './lib/api.ts'
import {
  dueMatches,
  filterAssignments,
  getStatus,
  todayYmd,
  type DueFilter,
  type SortOrder,
  type StatusFilter,
} from './lib/assignment-view.ts'
import { preference, remember, mergeById, exportCsv } from './lib/workspace.ts'
import { AssignmentCard, AssignmentDetails } from './components/AssignmentCard.tsx'
import { AssignmentForm } from './components/AssignmentForm.tsx'
import { Modal } from './components/Modal.tsx'
import { Icon } from './components/Icon.tsx'
import { TeamBar } from './team/TeamBar.tsx'
import { LegacyImportBanner } from './team/LegacyImportBanner.tsx'

const filters = ['all', 'today', 'completed'] as const
const labels = {
  all: 'All',
  open: 'Upcoming',
  overdue: 'Overdue',
  today: 'Today',
  completed: 'Done',
}
const statuses: Record<string, string> = {
  all: 'All assignments',
  open: 'Unfinished and due after today',
  overdue: 'Unfinished and overdue',
  today: 'Unfinished and due today',
  completed: 'Completed',
}
const sorts = {
  deadline: 'Deadline first',
  priority: 'Priority first',
  newest: 'Newest first',
  name: 'Title A–Z',
}
type View = 'grid' | 'list'

function useRows<T>(teamId: string | undefined, load: (id: string) => Promise<T[]>) {
  const [rows, set] = useState<T[]>([])
  const [revision, refresh] = useState(0)
  const [error, setError] = useState('')
  const [loading, busy] = useState(Boolean(teamId))
  useEffect(() => {
    if (!teamId) return
    let active = true
    load(teamId)
      .then((data) => {
        if (active) set(data)
      })
      .catch((e) => {
        if (active) setError(errorMessage(e))
      })
      .finally(() => {
        if (active) busy(false)
      })
    return () => {
      active = false
    }
  }, [teamId, load, revision])
  function retry() {
    busy(true)
    setError('')
    refresh((n) => n + 1)
  }
  return { rows, set, loading, error, retry }
}
const archivedRows = (id: string) => listAssignments(id, true)

export default function App({ userId }: { userId: string }) {
  const [teams, setTeams] = useState<Team[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, retry] = useState(0)
  const [invite, setInvite] = useState(() =>
    /^#invite=[a-f0-9-]{36}$/i.test(location.hash) ? location.hash.slice(8) : '',
  )
  const [joining, setJoining] = useState(false)
  const [inviteError, setInviteError] = useState('')
  useEffect(() => {
    let alive = true
    getMe()
      .then((me) => {
        if (!alive) return
        const saved = preference('active-team')
        setTeams(me.teams)
        setActive(me.teams.find((t) => t.id === saved)?.id ?? me.teams[0]?.id ?? null)
      })
      .catch((e) => {
        if (alive) setError(errorMessage(e))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [reload])
  function select(id: string | null) {
    setActive(id)
    remember('active-team', id)
  }
  function refresh() {
    setLoading(true)
    setError('')
    retry((n) => n + 1)
  }
  function dismiss() {
    history.replaceState(null, '', location.pathname)
    setInvite('')
  }
  async function join() {
    setJoining(true)
    try {
      const result = await acceptInvite(invite)
      select(result.teamId)
      dismiss()
      refresh()
    } catch (e) {
      setInviteError(errorMessage(e))
    } finally {
      setJoining(false)
    }
  }
  if (loading)
    return (
      <main className="state-panel" role="status">
        Opening workspace…
      </main>
    )
  if (error)
    return (
      <main className="state-panel">
        <h2>Workspace unavailable</h2>
        <p className="error" role="alert">
          {error}
        </p>
        <button className="btn btn-primary" onClick={refresh}>
          Retry connection
        </button>
      </main>
    )
  const team = teams.find((t) => t.id === active) ?? null
  return (
    <>
      {invite && (
        <div className="notice inline-actions">
          <strong>You have a team invitation.</strong>
          <button disabled={joining} className="btn btn-primary" onClick={join}>
            Accept invitation
          </button>
          <button className="text-button" disabled={joining} onClick={dismiss}>
            Dismiss
          </button>
          {inviteError && <span role="alert">{inviteError}</span>}
        </div>
      )}
      <Board
        key={active ?? 'empty'}
        {...{ team, userId, teams, select }}
        created={(next) => {
          setTeams((old) => [...old, next])
          select(next.id)
        }}
        changed={(next) => setTeams((old) => old.map((t) => (t.id === next.id ? next : t)))}
        removed={() => {
          const left = teams.filter((t) => t.id !== active)
          setTeams(left)
          select(left[0]?.id ?? null)
        }}
      />
    </>
  )
}
type BoardProps = {
  team: Team | null
  teams: Team[]
  userId: string
  select: (id: string) => void
  created: (team: Team) => void
  changed: (team: Team) => void
  removed: () => void
}
function Board(props: BoardProps) {
  const { team } = props
  const manage = team?.role === 'owner' || team?.role === 'manager'
  const [archive, setArchive] = useState(false)
  const people = useRows(team?.id, listPeople)
  const work = useRows(team?.id, archive ? archivedRows : listAssignments)
  const [status, setStatus] = useState<StatusFilter | 'today'>('all')
  const [search, setSearch] = useState('')
  const [person, setPerson] = useState('')
  const [priority, setPriority] = useState<Priority | 'all'>('all')
  const [due, setDue] = useState<DueFilter>('any')
  const [sort, setSort] = useState<SortOrder>(() => {
    const sort = preference('sort')
    return sort && Object.prototype.hasOwnProperty.call(sorts, sort) ? (sort as SortOrder) : 'deadline'
  })
  const [view, setView] = useState<View>(() => (preference('layout') === 'grid' ? 'grid' : 'list'))
  const [options, setOptions] = useState(false)
  const [manual, setManual] = useState(false)
  const [editor, setEditor] = useState<{ item: Assignment | null } | null>(null)
  const [details, setDetails] = useState<Assignment | null>(null)
  const [target, setTarget] = useState<Assignment | null>(null)
  const [pending, setPending] = useState<string[]>([])
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState<{
    text: string
    item?: Assignment
    undo?: Assignment
  } | null>(null)
  const [now, setNow] = useState(() => new Date())
  const today = todayYmd(team?.timeZone, now)
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(tick)
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 9000)
    return () => clearTimeout(timer)
  }, [notice])
  const assigneeId = person === 'mine' ? team?.personId || 'missing' : person
  const matching = useMemo(
    () =>
      filterAssignments(work.rows, {
        search,
        status: 'all',
        priority,
        assigneeId,
        sort,
        today,
      }).filter((item) => dueMatches(item, due, today)),
    [work.rows, search, priority, assigneeId, sort, today, due],
  )
  function matches(item: Assignment, key: typeof status) {
    return (
      key === 'all' ||
      (key === 'today'
        ? dueMatches(item, 'today', today)
        : key === 'open'
          ? !item.completedAt && item.deadline > today
          : getStatus(item, today) === key)
    )
  }
  const rows = matching.filter((item) => matches(item, status))
  const filtered = !!search.trim() || priority !== 'all' || person !== '' || due !== 'any'
  const complete = work.rows.filter((item) => item.completedAt).length
  const ready = !work.loading && !work.error
  const canEdit = ready && !people.loading && !people.error
  function clear() {
    setPerson('')
    setStatus('all')
    setPriority('all')
    setSearch('')
    setDue('any')
  }
  function added(p: Person) {
    people.set((prev) => mergeById(prev, [p]).sort((a, b) => a.name.localeCompare(b.name)))
  }
  function removed(id: string) {
    people.set((prev) => prev.filter((p) => p.id !== id))
    if (person === id || (team?.personId === id && person === 'mine')) setPerson('')
    if (team?.personId === id) props.changed({ ...team, personId: null })
    work.retry()
  }
  function showArchive(value: boolean) {
    clear()
    setArchive(value)
    work.set([])
    work.retry()
    setActionError('')
    setNotice(null)
    setManual(false)
  }
  async function action(item: Assignment, kind: 'toggle' | 'archive' | 'delete') {
    setActionError('')
    setPending([item.id])
    try {
      if (kind === 'delete') {
        await deleteAssignment(item)
        work.set((prev) => prev.filter((p) => p.id !== item.id))
        setTarget(null)
        setNotice({ text: 'Permanently deleted.' })
      } else {
        const saved = await updateAssignment(
          item,
          kind === 'toggle' ? { completed: !item.completedAt } : { archived: !item.archivedAt },
        )
        work.set((prev) =>
          kind === 'toggle' ? mergeById(prev, [saved]) : prev.filter((row) => row.id !== item.id),
        )
        setNotice({
          text:
            kind === 'archive'
              ? saved.archivedAt
                ? 'Moved to archive.'
                : 'Restored to team assignments.'
              : saved.completedAt
                ? 'Assignment completed.'
                : 'Assignment reopened.',
          item: kind === 'toggle' ? saved : undefined,
          undo: kind === 'toggle' ? saved : undefined,
        })
      }
    } catch (e) {
      setActionError(errorMessage(e))
    } finally {
      setPending([])
    }
  }
  const hidden = notice?.item && !rows.some((row) => row.id === notice.item?.id)
  return (
    <main className="workspace">
      <a className="skip-link" href="#work">
        Skip to assignments
      </a>
      <TeamBar
        {...props}
        people={people.rows}
        loading={people.loading || !!people.error || !!pending.length}
        personAdded={added}
        personRemoved={removed}
      />
      {people.error && (
        <div className="error-banner" role="alert">
          People unavailable. {people.error}{' '}
          <button className="text-button" onClick={people.retry}>
            Retry people
          </button>
        </div>
      )}
      {!team ? (
        <section className="empty-state">
          <Icon name="users" size={36} />
          <h1>Start with a team</h1>
          <p>Create your team to get started. You can invite people later.</p>
        </section>
      ) : (
        <>
          <header className="page-header" id="work" tabIndex={-1}>
            <div>
              <p className="breadcrumb">{team.name}</p>
              <h1>{archive ? 'Archived assignments' : 'Assignments'}</h1>
              <p className="page-help">
                {archive
                  ? 'Restore anything you want to bring back.'
                  : manage
                    ? 'Check off completed work. Select a title for details.'
                    : 'Select an assignment to see its details.'}
              </p>
            </div>
            {manage && !archive && (
              <button
                type="button"
                className="btn btn-primary new-assignment"
                disabled={!canEdit}
                onClick={() => setEditor({ item: null })}
              >
                <Icon name="plus" />
                Add assignment
              </button>
            )}
          </header>
          {ready && !archive && (
            <div className="progress">
              <progress aria-label="Team progress" max={work.rows.length || 1} value={complete} />
              {complete} of {work.rows.length} completed
            </div>
          )}
          {manage && !archive && canEdit && (
            <LegacyImportBanner
              team={team}
              people={people.rows}
              manual={manual}
              onClose={() => setManual(false)}
              onPeopleAdded={(entries) => people.set((prev) => mergeById(prev, entries))}
              onImported={(items) =>
                work.set((prev) =>
                  mergeById(
                    prev,
                    items.filter((s) => !s.archivedAt),
                  ),
                )
              }
            />
          )}
          <div className="board-toolbar">
            <label className="board-search">
              <span className="sr-only">Search assignments</span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assignments…"
              />
            </label>
            <div className="status-tabs" role="group" aria-label="Filter by status">
              {filters.map((key) => (
                <button
                  key={key}
                  type="button"
                  title={statuses[key]}
                  aria-pressed={status === key}
                  onClick={() => setStatus(key)}
                >
                  {labels[key]} <span>{ready ? matching.filter((a) => matches(a, key)).length : '–'}</span>
                </button>
              ))}
            </div>
            <div className="toolbar-actions">
              <button
                className="btn btn-secondary"
                aria-expanded={options}
                onClick={() => setOptions(!options)}
              >
                <Icon name="filters" size={16} />
                More filters
                {priority !== 'all' ||
                person !== '' ||
                due !== 'any' ||
                status === 'open' ||
                status === 'overdue'
                  ? ' •'
                  : ''}
              </button>
              <div className="view-switch">
                {(['list', 'grid'] as const).map((v) => (
                  <button
                    className="icon-button"
                    key={v}
                    aria-pressed={v === view}
                    aria-label={v === 'grid' ? 'Grid view' : 'List view'}
                    onClick={() => {
                      remember('layout', v)
                      setView(v)
                    }}
                  >
                    <Icon name={v} />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="board-options" hidden={!options}>
            <label className="field">
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                {Object.entries(labels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Assigned to
              <select value={person} onChange={(e) => setPerson(e.target.value)}>
                <option value="">Anyone</option>
                {team.personId && <option value="mine">My work</option>}
                <option value="unassigned">Unassigned</option>
                {people.rows.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value as Priority | 'all')}>
                <option value="all">All priorities</option>
                {['High', 'Medium', 'Low'].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Due
              <select value={due} onChange={(e) => setDue(e.target.value as DueFilter)}>
                <option value="any">Any date</option>
                <option value="week">Next 7 days</option>
              </select>
            </label>
            <label className="field">
              Sort
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as SortOrder)
                  remember('sort', e.target.value)
                }}
              >
                {Object.entries(sorts).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="results">
            <span role="status">{ready ? 'Showing ' + rows.length + ' of ' + work.rows.length : ''}</span>
            {(filtered || status !== 'all') && (
              <button className="text-button" onClick={clear}>
                Clear filters
              </button>
            )}
            <button
              className="text-button"
              disabled={!!pending.length || work.loading}
              onClick={() => {
                setActionError('')
                work.retry()
              }}
            >
              Refresh
            </button>
            {archive && (
              <button className="text-button" disabled={!!pending.length} onClick={() => showArchive(false)}>
                Back to assignments
              </button>
            )}
          </div>
          {actionError && !target && (
            <p className="error-banner" role="alert">
              {actionError}
            </p>
          )}
          {work.loading ? (
            <p className="empty-state" role="status">
              Loading assignments…
            </p>
          ) : work.error ? (
            <div className="empty-state">
              <h2>Couldn’t load assignments</h2>
              <p className="error" role="alert">
                {work.error}
              </p>
              <button className="btn btn-secondary" onClick={work.retry}>
                Try again
              </button>
            </div>
          ) : !rows.length ? (
            <div className="empty-state">
              <Icon name="folder" size={32} />
              <h2>
                {filtered || status !== 'all'
                  ? 'No matching assignments'
                  : archive
                    ? 'Your archive is empty'
                    : 'No assignments yet'}
              </h2>
              {!archive && manage && !work.rows.length && (
                <p>Use Add assignment to get started. You can invite people later.</p>
              )}
            </div>
          ) : (
            <section className={'assignment-' + view} aria-label="Assignments">
              {view === 'list' && (
                <div className="column-head" aria-hidden="true">
                  <span>Assignment</span>
                  <span>Assigned to</span>
                  <span>Priority</span>
                  <span>Deadline</span>
                  <span>Actions</span>
                </div>
              )}
              {rows.map((item) => (
                <AssignmentCard
                  key={item.id}
                  item={item}
                  canManage={manage}
                  pending={!!pending.length || !canEdit}
                  today={today}
                  onEdit={() => setEditor({ item })}
                  onDetails={() => setDetails(item)}
                  onToggle={() => void action(item, 'toggle')}
                  onArchive={() => void action(item, 'archive')}
                  onDelete={() => {
                    setActionError('')
                    setTarget(item)
                  }}
                />
              ))}
            </section>
          )}
          <details className="workspace-more">
            <summary>More actions</summary>
            <footer className="workspace-footer">
              <button
                className="text-button"
                disabled={!!pending.length}
                onClick={() => showArchive(!archive)}
              >
                {archive ? 'Back to assignments' : 'View archive'}
              </button>
              <button
                className="text-button"
                disabled={!ready || !rows.length}
                onClick={() => exportCsv(rows)}
              >
                Export filtered CSV
              </button>
              {manage && !archive && (
                <button
                  className="text-button"
                  disabled={!canEdit}
                  onClick={() => {
                    setManual(true)
                    window.scrollTo({ top: 0 })
                  }}
                >
                  Import backup
                </button>
              )}
            </footer>
          </details>
          {editor && (
            <AssignmentForm
              teamId={team.id}
              assignment={editor.item}
              people={people.rows}
              today={today}
              onPerson={added}
              onClose={() => setEditor(null)}
              onSaved={(saved) => {
                work.set((prev) => mergeById(prev, [saved]))
                setEditor(null)
                setNotice({
                  text: editor.item ? 'Changes saved.' : 'Assignment created.',
                  item: saved,
                })
              }}
            />
          )}
          {details && <AssignmentDetails item={details} onClose={() => setDetails(null)} />}
          {target && (
            <Modal
              compact
              title="Delete permanently?"
              description={'“' + target.projectName + '” and its history will be lost.'}
              busy={!!pending.length}
              onClose={() => {
                setTarget(null)
                setActionError('')
              }}
            >
              {actionError && (
                <p role="alert" className="error">
                  {actionError}
                </p>
              )}
              <div className="form-footer">
                <button
                  className="btn btn-secondary"
                  disabled={!!pending.length}
                  onClick={() => {
                    setTarget(null)
                    setActionError('')
                  }}
                >
                  Keep assignment
                </button>
                <button
                  className="btn btn-danger"
                  disabled={!!pending.length}
                  onClick={() => void action(target, 'delete')}
                >
                  Delete assignment
                </button>
              </div>
            </Modal>
          )}
          {notice && (
            <div className="toast" role="status">
              <span>
                {notice.text}
                {hidden ? ' Hidden by filters.' : ''}
              </span>
              {notice.item && (
                <button
                  className="text-button"
                  onClick={() => {
                    setDetails(notice.item!)
                    setNotice(null)
                  }}
                >
                  View assignment
                </button>
              )}
              {notice.undo && (
                <button
                  className="text-button"
                  disabled={!!pending.length}
                  onClick={() => void action(notice.undo!, 'toggle')}
                >
                  Undo
                </button>
              )}
              <button
                className="icon-button"
                aria-label="Dismiss notification"
                onClick={() => setNotice(null)}
              >
                <Icon name="close" />
              </button>
            </div>
          )}
        </>
      )}
    </main>
  )
}
