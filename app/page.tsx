'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Session } from '@supabase/supabase-js'
import { Trophy, PaperPlaneTilt, Pencil } from '@phosphor-icons/react'
import { supabase } from '@/lib/supabase'

type Organization = {
  id: string
  name: string
  flyer_stock: number
}

type Membership = {
  role: string
  organizations: Organization | null
}

type OrgMember = {
  profile_id: string
  email: string
  role: string
}

export default function Home() {
  const [session, setSession] = useState<Session | null>(null)
  const [loadingSession, setLoadingSession] = useState(true)
  const [totalPoints, setTotalPoints] = useState(0)
  const [tasksDone, setTasksDone] = useState(0)
  const [conversationsHeld, setConversationsHeld] = useState(0)
  const [organization, setOrganization] = useState<Organization | null>(null)
  const [role, setRole] = useState<string | null>(null)
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([])
  const [issueMemberId, setIssueMemberId] = useState('')
  const [issueAmount, setIssueAmount] = useState('')
  const [issueMessage, setIssueMessage] = useState('')
  const [editingStock, setEditingStock] = useState(false)
  const [stockInput, setStockInput] = useState('')
  const [stockMessage, setStockMessage] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoadingSession(false)
    }).catch((err) => {
      console.error('Supabase-Session konnte nicht geladen werden:', err)
      setLoadingSession(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return

    supabase
      .from('tasks')
      .select('points, conversation_count')
      .eq('assigned_to', session.user.id)
      .eq('status', 'erledigt')
      .then(({ data }) => {
        const rows = data ?? []
        setTotalPoints(rows.reduce((sum, t) => sum + t.points, 0))
        setTasksDone(rows.length)
        setConversationsHeld(rows.reduce((sum, t) => sum + t.conversation_count, 0))
      })

    loadOrgAndMembers()
  }, [session])

  async function loadOrgAndMembers() {
    if (!session) return

    const { data: membershipData } = await supabase
      .from('memberships')
      .select('role, organizations(id, name, flyer_stock)')
      .eq('profile_id', session.user.id)
      .order('created_at', { ascending: true })

    const allMemberships = (membershipData as unknown as Membership[]) ?? []
    const savedOrgId = typeof window !== 'undefined' ? localStorage.getItem('currentOrgId') : null
    const membership =
      allMemberships.find((m) => m.organizations?.id === savedOrgId) ?? allMemberships[0] ?? null
    const org = membership?.organizations ?? null
    setOrganization(org)
    setRole(membership?.role ?? null)

    if (org && membership?.role === 'organizer') {
      const { data: memberData } = await supabase
        .from('memberships')
        .select('profile_id, role, profiles(email)')
        .eq('org_id', org.id)
      setOrgMembers(
        ((memberData ?? []) as unknown as { profile_id: string; role: string; profiles: { email: string } | null }[]).map(
          (m) => ({ profile_id: m.profile_id, role: m.role, email: m.profiles?.email ?? '' })
        )
      )
    }
  }

  async function handleIssueFlyers(e: React.FormEvent) {
    e.preventDefault()
    if (!organization || !issueMemberId || !issueAmount) return

    const amount = Number(issueAmount)
    if (amount > organization.flyer_stock) {
      setIssueMessage(`Fehler: Nur noch ${organization.flyer_stock} Flyer im Gesamtbestand.`)
      return
    }

    const { error } = await supabase.from('flyer_issuances').insert({
      org_id: organization.id,
      profile_id: issueMemberId,
      amount,
      issued_by: session?.user.id,
    })

    if (error) {
      setIssueMessage('Fehler: ' + error.message)
      return
    }

    const newStock = organization.flyer_stock - amount
    const { error: stockError } = await supabase
      .from('organizations')
      .update({ flyer_stock: newStock })
      .eq('id', organization.id)

    setOrganization({ ...organization, flyer_stock: stockError ? organization.flyer_stock : newStock })
    setIssueMemberId('')
    setIssueAmount('')
    setIssueMessage(
      stockError
        ? 'Flyer wurden ausgegeben, Gesamtbestand konnte aber nicht aktualisiert werden: ' + stockError.message
        : 'Flyer wurden ausgegeben.'
    )
  }

  async function handleSaveStock(e: React.FormEvent) {
    e.preventDefault()
    if (!organization || stockInput === '') return

    const newStock = Number(stockInput)
    const { error } = await supabase
      .from('organizations')
      .update({ flyer_stock: newStock })
      .eq('id', organization.id)

    if (error) {
      setStockMessage('Fehler: ' + error.message)
    } else {
      setOrganization({ ...organization, flyer_stock: newStock })
      setEditingStock(false)
      setStockMessage('')
    }
  }

  if (loadingSession) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="text-muted-foreground">Lade...</p>
      </main>
    )
  }

  return (
    <main className="flex flex-1 flex-col items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2">
          <PaperPlaneTilt size={26} weight="fill" className="text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-bold text-foreground">Outreach App</h1>
        </div>

        <div className="mt-4 rounded-2xl border border-border bg-card p-5">
          {session ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Eingeloggt als <span className="font-medium text-foreground">{session.user.email}</span>
              </p>

              <div className="rounded-xl bg-primary/10 p-4">
                <div className="flex items-center gap-1.5 text-xs font-medium text-primary-hover">
                  <Trophy size={16} weight="fill" aria-hidden="true" />
                  Deine Punkte zeigen deinen persönlichen Fortschritt – kein Ranking, nur du vs. du.
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-primary-hover">{totalPoints}</span>
                  <span className="text-sm text-primary-hover">Punkte</span>
                </div>
                <p className="mt-1 text-xs text-primary-hover">
                  {tasksDone} Aufgabe{tasksDone === 1 ? '' : 'n'} erledigt · {conversationsHeld} Gespräch
                  {conversationsHeld === 1 ? '' : 'e'} geführt
                </p>
              </div>

              {role === 'organizer' && (
                <div className="rounded-xl bg-muted p-4">
                  <p className="text-xs font-medium text-muted-foreground">Flyer-Gesamtbestand</p>
                  {editingStock ? (
                    <form onSubmit={handleSaveStock} className="mt-1 flex gap-2">
                      <input
                        type="number"
                        min={0}
                        autoFocus
                        aria-label="Neuer Flyer-Gesamtbestand"
                        value={stockInput}
                        onChange={(e) => setStockInput(e.target.value)}
                        required
                        className="w-24 rounded-lg border border-border px-3 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-on-primary hover:bg-primary-hover"
                      >
                        Speichern
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStock(false)}
                        className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-card"
                      >
                        Abbrechen
                      </button>
                    </form>
                  ) : (
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-2xl font-bold text-foreground">
                        {organization?.flyer_stock ?? 0}
                      </span>
                      <button
                        onClick={() => {
                          setStockInput(String(organization?.flyer_stock ?? 0))
                          setEditingStock(true)
                        }}
                        className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Bestand korrigieren
                      </button>
                    </div>
                  )}
                  {stockMessage && (
                    <p role="alert" className="mt-1 text-xs text-destructive">
                      {stockMessage}
                    </p>
                  )}
                </div>
              )}

              {role === 'organizer' && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground">
                    Flyer an Team-Mitglied ausgeben
                  </label>
                  <form onSubmit={handleIssueFlyers} className="mt-1 flex gap-2">
                    <select
                      value={issueMemberId}
                      onChange={(e) => setIssueMemberId(e.target.value)}
                      required
                      className="flex-1 rounded-lg border border-border px-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="">Person wählen...</option>
                      {orgMembers.map((m) => (
                        <option key={m.profile_id} value={m.profile_id}>
                          {m.email} ({m.role === 'organizer' ? 'Organisator' : 'Helfer'})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      placeholder="Anzahl"
                      aria-label="Anzahl Flyer"
                      value={issueAmount}
                      onChange={(e) => setIssueAmount(e.target.value)}
                      required
                      className="w-24 rounded-lg border border-border px-3 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-on-primary hover:bg-primary-hover"
                    >
                      Ausgeben
                    </button>
                  </form>
                  {issueMessage && (
                    <p
                      role="status"
                      className={`mt-1 text-xs ${issueMessage.startsWith('Fehler') ? 'text-destructive' : 'text-status-erledigt'}`}
                    >
                      {issueMessage}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Nicht eingeloggt.</p>
              <div className="flex items-center gap-3">
                <Link
                  href="/login"
                  className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover"
                >
                  Einloggen
                </Link>
                <Link
                  href="/signup"
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Registrieren
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
