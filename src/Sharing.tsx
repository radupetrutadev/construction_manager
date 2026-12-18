import type { Estimate, Project } from './model'
import { Panel, type Context } from './ui'
import { client } from './store'

export function Sharing({ c, row }: { c: Context; row: Project | Estimate }) {
  const project = 'client_files' in row
  const files = project ? c.d.documents.filter((d) => d.project_id === row.id) : []
  const address = row.client_id ? row.client_email : null
  const open = (revoke = false) =>
    c.open({
      title: revoke ? 'Revocă accesul' : 'Acces în portal',
      submit: revoke ? 'Revocă accesul' : 'Salvează accesul',
      body: (
        <p>
          {revoke
            ? 'Clientul nu va mai putea deschide această resursă în portal.'
            : 'Clientul are nevoie de un cont confirmat. Poți acorda acces unui singur cont extern. O adresă nouă înlocuiește accesul anterior.'}
        </p>
      ),
      form: !revoke && (
        <>
          <label>
            E-mail client
            <input
              type="email"
              name="email"
              required
              defaultValue={address || ''}
              onChange={(ev) => {
                if (
                  address &&
                  ev.currentTarget.value.trim().toLowerCase() !== address.toLowerCase()
                ) {
                  ev.currentTarget.form
                    ?.querySelectorAll<HTMLInputElement>('input[type=checkbox]')
                    .forEach((box) => {
                      box.checked = false
                    })
                }
              }}
            />
          </label>
          {files.length > 0 && (
            <fieldset className="portal-files">
              <legend>Fotografii și documente vizibile</legend>
              {files.map((d) => (
                <label key={d.id}>
                  <input
                    type="checkbox"
                    name={d.id}
                    defaultChecked={!!address && project && row.client_files.includes(d.id)}
                  />
                  {d.name}
                </label>
              ))}
            </fieldset>
          )}
        </>
      ),
      action: async (v) => {
        const { error } = await client().rpc('share_client', {
          resource: project ? 'project' : 'estimate',
          target: row.id,
          expected: row.version,
          address: revoke ? null : v.email,
          files: files.filter((d) => !revoke && v[d.id]).map((d) => d.id),
        })
        if (error) throw error
        await c.refresh()
      },
    })
  return (
    <Panel
      title="Portal client"
      action={
        <div className="actions">
          <button className="secondary" onClick={() => open()}>
            {address ? 'Modifică accesul' : 'Acordă acces'}
          </button>
          {address && (
            <button className="link" onClick={() => open(true)}>
              Revocă accesul
            </button>
          )}
        </div>
      }
    >
      <div className="pad">
        {address ? (
          <>
            <strong>
              {address}
              {project ? ' · ' + row.client_files.length + ' fișiere' : ''}
            </strong>
            <p>Trimite clientului acest link. Aplicația nu trimite e-mail automat.</p>
            <input
              aria-label="Link portal"
              readOnly
              value={location.origin + location.pathname + '#portal'}
              onFocus={(e) => e.target.select()}
            />
          </>
        ) : (
          <strong>Acces dezactivat</strong>
        )}
        <p>
          {project
            ? 'Clientul vede locația, progresul, termenul și numai fișierele selectate.'
            : 'Clientul vede oferta fără costurile interne și poate răspunde în portal.'}
        </p>
      </div>
    </Panel>
  )
}
