import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon.tsx'
import { Modal } from '../components/Modal.tsx'
import {
  addPerson,
  createTeam,
  deleteTeam,
  errorMessage,
  removePerson,
  changeTeam,
  listMembers,
  grantAccess,
  changeRole,
  linkPerson,
  removeMember,
  transfer,
  listInvites,
  inviteMember,
  cancelInvite,
  type Person,
  type Team,
  type Invitation,
  type Member,
} from '../lib/api.ts'

type Props = {
  teams: Team[]
  team: Team | null
  people: Person[]
  userId: string
  loading: boolean
  select: (id: string) => void
  created: (team: Team) => void
  removed: () => void
  changed: (team: Team) => void
  personAdded: (person: Person) => void
  personRemoved: (id: string) => void
}
type Panel = 'create' | 'people' | 'access' | 'settings'
const titles = {
  create: 'Create a team',
  people: 'People',
  access: 'Members & permissions',
  settings: 'Team settings',
}
export function TeamBar(props: Props) {
  const { team, teams, people, userId } = props
  const [panel, setPanel] = useState<Panel | null>(null)
  const [name, setName] = useState('')
  const [zone, setZone] = useState(team?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [email, setEmail] = useState('')
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invitation[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const personField = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLDetailsElement>(null)
  const owner = team?.role === 'owner'
  const manage = owner || team?.role === 'manager'
  const zones = Array.from(new Set(['UTC', zone, ...Intl.supportedValuesOf('timeZone')]))
  function open(next: Panel | null) {
    if (next && menu.current?.open) {
      menu.current.open = false
      menu.current.querySelector<HTMLElement>('summary')?.focus()
    }
    setPanel(next)
    setError('')
    setNotice('')
    setEmail('')
    setName(next === 'settings' ? (team?.name ?? '') : '')
    setZone(next === 'settings' && team ? team.timeZone : Intl.DateTimeFormat().resolvedOptions().timeZone)
    if (next === 'access') void run(refresh)
  }
  useEffect(() => {
    if (panel === 'people' && !busy) personField.current?.focus()
  }, [panel, busy])
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target) && menu.current)
        menu.current.open = false
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  async function refresh() {
    if (!team) return
    const [accounts, links] = await Promise.all([
      listMembers(team.id),
      manage ? listInvites(team.id) : Promise.resolve([]),
    ])
    setMembers(accounts)
    setInvites(links)
    const me = accounts.find((m) => m.userId === userId)
    if (me) props.changed({ ...team, role: me.role, personId: me.personId })
  }
  function access(action: () => Promise<unknown>) {
    void run(async () => {
      await action()
      setEmail('')
      await refresh()
      setNotice('Members and invitations updated.')
    })
  }
  async function save() {
    if (!name.trim()) throw new Error(panel === 'people' ? 'Enter a person’s name.' : 'Enter a team name.')
    if (panel === 'create') props.created(await createTeam(name.trim()))
    if (!team) return
    if (panel === 'people') {
      props.personAdded(await addPerson(team.id, name.trim()))
      setName('')
      setNotice('Person added.')
      return
    }
    if (panel === 'settings') {
      const updated = await changeTeam(team.id, name.trim(), zone)
      props.changed({ ...team, ...updated })
    }
    open(null)
  }
  return (
    <>
      <div className="team-bar">
        {team && (
          <select value={team.id} aria-label="Team" onChange={(e) => props.select(e.target.value)}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        {!team && (
          <button className="btn btn-primary" onClick={() => open('create')}>
            <Icon name="plus" size={16} />
            Create your team
          </button>
        )}
        {team && (
          <>
            <details
              ref={menu}
              className="team-menu"
              onKeyDown={(event) => {
                if (event.key === 'Escape' && menu.current?.open) {
                  event.stopPropagation()
                  menu.current.open = false
                  menu.current.querySelector<HTMLElement>('summary')?.focus()
                }
              }}
            >
              <summary className="btn btn-secondary">Team settings</summary>
              <div className="team-menu-items">
                <button className="text-button" disabled={props.loading} onClick={() => open('people')}>
                  People · {people.length}
                </button>
                <button className="text-button" onClick={() => open('access')}>
                  Members & permissions
                </button>
                {owner && (
                  <button className="text-button" onClick={() => open('settings')}>
                    Team name & time zone
                  </button>
                )}
                <button className="text-button" onClick={() => open('create')}>
                  Create another team
                </button>
              </div>
            </details>
          </>
        )}
      </div>
      {panel && (
        <Modal
          title={titles[panel]}
          busy={busy}
          compact={panel === 'create' || panel === 'settings'}
          onClose={() => open(null)}
        >
          {error && (
            <div>
              <p role="alert" className="error">
                {error}
              </p>
              {panel === 'access' && (
                <button className="btn btn-secondary" disabled={busy} onClick={() => void run(refresh)}>
                  Refresh members and invitations
                </button>
              )}
            </div>
          )}
          {notice && (
            <p role="status" className="notice">
              {notice}
            </p>
          )}
          <fieldset disabled={busy} className="form-fieldset">
            {(panel === 'create' || panel === 'settings') && (
              <form
                className="form"
                onSubmit={(e) => {
                  e.preventDefault()
                  void run(save)
                }}
              >
                <label className="field">
                  Team name
                  <input
                    required
                    data-autofocus
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      setError('')
                    }}
                    maxLength={120}
                  />
                </label>
                {panel === 'settings' && (
                  <label className="field">
                    Team time zone
                    <select value={zone} onChange={(e) => setZone(e.target.value)}>
                      {zones.map((z) => (
                        <option key={z}>{z}</option>
                      ))}
                    </select>
                  </label>
                )}
                <button className="btn btn-primary">
                  {panel === 'create' ? 'Create team' : 'Save changes'}
                </button>
              </form>
            )}
            {team && panel === 'settings' && (
              <button
                className="text-button text-danger"
                onClick={() => {
                  if (
                    window.confirm(
                      'Permanently delete ' +
                        team.name +
                        ' and all its assignments, history and team access? This cannot be undone.',
                    )
                  )
                    void run(async () => {
                      await deleteTeam(team.id)
                      props.removed()
                    })
                }}
              >
                Delete team
              </button>
            )}
            {team && panel === 'people' && (
              <>
                <p>
                  These people can be assigned work. To invite someone to use the app, open Members &amp;
                  permissions in Team settings.
                </p>
                {manage && (
                  <form
                    className="inline-actions"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void run(save)
                    }}
                  >
                    <input
                      ref={personField}
                      data-autofocus
                      required
                      aria-label="New person name"
                      value={name}
                      placeholder="Person’s name"
                      maxLength={80}
                      onChange={(e) => {
                        setError('')
                        setName(e.target.value)
                      }}
                    />
                    <button className="btn btn-primary">Add person</button>
                  </form>
                )}
                {people.length === 0 && <p>No people added yet. You can still add assignments.</p>}
                <div>
                  {people.map((person) => (
                    <div key={person.id} className="person-row">
                      <strong>{person.name}</strong>
                      {manage && (
                        <button
                          className="text-button text-danger"
                          aria-label={'Remove ' + person.name}
                          onClick={() => {
                            if (
                              window.confirm(
                                'Remove ' +
                                  person.name +
                                  ' from all assignments? Account access stays unchanged.',
                              )
                            )
                              void run(async () => {
                                await removePerson(team.id, person.id)
                                props.personRemoved(person.id)
                              })
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
            {team && panel === 'access' && (
              <>
                <p>
                  Members can read team work. Managers can also edit work and add members. Only the owner can
                  link names, change roles or transfer ownership.
                </p>
                {manage && (
                  <form
                    className="form"
                    onSubmit={(e) => {
                      e.preventDefault()
                      access(() => inviteMember(team.id, email.trim()))
                    }}
                  >
                    <label className="field">
                      Invite someone by email
                      <input
                        value={email}
                        type="email"
                        required
                        placeholder="name@example.com"
                        onChange={(e) => {
                          setEmail(e.target.value)
                          setError('')
                        }}
                      />
                    </label>
                    <div className="inline-actions">
                      <button className="btn btn-primary">Create invite link</button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={!email.trim()}
                        onClick={() => {
                          if (
                            window.confirm('Give ' + email + ' immediate member access to ' + team.name + '?')
                          )
                            access(() => grantAccess(team.id, email.trim()))
                        }}
                      >
                        Add existing account
                      </button>
                    </div>
                    <small>
                      No email is sent automatically. Copy and share the link with the invited person. They
                      must sign in with that email. Links expire in seven days. Creating a new link replaces
                      the old one.
                    </small>
                  </form>
                )}
                {manage && <h3>Pending invitations</h3>}
                {manage && !busy && !error && !invites.length && <p>No pending invitations.</p>}
                {invites.map((invite) => {
                  const url = location.origin + '/#invite=' + invite.id
                  return (
                    <div className="form" key={invite.id}>
                      <label className="field">
                        Invitation for {invite.email}
                        <input readOnly value={url} onFocus={(e) => e.target.select()} />
                      </label>
                      <div className="inline-actions">
                        <button
                          className="text-button"
                          onClick={() =>
                            void run(async () => {
                              await navigator.clipboard.writeText(url)
                              setNotice('Link copied.')
                            })
                          }
                        >
                          Copy link
                        </button>
                        <button
                          className="text-button text-danger"
                          onClick={() => access(() => cancelInvite(team.id, invite.id))}
                        >
                          Revoke link
                        </button>
                      </div>
                    </div>
                  )
                })}
                <h3>Team members</h3>
                {members.map((m) => {
                  const self = m.userId === userId
                  return (
                    <section className="account-row" aria-label={m.name + ' membership'} key={m.userId}>
                      <strong>
                        {m.name}
                        {self ? ' (you)' : ''} · {m.role}
                      </strong>
                      <small>{m.email}</small>
                      {owner && (
                        <label className="field">
                          Name used on assignments
                          <select
                            value={m.personId ?? ''}
                            onChange={(e) => {
                              const value = e.target.value
                              access(() => linkPerson(team.id, m.userId, value || null))
                            }}
                          >
                            <option value="">Not linked to a person</option>
                            {people.map((p) => (
                              <option
                                key={p.id}
                                value={p.id}
                                disabled={members.some(
                                  (other) => other.userId !== m.userId && other.personId === p.id,
                                )}
                              >
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <div className="inline-actions">
                        {owner && !self && (
                          <>
                            <button
                              className="text-button"
                              onClick={() => {
                                const role = m.role === 'member' ? 'manager' : 'member'
                                if (window.confirm('Make ' + m.name + ' a ' + role + '?'))
                                  access(() => changeRole(team.id, m.userId, role))
                              }}
                            >
                              Make {m.role === 'member' ? 'manager' : 'member'}
                            </button>
                            <button
                              className="text-button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    'Transfer ownership to ' + m.email + '? You will become a manager.',
                                  )
                                )
                                  access(() => transfer(team.id, m.userId))
                              }}
                            >
                              Transfer ownership
                            </button>
                          </>
                        )}
                        {m.role !== 'owner' && (owner || self || (manage && m.role === 'member')) && (
                          <button
                            className="text-button text-danger"
                            onClick={() => {
                              if (
                                !window.confirm(
                                  'Remove ' + m.email + ' from this team? Assigned names will remain.',
                                )
                              )
                                return
                              if (self)
                                void run(async () => {
                                  await removeMember(team.id, m.userId)
                                  props.removed()
                                })
                              else access(() => removeMember(team.id, m.userId))
                            }}
                          >
                            {self ? 'Leave team' : 'Remove access'}
                          </button>
                        )}
                      </div>
                    </section>
                  )
                })}
              </>
            )}
          </fieldset>
        </Modal>
      )}
    </>
  )
}
