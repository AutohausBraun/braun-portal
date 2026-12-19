import type { Queryable } from './pool.js';

export interface AuditRow {
  id: number;
  at: string;
  action: string;
  recordId: string | null;
  /** Wer gehandelt hat; leer, wenn die Person nicht mehr da ist. */
  actor: string | null;
  /** Was betroffen ist, soweit es noch in der Datenbank steht. */
  subject: string | null;
}

/** Protokoll, neueste zuerst; `before` blättert weiter (Einträge mit kleinerer Nummer). */
export async function listAuditRows(db: Queryable, before: number | null, limit: number): Promise<AuditRow[]> {
  const { rows } = await db.query<AuditRow>(
    `select l.id::int as id, l.created_at::text as at, l.action, l.record_id as "recordId",
            case when a.id is null then null else a.firstname || ' ' || a.lastname end as actor,
            -- Krankmeldungen und Schulungen stehen wie Urlaub in bp_absences.
            case case when split_part(l.action, '.', 1) in ('sick', 'training') then 'vacation' else split_part(l.action, '.', 1) end
              when 'vacation' then (
                select e.firstname || ' ' || e.lastname || ' · ' || to_char(v.start_date, 'DD.MM.YYYY')
                       || case when v.end_date = v.start_date then '' else ' – ' || to_char(v.end_date, 'DD.MM.YYYY') end
                  from public.bp_absences v join public.bp_employees e on e.id = v.employee_id
                 where v.id::text = l.record_id)
              when 'team' then (select t.name from public.bp_teams t where t.id::text = l.record_id)
              when 'user' then (select e.firstname || ' ' || e.lastname from public.bp_employees e where e.id::text = l.record_id)
              when 'allowance' then (select e.firstname || ' ' || e.lastname from public.bp_employees e where e.id::text = l.record_id)
              when 'profile' then (select e.firstname || ' ' || e.lastname from public.bp_employees e where e.id::text = l.record_id)
            end as subject
       from public.bp_audit l
       left join public.bp_employees a on a.id = l.actor
      where $1::bigint is null or l.id < $1
      order by l.id desc
      limit $2`,
    [before, limit],
  );
  return rows;
}
