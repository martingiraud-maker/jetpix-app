-- JetPix : schéma initial (Postgres / Supabase, région UE).
-- Chaque table garde l'objet complet en jsonb (miroir de src/lib/types.ts)
-- plus les colonnes utiles aux index et aux règles d'accès.

create table if not exists stations (
  code text primary key,            -- code OACI
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists aircraft (
  serial text primary key,          -- n° de série constructeur : clé du dossier cabine
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists aircraft_regs on aircraft using gin ((data -> 'registrations'));

create table if not exists captures (
  id text primary key,              -- JPX-XXXX-XXXX (dérivé de la racine de Merkle) ou REJ-…
  serial text not null references aircraft(serial),
  status text not null check (status in ('sealed', 'rejected')),
  ended_at timestamptz not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists captures_serial on captures (serial, ended_at desc);

create table if not exists missions (
  id text primary key,
  serial text not null references aircraft(serial),
  station text not null references stations(code),
  status text not null,
  data jsonb not null
);

create table if not exists kit_orders (
  id text primary key,
  station text not null references stations(code),
  status text not null,
  data jsonb not null
);

-- Une prise scellée ne se modifie ni ne se supprime : la preuve est en ajout seul.
create or replace function captures_append_only() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'Une prise ne se supprime pas'; end if;
  if old.status = 'sealed' and new.data is distinct from old.data then
    raise exception 'Une prise scellée est immuable';
  end if;
  return new;
end $$;
drop trigger if exists captures_immutable on captures;
create trigger captures_immutable before update or delete on captures
  for each row execute function captures_append_only();

-- Règles d'accès.
-- MVP / démo : lecture publique du registre (le dossier est fait pour être montré),
-- écriture par utilisateurs authentifiés. À resserrer par rôle (station, exploitant, JetPix)
-- quand l'authentification est branchée.
alter table stations enable row level security;
alter table aircraft enable row level security;
alter table captures enable row level security;
alter table missions enable row level security;
alter table kit_orders enable row level security;

create policy "lecture publique stations" on stations for select using (true);
create policy "lecture publique registre" on aircraft for select using (true);
create policy "lecture publique prises scellées" on captures for select using (status = 'sealed' or auth.role() = 'authenticated');
create policy "lecture missions" on missions for select using (auth.role() = 'authenticated');
create policy "lecture kits" on kit_orders for select using (auth.role() = 'authenticated');

create policy "écriture stations" on stations for all to authenticated using (true) with check (true);
create policy "écriture registre" on aircraft for all to authenticated using (true) with check (true);
create policy "ajout prises" on captures for insert to authenticated with check (true);
create policy "mise à jour prises" on captures for update to authenticated using (true);
create policy "écriture missions" on missions for all to authenticated using (true) with check (true);
create policy "écriture kits" on kit_orders for all to authenticated using (true) with check (true);

-- Fichiers originaux (privés) : lus via URL signée, jamais publics.
insert into storage.buckets (id, name, public) values ('captures', 'captures', false)
  on conflict (id) do nothing;
