-- Kjør én gang i Supabase SQL editor
-- Nøkkeltall fra Regnskapsregisteret (åpne data fra Brønnøysundregistrene), fylt av regnskap_sync.js

create table if not exists regnskap (
  organisasjonsnummer text not null,
  regnskapsaar integer not null,            -- året regnskapsperioden slutter
  fra_dato date,
  til_dato date,
  regnskapstype text,                       -- SELSKAP eller KONSERN
  valuta text,
  driftsinntekter numeric,                  -- omsetning
  driftsresultat numeric,
  aarsresultat numeric,
  egenkapital numeric,
  sum_eiendeler numeric,
  hentet timestamptz not null default now(),
  primary key (organisasjonsnummer, regnskapsaar)
);

create index if not exists regnskap_orgnr_idx on regnskap (organisasjonsnummer, regnskapsaar desc);

-- Når hver bedrift sist ble sjekket (også de uten regnskap), så synken bare tar de som trenger det
create table if not exists regnskap_status (
  organisasjonsnummer text primary key,
  sjekket timestamptz not null default now(),
  antall_aar integer not null default 0
);

alter table regnskap enable row level security;
alter table regnskap_status enable row level security;

-- Nettsiden (anon) kan bare lese regnskapstall. Skriving gjøres av synk-scriptet med service-nøkkelen.
drop policy if exists "regnskap_les" on regnskap;
create policy "regnskap_les" on regnskap for select using (true);
