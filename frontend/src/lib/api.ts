import { authClient } from './auth-client.ts'

const API_URL = import.meta.env.VITE_API_URL ?? '/api'

// Neon Auth JWTs live 15 minutes; refresh a minute early so requests never race expiry.
const REFRESH_MARGIN_MS = 60_000

export type TeamRole = 'owner' | 'manager' | 'member'

export type Priority = 'Low' | 'Medium' | 'High'

export type Team = {
  id: string
  name: string
  role: TeamRole
  createdAt: string
  timeZone: string
  personId?: string | null
}

export type Me = {
  user: { id: string; email: string; name: string }
  teams: Team[]
}

export type Member = { userId: string; name: string; email: string; role: TeamRole; personId: string | null }
export type Invitation = { id: string; email: string; expiresAt: string }
export type Activity = {
  id: string
  actor: string | null
  action: string
  fields: string[]
  createdAt: string
}

/** Someone work can be assigned to: just a name within a team, no account needed. */
export type Person = { id: string; name: string; createdAt: string }

export type Assignment = {
  id: string
  teamId: string
  revision: number
  archivedAt: string | null
  projectName: string
  /** Sorted by name; empty when nobody is assigned. */
  assignees: Array<{ id: string; name: string }>
  createdBy: string | null
  assignDate: string
  deadline: string
  priority: Priority
  tasks: string[]
  notes: string
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

export type AssignmentInput = {
  projectName: string
  personIds: string[]
  assignDate: string
  deadline: string
  priority: Priority
  tasks: string[]
  notes: string
}

export type AssignmentPatch = Partial<AssignmentInput & { completed: boolean; archived: boolean }>

type ErrorBody = {
  error?: string
  issues?: Array<{ path: string; message: string }>
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null

function readExpiry(token: string): number {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(payload)) as { exp?: number }
    return (exp ?? 0) * 1000
  } catch {
    return 0
  }
}

export function clearAccessToken() {
  cachedToken = null
}

const isJwt = (value: unknown): value is string => typeof value === 'string' && value.split('.').length === 3

/**
 * Neon Auth attaches the JWT to `session.token`. Its fetch layer also answers GET /token from the
 * session cache, so `authClient.token()` can return `{ session, user }` instead of `{ token }`.
 */
async function fetchJwt(): Promise<string | null> {
  const session = await authClient.getSession()
  if (isJwt(session.data?.session?.token)) {
    return session.data.session.token
  }

  const fallback = await authClient.token()
  return isJwt(fallback.data?.token) ? fallback.data.token : null
}

export async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return cachedToken.value
  }

  const token = await fetchJwt()
  if (!token) {
    cachedToken = null
    throw new ApiError(401, 'Not signed in')
  }

  cachedToken = { value: token, expiresAt: readExpiry(token) }
  return token
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${await getAccessToken()}`)
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_URL}${path}`, { ...init, headers })

  if (response.status === 401) {
    clearAccessToken()
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ErrorBody | null
    const details = body?.issues
      ?.map((issue) => [issue.path, issue.message].filter(Boolean).join(' — '))
      .join('. ')
    if (response.status === 401) throw new ApiError(401, 'Your session expired. Sign in again and retry.')
    throw new ApiError(response.status, details || body?.error || `Request failed (${response.status})`)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  return err instanceof Error && err.message ? err.message : fallback
}

const jsonBody = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const getMe = () => apiFetch<Me>('/me')

export const createTeam = (name: string) =>
  apiFetch<Team>(
    '/teams',
    jsonBody('POST', { name, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  )

export const deleteTeam = (teamId: string) => apiFetch<void>(`/teams/${teamId}`, { method: 'DELETE' })

export const listPeople = (teamId: string) => apiFetch<Person[]>(`/teams/${teamId}/people`)

export const addPerson = (teamId: string, name: string) =>
  apiFetch<Person>(`/teams/${teamId}/people`, jsonBody('POST', { name }))

export const removePerson = (teamId: string, personId: string) =>
  apiFetch<void>(`/teams/${teamId}/people/${personId}`, { method: 'DELETE' })

export const changeTeam = (id: string, name: string, timeZone: string) =>
  apiFetch<Team>('/teams/' + id, jsonBody('PATCH', { name, timeZone }))
const members = (id: string) => '/teams/' + id + '/members'
export const listMembers = (id: string) => apiFetch<Member[]>(members(id))
export const grantAccess = (id: string, email: string) =>
  apiFetch<Member>(members(id), jsonBody('POST', { email }))
export const changeRole = (id: string, userId: string, role: string) =>
  apiFetch(members(id) + '/' + userId, jsonBody('PATCH', { role }))
export const linkPerson = (id: string, userId: string, personId: string | null) =>
  apiFetch(members(id) + '/' + userId + '/person', jsonBody('PATCH', { personId }))
export const removeMember = (id: string, userId: string) =>
  apiFetch(members(id) + '/' + userId, { method: 'DELETE' })
export const transfer = (id: string, userId: string) =>
  apiFetch('/teams/' + id + '/transfer', jsonBody('POST', { userId }))
const invites = (id: string) => '/teams/' + id + '/invitations'
export const listInvites = (id: string) => apiFetch<Invitation[]>(invites(id))
export const inviteMember = (id: string, email: string) =>
  apiFetch<Invitation>(invites(id), jsonBody('POST', { email }))
export const cancelInvite = (id: string, invite: string) =>
  apiFetch(invites(id) + '/' + invite, { method: 'DELETE' })
export const acceptInvite = (invite: string) =>
  apiFetch<{ teamId: string }>('/teams/invitations/' + invite + '/accept', { method: 'POST' })

const tasks = (teamId: string) => '/teams/' + teamId + '/assignments'
export const listAssignments = (teamId: string, archived = false) =>
  apiFetch<Assignment[]>(tasks(teamId) + (archived ? '?archived=true' : ''))
export const historyFor = (item: Assignment) =>
  apiFetch<Activity[]>(tasks(item.teamId) + '/' + item.id + '/events')
export const createAssignment = (
  teamId: string,
  input: AssignmentInput & { sourceKey: string; completed?: boolean },
) => apiFetch<Assignment>(tasks(teamId), jsonBody('POST', input))
const revision = (item: Assignment) => ({ 'If-Match': '"' + item.revision + '"' })
export const updateAssignment = (item: Assignment, patch: AssignmentPatch) =>
  apiFetch<Assignment>(tasks(item.teamId) + '/' + item.id, {
    ...jsonBody('PATCH', patch),
    headers: revision(item),
  })
export const deleteAssignment = (item: Assignment) =>
  apiFetch<void>(tasks(item.teamId) + '/' + item.id, { method: 'DELETE', headers: revision(item) })
