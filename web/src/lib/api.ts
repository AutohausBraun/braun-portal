import { supabase } from './supabase'

// Übergang: Das Backend ist noch nicht im Branch. Die Typen stehen deshalb hier
// und werden wieder aus dem Code der API abgeleitet, sobald sie dazukommt.

export interface Me {
  id: string
  firstname: string
  lastname: string
  role: 'admin' | 'mitarbeiter'
  teamId: string
  leadsTeamIds: string[]
}

export interface MyVacation {
  balances: {
    year: number
    entitlement: number
    carry: number
    carryUntil: string
    approved: number
    pending: number
    remaining: number
    carryRemaining: number
  }[]
  requests: {
    id: string
    start: string
    end: string
    status: 'Offen' | 'Genehmigt' | 'Abgelehnt' | 'Storniert'
    halfStart: boolean
    halfEnd: boolean
    note: string
    decisionNote: string
    days: number
  }[]
}

export interface VacationRequest {
  employeeId?: string
  start: string
  end: string
  halfStart?: boolean
  halfEnd?: boolean
  note?: string
  requestKey: string
}

/** Fehler mit einer Meldung, die dem Nutzer gezeigt werden kann. */
export class ApiError extends Error {}

async function call<T>(path: string, json?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession()
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: json === undefined ? 'GET' : 'POST',
      headers: {
        ...(data.session && { Authorization: `Bearer ${data.session.access_token}` }),
        ...(json !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: json === undefined ? undefined : JSON.stringify(json),
    })
  } catch {
    throw new ApiError('Der Server ist nicht erreichbar. Bitte später erneut versuchen.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(body?.error ?? 'Es ist ein Fehler aufgetreten.')
  return body as T
}

export const api = {
  me: () => call<Me>('/me'),
  myVacation: () => call<MyVacation>('/vacations'),
  requestVacation: (request: VacationRequest) => call<{ id: string; days: number }>('/vacations', request),
}
