-- Kontingente: Am Jahresende kann ein halber Tag übrig sein, der Übertrag geht deshalb in halben Tagen.
alter table public.bp_allowances drop constraint bp_allowances_carry_check;
alter table public.bp_allowances alter column carry type numeric(4, 1);
alter table public.bp_allowances
  add constraint bp_allowances_carry_check check (carry between 0 and 366 and carry * 2 = trunc(carry * 2));
