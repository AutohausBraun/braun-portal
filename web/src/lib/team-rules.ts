import type { TeamMember, TeamOverview } from './api'

export const memberName = (member: TeamMember) => `${member.firstname} ${member.lastname}`

/** Name der Leitung, leer ohne Leitung. */
export function leadName(team: TeamOverview): string {
  const lead = team.members.find((member) => member.id === team.leadId)
  return lead ? memberName(lead) : ''
}

/** Wer das Team leiten kann: aktive Personen aus dem Team. Dieselbe Regel prüft das Backend. */
export function leadOptions(team: TeamOverview): TeamMember[] {
  return team.members.filter((member) => member.active)
}

/** Warum ein Team nicht gelöscht werden kann, oder null. Dieselbe Regel prüft das Backend. */
export function deleteBlockedReason(team: TeamOverview): string | null {
  const count = team.members.length
  if (count === 0) return null
  const who = count === 1 ? 'ist noch 1 Person' : `sind noch ${count} Personen`
  return `Im Team ${who}. Ordne sie erst einem anderen Team zu.`
}

/** Fehlermeldung zum Namen, leer heißt gültig. `ownId` ist das Team, das gerade bearbeitet wird. */
export function validateTeamName(name: string, teams: TeamOverview[], ownId?: string): string {
  const clean = name.trim()
  if (!clean) return 'Name fehlt.'
  if (clean.length > 80) return 'Höchstens 80 Zeichen.'
  const taken = teams.some((team) => team.id !== ownId && team.name.toLowerCase() === clean.toLowerCase())
  return taken ? 'Ein Team mit diesem Namen gibt es schon.' : ''
}
