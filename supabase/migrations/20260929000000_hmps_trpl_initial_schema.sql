-- ==============================================================================
-- HMPS TRPL Polmed - Database Schema Migration
-- Himpunan Mahasiswa Program Studi Teknologi Rekayasa Perangkat Lunak
-- Politeknik Negeri Medan
-- ==============================================================================

-- 1. PROFILES TABLE (Extends Supabase auth.users)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  full_name text not null,
  nim text, -- Nomor Induk Mahasiswa
  role text not null default 'participant' check (role in ('admin', 'committee', 'participant')),
  major text not null default 'Teknologi Rekayasa Perangkat Lunak',
  institution text not null default 'Politeknik Negeri Medan',
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trigger to auto-create profile on Supabase auth signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, nim, role, major, institution, phone)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', 'Mahasiswa TRPL'),
    coalesce(new.raw_user_meta_data->>'nim', null),
    coalesce(new.raw_app_meta_data->>'role', 'participant'),
    coalesce(new.raw_user_meta_data->>'major', 'Teknologi Rekayasa Perangkat Lunak'),
    coalesce(new.raw_user_meta_data->>'institution', 'Politeknik Negeri Medan'),
    coalesce(new.raw_user_meta_data->>'phone', null)
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    updated_at = now();
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. EVENTS TABLE (Seminars, Workshops, Project Showcases)
create table if not exists public.events (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  slug text unique not null,
  description text not null,
  event_type text not null default 'seminar' check (event_type in ('seminar', 'workshop', 'project_showcase', 'hackathon')),
  event_date timestamptz not null,
  location text not null default 'Aula Gedung Direktorat Polmed',
  banner_url text,
  max_participants int default 200,
  is_published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. EVENT REGISTRATIONS TABLE
create table if not exists public.event_registrations (
  id uuid default gen_random_uuid() primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  attendance_status text not null default 'registered' check (attendance_status in ('registered', 'attended', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

-- 4. PROJECTS TABLE (Karya / Proyek Perangkat Lunak yang didaftarkan)
create table if not exists public.projects (
  id uuid default gen_random_uuid() primary key,
  event_id uuid references public.events(id) on delete set null,
  leader_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  abstract text not null,
  category text not null default 'web_development' check (category in ('web_development', 'mobile_app', 'ai_ml', 'iot', 'game_dev', 'ui_ux', 'other')),
  team_name text,
  team_members jsonb not null default '[]'::jsonb,
  supervisor_name text,
  repository_url text,
  demo_url text,
  status text not null default 'submitted' check (status in ('draft', 'submitted', 'in_review', 'revision_required', 'accepted', 'rejected', 'completed')),
  score numeric(5,2),
  feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. PROJECT REQUIREMENTS TABLE (Checklist / Required Deliverables)
create table if not exists public.project_requirements (
  id uuid default gen_random_uuid() primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  description text,
  is_mandatory boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'submitted', 'approved', 'rejected')),
  submission_url text,
  due_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. PROJECT MESSAGES TABLE (Review & Discussion Thread)
create table if not exists public.project_messages (
  id uuid default gen_random_uuid() primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

-- 7. PROJECT ATTACHMENTS TABLE
create table if not exists public.project_attachments (
  id uuid default gen_random_uuid() primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete set null,
  file_name text not null,
  file_url text not null,
  file_type text,
  created_at timestamptz not null default now()
);

-- ==============================================================================
-- INDEXES (Explicit Foreign Key & Search Indexes as per Best Practices)
-- ==============================================================================
create index if not exists events_slug_idx on public.events(slug);
create index if not exists events_created_by_idx on public.events(created_by);

create index if not exists event_registrations_event_id_idx on public.event_registrations(event_id);
create index if not exists event_registrations_user_id_idx on public.event_registrations(user_id);

create index if not exists projects_event_id_idx on public.projects(event_id);
create index if not exists projects_leader_id_idx on public.projects(leader_id);
create index if not exists projects_status_idx on public.projects(status);
create index if not exists projects_created_at_idx on public.projects(created_at desc);

create index if not exists project_requirements_project_id_idx on public.project_requirements(project_id);
create index if not exists project_messages_project_id_idx on public.project_messages(project_id);
create index if not exists project_messages_sender_id_idx on public.project_messages(sender_id);
create index if not exists project_attachments_project_id_idx on public.project_attachments(project_id);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_registrations enable row level security;
alter table public.projects enable row level security;
alter table public.project_requirements enable row level security;
alter table public.project_messages enable row level security;
alter table public.project_attachments enable row level security;

-- Helper function: check if current authenticated user is admin or committee
create or replace function public.is_admin_or_committee()
returns boolean as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'committee')
  );
$$ language sql security definer set search_path = public stable;

-- PROFILES POLICIES
create policy "Public profiles are viewable by everyone"
  on public.profiles for select
  using (true);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Admins can manage all profiles"
  on public.profiles for all
  to authenticated
  using (public.is_admin_or_committee());

-- EVENTS POLICIES
create policy "Published events are viewable by everyone"
  on public.events for select
  using (is_published = true or public.is_admin_or_committee());

create policy "Admins and committee can create/edit events"
  on public.events for all
  to authenticated
  using (public.is_admin_or_committee());

-- EVENT REGISTRATIONS POLICIES
create policy "Users can view their own registrations"
  on public.event_registrations for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin_or_committee());

create policy "Users can register themselves for events"
  on public.event_registrations for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can cancel their own registrations"
  on public.event_registrations for delete
  to authenticated
  using (auth.uid() = user_id or public.is_admin_or_committee());

-- PROJECTS POLICIES
create policy "Anyone can view accepted projects"
  on public.projects for select
  using (status = 'accepted' or auth.uid() = leader_id or public.is_admin_or_committee());

create policy "Authenticated users can submit a project"
  on public.projects for insert
  to authenticated
  with check (auth.uid() = leader_id);

create policy "Team leaders can update their draft or revision_required projects"
  on public.projects for update
  to authenticated
  using (auth.uid() = leader_id and status in ('draft', 'revision_required', 'submitted'))
  with check (auth.uid() = leader_id);

create policy "Admins and committee have full control on projects"
  on public.projects for all
  to authenticated
  using (public.is_admin_or_committee());

-- PROJECT REQUIREMENTS POLICIES
create policy "View project requirements"
  on public.project_requirements for select
  to authenticated
  using (
    exists (
      select 1 from public.projects
      where public.projects.id = public.project_requirements.project_id
        and (public.projects.leader_id = auth.uid() or public.is_admin_or_committee())
    )
  );

create policy "Leaders can submit requirements"
  on public.project_requirements for update
  to authenticated
  using (
    exists (
      select 1 from public.projects
      where public.projects.id = public.project_requirements.project_id
        and public.projects.leader_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.projects
      where public.projects.id = public.project_requirements.project_id
        and public.projects.leader_id = auth.uid()
    )
  );

create policy "Admins have full control on project requirements"
  on public.project_requirements for all
  to authenticated
  using (public.is_admin_or_committee());

-- PROJECT MESSAGES POLICIES
create policy "Members and admins can view project messages"
  on public.project_messages for select
  to authenticated
  using (
    sender_id = auth.uid() or
    exists (
      select 1 from public.projects
      where public.projects.id = public.project_messages.project_id
        and (public.projects.leader_id = auth.uid() or public.is_admin_or_committee())
    )
  );

create policy "Members and admins can send project messages"
  on public.project_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid() and
    exists (
      select 1 from public.projects
      where public.projects.id = public.project_messages.project_id
        and (public.projects.leader_id = auth.uid() or public.is_admin_or_committee())
    )
  );

-- PROJECT ATTACHMENTS POLICIES
create policy "Project members and admins can view attachments"
  on public.project_attachments for select
  to authenticated
  using (
    exists (
      select 1 from public.projects
      where public.projects.id = public.project_attachments.project_id
        and (public.projects.leader_id = auth.uid() or public.is_admin_or_committee())
    )
  );

create policy "Project members and admins can upload attachments"
  on public.project_attachments for insert
  to authenticated
  with check (
    uploader_id = auth.uid() and
    exists (
      select 1 from public.projects
      where public.projects.id = public.project_attachments.project_id
        and (public.projects.leader_id = auth.uid() or public.is_admin_or_committee())
    )
  );
