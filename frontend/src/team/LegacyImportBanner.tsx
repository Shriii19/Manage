import { useState } from 'react'
import { errorMessage, type Assignment, type Team, type Person } from '../lib/api.ts'
import { importLegacyAssignments, parseLegacy, readLegacyAssignments } from '../lib/legacy-import.ts'

export function LegacyImportBanner({
  team,
  people,
  onPeopleAdded,
  onImported,
  manual,
  onClose,
}: {
  team: Team
  people: Person[]
  onPeopleAdded: (rows: Person[]) => void
  onImported: (rows: Assignment[]) => void
  manual: boolean
  onClose: () => void
}) {
  const [entries, setEntries] = useState(readLegacyAssignments)
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  if (!manual && (hidden || (!entries.length && !result))) return null
  async function start() {
    setBusy(true)
    try {
      const { imported, remaining, addedPeople, failures, storageWarning } = await importLegacyAssignments(
        team.id,
        people,
        entries,
      )
      onPeopleAdded(addedPeople)
      onImported(imported)
      setEntries(remaining)
      setErrors(failures)
      setResult(
        'Saved or matched ' +
          imported.length +
          ' in ' +
          team.name +
          '. ' +
          remaining.length +
          ' pending.' +
          (storageWarning ? ' Browser storage unavailable. Keep your backup.' : ''),
      )
    } catch (err) {
      setErrors([errorMessage(err)])
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="notice import-panel">
      {manual && (
        <label className="field">
          Import an older tracker backup
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              setResult('')
              setErrors([])
              setEntries([])
              try {
                setEntries(parseLegacy(await file.text()))
              } catch (err) {
                setErrors([errorMessage(err)])
              }
            }}
          />
        </label>
      )}
      {result && <p role="status">{result}</p>}
      {entries.length > 0 && (
        <>
          <strong>{entries.length} saved in this browser or backup</strong>
          <p>
            {entries
              .slice(0, 4)
              .map((e) => e.projectName)
              .join(', ')}
            {entries.length > 4 ? '…' : ''}
          </p>
          <button className="btn btn-primary" disabled={busy} onClick={start}>
            {busy ? 'Importing…' : 'Import into ' + team.name}
          </button>
        </>
      )}
      {errors.map((error, i) => (
        <p role="alert" key={i}>
          {error}
        </p>
      ))}
      <button
        className="btn btn-secondary"
        disabled={busy}
        onClick={() => {
          setHidden(true)
          onClose()
        }}
      >
        Dismiss
      </button>
    </section>
  )
}
