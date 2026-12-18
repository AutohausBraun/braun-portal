/**
 * Warum ein Team nicht gelöscht werden darf, oder null. `memberCount` zählt alle
 * nicht gelöschten Personen im Team, auch gesperrte: Sie kommen sonst nirgends mehr unter.
 */
export function deleteBlockedReason(memberCount: number): string | null {
  if (memberCount === 0) return null;
  const who = memberCount === 1 ? 'ist noch 1 Person' : `sind noch ${memberCount} Personen`;
  return `Im Team ${who}. Ordne sie erst einem anderen Team zu.`;
}

/** Was über die Person bekannt sein muss, die ein Team leiten soll. */
export interface LeadCandidate {
  teamId: string;
  active: boolean;
}

/**
 * Warum eine Person das Team nicht leiten kann, oder null. Leitung ist, wer im Team
 * ist und sich anmelden darf: Sie genehmigt die Anträge dieses Teams.
 */
export function leadBlockedReason(teamId: string, candidate: LeadCandidate | undefined): string | null {
  if (!candidate) return 'Diese Person gibt es nicht (mehr).';
  if (candidate.teamId !== teamId) return 'Die Leitung muss zum Team gehören. Ordne die Person erst diesem Team zu.';
  if (!candidate.active) return 'Gesperrte Personen können kein Team leiten.';
  return null;
}
