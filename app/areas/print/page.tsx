'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { Session } from '@supabase/supabase-js'
import { Printer, ArrowLeft } from '@phosphor-icons/react'
import { supabase } from '@/lib/supabase'
import { STATUS_LABELS, STATUS_COLORS, AREA_COLORS } from '@/lib/mapStatus'

const MapView = dynamic(() => import('../../map/MapView'), { ssr: false })

type Organization = {
  id: string
  name: string
}

type Area = {
  id: string
  name: string
  boundary: object | null
}

type Task = {
  id: string
  title: string
  task_number: number
  area_id: string | null
  status: string
  address: string | null
  lat: number | null
  lng: number | null
}

type Membership = {
  role: string
  organizations: Organization | null
}

export default function AreasPrint() {
  const [session, setSession] = useState<Session | null>(null)
  const [loadingSession, setLoadingSession] = useState(true)
  const [organization, setOrganization] = useState<Organization | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [tasks, setTasks] = useState<Task[]>([])

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session)
        setLoadingSession(false)
      })
      .catch(() => setLoadingSession(false))
  }, [])

  useEffect(() => {
    if (!session) return

    async function load() {
      const { data: membershipData } = await supabase
        .from('memberships')
        .select('role, organizations(id, name)')
        .eq('profile_id', session!.user.id)
        .order('created_at', { ascending: true })

      const allMemberships = (membershipData as unknown as Membership[]) ?? []
      const savedOrgId = typeof window !== 'undefined' ? localStorage.getItem('currentOrgId') : null
      const membership =
        allMemberships.find((m) => m.organizations?.id === savedOrgId) ?? allMemberships[0] ?? null
      const org = membership?.organizations ?? null
      setOrganization(org)

      if (org) {
        const { data: areaData } = await supabase
          .from('areas')
          .select('id, name, boundary')
          .eq('org_id', org.id)
          .order('created_at', { ascending: true })
        setAreas(areaData ?? [])

        const { data: taskData } = await supabase
          .from('tasks')
          .select('id, title, task_number, area_id, status, address, lat, lng')
          .eq('org_id', org.id)
        setTasks(taskData ?? [])
      }
    }

    load()
  }, [session])

  if (loadingSession) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="text-muted-foreground">Lade...</p>
      </main>
    )
  }

  if (!session) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center">
          <p className="text-sm text-muted-foreground">Du musst eingeloggt sein.</p>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover"
          >
            Zum Login
          </Link>
        </div>
      </main>
    )
  }

  const namedAreas = areas.filter((a) => a.boundary)
  const usedStatuses = [...new Set(tasks.map((t) => t.status))]

  return (
    <div className="print-poster flex min-h-dvh flex-col bg-white">
      <div className="no-print flex flex-col gap-3 border-b border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/areas" className="flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary-hover">
          <ArrowLeft size={16} aria-hidden="true" />
          Zurück zu Gebiete & Karte
        </Link>
        <p className="text-xs text-muted-foreground sm:text-right">
          Im Druckdialog als Papiergröße &quot;A0&quot; (oder &quot;Als PDF speichern&quot;) wählen.
        </p>
        <button
          onClick={() => window.print()}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary-hover sm:w-auto"
        >
          <Printer size={18} aria-hidden="true" />
          Drucken
        </button>
      </div>

      <div className="flex items-center justify-between px-6 py-4">
        <h1 className="text-3xl font-bold text-foreground">
          {organization ? organization.name : 'Outreach'} – Gebiets-Übersicht
        </h1>
        <p className="text-sm text-muted-foreground">
          {new Date().toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' })}
        </p>
      </div>

      <div className="min-h-0 flex-1 px-6">
        <div className="h-full min-h-[500px] overflow-hidden rounded-2xl border border-border">
          <MapView tasks={tasks} areas={areas} fitAll initialZoom={13} />
        </div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-6 px-6 py-5">
        {namedAreas.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Gebiete</p>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
              {namedAreas.map((a, i) => (
                <span key={a.id} className="flex items-center gap-1.5 text-sm text-foreground">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ background: AREA_COLORS[i % AREA_COLORS.length] }}
                  />
                  {a.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {usedStatuses.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status</p>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
              {usedStatuses.map((status) => (
                <span key={status} className="flex items-center gap-1.5 text-sm text-foreground">
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ background: STATUS_COLORS[status] ?? '#6b7280' }}
                  />
                  {STATUS_LABELS[status] ?? status}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
