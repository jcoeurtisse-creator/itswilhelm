-- Create a table for audio logs
create table if not exists public.audio_logs (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  audio_url text not null,
  transcription_srt text not null,
  title text default 'Enregistrement vocal'
);

-- Enable RLS
alter table public.audio_logs enable row level security;

-- Create policy to allow all for now (you should restrict this in production)
create policy "Allow public access" on public.audio_logs
  for all using (true);

-- Create storage bucket for audio files
insert into storage.buckets (id, name, public)
values ('audio-transcriptions', 'audio-transcriptions', true)
on conflict (id) do nothing;

-- Set up storage policies
create policy "Public Access"
on storage.objects for select
using ( bucket_id = 'audio-transcriptions' );

create policy "Public Upload"
on storage.objects for insert
with check ( bucket_id = 'audio-transcriptions' );
