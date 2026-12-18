import { useState, useEffect } from 'react'
import { client, friendly, download, fileBlob } from './store'
import { shortDate, type Project } from './model'
import { Panel, Logo, Modal, type Popup } from './ui'
import { offerDay, type Offer } from './commercial'
import { OfferSheet, estimateAction } from './Offer'

type Feed = {
  offers: (Offer & { company: string })[]
  sites: (Pick<Project, 'id' | 'name' | 'location' | 'progress' | 'deadline'> & {
    company: string
    files: { path: string; name: string }[]
  })[]
}

function Photo({ path, name }: { path: string; name: string }) {
  const [url, set] = useState('')
  const [error, say] = useState('')
  useEffect(() => {
    let active = true,
      href = ''
    fileBlob(path)
      .then((blob) => {
        if (!active) return
        if (!['image/jpeg', 'image/png'].includes(blob.type))
          throw Error('Previzualizare indisponibilă.')
        href = URL.createObjectURL(blob)
        set(href)
      })
      .catch((e) => {
        if (active) say(friendly(e))
      })
    return () => {
      active = false
      if (href) URL.revokeObjectURL(href)
    }
  }, [path])
  if (error) return <p role="alert">{error}</p>
  return url ? <img className="portal-photo" src={url} alt={name} /> : <p>Se încarcă…</p>
}

export default function Portal() {
  const [feed, set] = useState<Feed>()
  const [error, say] = useState('')
  const [popup, open] = useState<Popup | null>(null)
  async function refresh() {
    const { data, error } = await client().rpc('client_feed')
    if (error) {
      say(friendly(error))
      set(undefined)
    } else {
      set(data)
      say('')
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  function reply(e: Feed['offers'][number], accept: boolean) {
    const title = accept ? 'Acceptă oferta' : 'Refuză oferta'
    open({
      title,
      body: (
        <p>
          Confirmi {accept ? 'acceptarea' : 'refuzul'} ofertei {e.code} de la {e.company}? Răspunsul
          va fi înregistrat și nu mai poate fi schimbat.
        </p>
      ),
      submit: title,
      action: async () => {
        await estimateAction(e, accept ? 'client_accept' : 'client_decline')
        await refresh()
      },
    })
  }
  return (
    <main className="portal">
      <div className="actions">
        <Logo />
        <a className="link" href="#dashboard">
          Compania mea
        </a>
        <button className="secondary" onClick={() => void refresh()}>
          Reîncarcă
        </button>
        <button className="link" onClick={() => client().auth.signOut()}>
          Ieși din cont
        </button>
      </div>
      <h1>Portal client</h1>
      {error && <div role="alert">{error}</div>}
      {!feed && !error && <p>Se încarcă…</p>}
      {feed && !feed.sites.length && !feed.offers.length && (
        <div className="card pad">
          Nu ai oferte sau șantiere partajate. Transmite constructorului e-mailul contului tău
          confirmat pentru acces.
        </div>
      )}
      {feed?.sites.map((p) => (
        <Panel key={p.id} title={p.name}>
          <div className="pad">
            {p.company} · {p.location}
            <p>
              Termen {shortDate(p.deadline)} · Progres {p.progress}%
            </p>
            <progress value={p.progress} max={100} aria-label={'Progres ' + p.name} />
            {p.files.map((f) => (
              <p key={f.path} className="actions">
                {/\.(jpe?g|png)$/i.test(f.name) && (
                  <button
                    className="secondary"
                    onClick={() => open({ title: f.name, body: <Photo {...f} /> })}
                  >
                    Vezi fotografia
                  </button>
                )}
                <button className="link" onClick={() => download(f).catch((e) => say(friendly(e)))}>
                  Descarcă {f.name}
                </button>
              </p>
            ))}
          </div>
        </Panel>
      ))}
      {feed?.offers.map((e) => (
        <section className="portal-offer" key={e.id}>
          <OfferSheet offer={e} company={e.company} />
          {e.status === 'issued' && (
            <div className="actions">
              {e.valid_until < offerDay() ? (
                <span className="bad">Ofertă expirată</span>
              ) : (
                <button className="primary" onClick={() => reply(e, true)}>
                  Acceptă oferta
                </button>
              )}
              <button className="secondary" onClick={() => reply(e, false)}>
                Refuză oferta
              </button>
            </div>
          )}
        </section>
      ))}
      {popup && <Modal popup={popup} close={() => open(null)} />}
    </main>
  )
}
