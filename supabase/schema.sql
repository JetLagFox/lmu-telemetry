-- Comunidad de LMU Telemetry (Supabase, plan gratuito)
-- 1) Authentication → Sign In / Providers → activa "Anonymous sign-ins".
-- 2) Ejecuta este script en el SQL Editor.

create table if not exists public.laps (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  driver text not null check (char_length(driver) between 1 and 40),
  track text not null check (char_length(track) <= 120),
  layout text not null check (char_length(layout) <= 120),
  car text check (char_length(car) <= 120),
  car_class text check (char_length(car_class) <= 40),
  session_type text check (char_length(session_type) <= 40),
  lap_time real not null check (lap_time > 20 and lap_time < 1200),
  sectors real[],
  game_version text,
  recorded_at timestamptz,
  file_path text not null
);

create index if not exists laps_track_idx on public.laps (track, layout, lap_time);

alter table public.laps enable row level security;

create policy "laps: lectura pública" on public.laps for select using (true);
create policy "laps: publicar las propias" on public.laps for insert to authenticated
  with check (owner = auth.uid() and file_path like auth.uid()::text || '/%');
create policy "laps: borrar las propias" on public.laps for delete to authenticated using (owner = auth.uid());

-- Bucket con los ficheros .lmulap (≈0,5 MB por vuelta)
insert into storage.buckets (id, name, public, file_size_limit)
values ('laps', 'laps', true, 2097152)
on conflict (id) do nothing;

create policy "laps bucket: lectura pública" on storage.objects for select using (bucket_id = 'laps');
create policy "laps bucket: subir en tu carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'laps' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "laps bucket: borrar lo tuyo" on storage.objects for delete to authenticated
  using (bucket_id = 'laps' and (storage.foldername(name))[1] = auth.uid()::text);
