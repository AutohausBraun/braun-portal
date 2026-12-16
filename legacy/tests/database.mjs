import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), D=require('../domain.js');
const db=new PGlite();let checks=0;
function check(value,message){assert.ok(value,message);checks++;}
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
await db.exec(fs.readFileSync('../database.sql','utf8'));
// Re-running the schema must preserve data and work.
await db.exec(fs.readFileSync('../database.sql','utf8'));
const user=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ids={};
for(const [n,role,dept] of [[1,'admin','Büro'],[2,'teamleiter','Verkauf'],[3,'mitarbeiter','Verkauf'],[4,'mitarbeiter','Werkstatt'],[5,'admin','Büro']]){
 await db.query('insert into auth.users values($1,$2,now())',[user(n),`test${n}@example.org`]);
 const {rows}=await db.query('insert into bp_employees(auth_user_id,firstname,lastname,email,role,department) values($1,$2,$3,$4,$5,$6) returning id',[user(n),'Test',String(n),`test${n}@example.org`,role,dept]);ids[n]=rows[0].id;
}
await db.exec("insert into bp_calendar_years values(2026,'BW'),(2027,'BW'); insert into bp_holidays values('2026-01-01','Neujahr'),('2026-01-06','Drei Könige'),('2026-12-25','Weihnachten'),('2027-01-01','Neujahr');");
async function as(n,sql,params=[],role='authenticated'){
 await db.exec(`begin;set local role ${role};`);
 try{await db.query("select set_config('request.jwt.claim.sub',$1,true)",[n?user(n):'']);const result=await db.query(sql,params);await db.exec('commit');return result.rows;}catch(e){await db.exec('rollback');throw e;}
}
const mutate=(n,operation,payload)=>as(n,'select bp_mutate($1,$2::jsonb)',[operation,JSON.stringify(payload)]);
async function reject(fn,pattern){await assert.rejects(fn,pattern);checks++;}
const absence=(id,start,end,extra={})=>({employee_id:id,kind:'vacation',start_date:start,end_date:end,note:'',request_key:crypto.randomUUID(),...extra});
check((await as(3,'select id from bp_employees')).length===1,'employee own rows only');
check((await as(2,'select id from bp_employees')).length===2,'team leader own department');
check((await as(1,'select id from bp_employees')).length===5,'admin all employees');
await reject(()=>as(0,'select * from bp_employees',[],'anon'),/permission denied/);
await reject(()=>as(3,"update bp_employees set role='admin'"),/permission denied/);
await reject(()=>mutate(3,'employee',{firstname:'A'}),/Nur Admins/);
await reject(()=>as(0,'select bp_claim_profile()'),/Bitte anmelden/);
await db.query('insert into auth.users values($1,$2,now())',[user(6),'stranger@example.org']);
check((await as(6,'select * from bp_employees')).length===0,'unknown auth user no access');
await reject(()=>as(6,'select bp_claim_profile()'),/kein aktiver/);
for(const id of Object.values(ids))for(const year of [2026,2027])await mutate(1,'allowance',{employee_id:id,year,days:30,carry:0,carry_until:`${year}-03-31`});
let p=absence(ids[3],'2026-01-05','2026-01-09');await mutate(3,'absence',p);await mutate(3,'absence',p);
let rec=(await as(3,'select * from bp_absences'))[0];check(rec.booked_dates.length===4,'weekday holiday excluded');check((await as(3,'select * from bp_absences')).length===1,'retry idempotent');
await reject(()=>mutate(3,'absence',absence(ids[4],'2026-02-02','2026-02-06')),/Keine Berechtigung/);
await reject(()=>mutate(2,'absence',absence(ids[3],'2026-02-02','2026-02-06')),/nur für sich selbst/);
await reject(()=>mutate(3,'absence',absence(ids[3],'2026-01-08','2026-01-10')),/bereits/);
await reject(()=>mutate(3,'absence',absence(ids[3],'2026-02-08','2026-02-01')),/gültigen Zeitraum/);
await reject(()=>mutate(3,'absence',absence(ids[3],'2026-02-07','2026-02-08')),/keinen regulären/);
await reject(()=>mutate(3,'decision',{id:rec.id,status:'Genehmigt'}),/Eigene Anträge/);
await reject(()=>mutate(4,'decision',{id:rec.id,status:'Genehmigt'}),/Keine Berechtigung/);
await mutate(2,'decision',{id:rec.id,status:'Genehmigt'});checks++;
await reject(()=>mutate(2,'decision',{id:rec.id,status:'Abgelehnt'}),/Nur offene/);
await reject(()=>mutate(3,'decision',{id:rec.id,status:'Storniert'}),/nur der Admin/);
await mutate(1,'decision',{id:rec.id,status:'Storniert'});checks++;
await mutate(3,'absence',absence(ids[3],'2026-12-28','2027-01-05'));
rec=(await as(3,"select * from bp_absences where status='Offen'"))[0];check(rec.booked_dates.filter(d=>d.toISOString().startsWith('2026')).length===4,'cross year first part');check(rec.booked_dates.filter(d=>d.toISOString().startsWith('2027')).length===2,'cross year second part');
await reject(()=>mutate(1,'allowance',{employee_id:ids[3],year:2026,days:3,carry:0,carry_until:'2026-03-31'}),/reicht nicht/);
await reject(()=>mutate(3,'absence',absence(ids[3],'2026-02-02','2026-03-31')),/reicht nicht/);
await mutate(1,'allowance',{employee_id:ids[4],year:2026,days:0,carry:5,carry_until:'2026-03-31'});
await mutate(4,'absence',absence(ids[4],'2026-03-02','2026-03-06'));checks++;
await reject(()=>mutate(4,'absence',absence(ids[4],'2026-04-01','2026-04-02')),/reicht nicht/);
await reject(()=>mutate(4,'absence',absence(ids[4],'2028-01-03','2028-01-05')),/Feiertagskalender/);
await reject(()=>mutate(1,'holiday',{day:'2026-12-29',name:'Extra'}),/Urlaubsbuchungen/);
const e=(await as(1,'select * from bp_employees where id=$1',[ids[3]]))[0];await mutate(1,'employee',{...e,workdays:[1,3,5]});
check((await as(3,'select booked_dates from bp_absences where id=$1',[rec.id]))[0].booked_dates.length===6,'workweek change preserves bookings');
await mutate(3,'absence',absence(ids[3],'2026-06-01','2026-06-05'));
check((await as(3,"select booked_dates from bp_absences where start_date='2026-06-01'"))[0].booked_dates.length===3,'new requests use changed workdays');
await mutate(3,'absence',absence(ids[3],'2026-06-01','2026-06-02',{kind:'sick',note:'should not be saved'}));
check((await as(3,"select note from bp_absences where kind='sick'"))[0].note==='','no diagnosis notes');
await mutate(1,'employee',{...e,active:false,workdays:[1,2,3,4,5]});check((await as(3,'select * from bp_absences')).length===0,'deactivated user no reads');await reject(()=>mutate(3,'absence',absence(ids[3],'2026-09-01','2026-09-02')),/aktiven Mitarbeiterkonto/);
check(D.days('2026-01-05','2026-01-09',[1,2,3,4,5],['2026-01-06'])===4,'client holiday count');check(D.month(2026,8)[0]===null&&D.month(2026,8)[1]==='2026-09-01','calendar weekday alignment');check(D.events([{start_date:'2026-12-30',end_date:'2027-01-04',status:'Genehmigt'}],'2027-01-02').length===1,'calendar multi-day');assert.throws(()=>D.parse('2026-02-30'));checks++;
console.log(`PASS: ${checks} checks, schema rerun, role isolation, transactions, dates and balances.`);
await db.close();
