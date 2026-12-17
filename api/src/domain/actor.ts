/** Die angemeldete Person, wie sie jeder Anwendungsfall bekommt. */
export interface Actor {
  id: string;
  firstname: string;
  lastname: string;
  role: 'admin' | 'mitarbeiter';
  teamId: string;
  /** Teams, die diese Person leitet. Führungskraft ist, wer hier mindestens eines hat. */
  leadsTeamIds: string[];
}

export const isAdmin = (actor: Actor) => actor.role === 'admin';

/** Urlaub beantragt man für sich selbst; Admins dürfen für andere erfassen. */
export function canRequestVacationFor(actor: Actor, employeeId: string): boolean {
  return actor.id === employeeId || isAdmin(actor);
}
