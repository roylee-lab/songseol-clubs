// 데이터베이스 구조. 모두 "if not exists"라서 여러 번 실행해도 안전합니다.
// 나중에 컬럼을 추가하고 싶으면 맨 아래에 "alter table ... add column if not exists ..." 를 덧붙이면 됩니다.
export const SCHEMA_SQL = `
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  cohort_label text not null default '94기',
  recruit_open boolean not null default false,
  recruit_start date,
  recruit_end date,
  notice text not null default '',
  max_applications int not null default 2,
  results_public boolean not null default false,
  signup_open boolean not null default true,
  signup_code text not null default '',
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict (id) do nothing;

create table if not exists clubs (
  id serial primary key,
  name text not null unique,
  category text not null default '',
  summary text not null default '',
  description text not null default '',
  activities text not null default '',
  apply_question text not null default '',
  recruiting boolean not null default false,
  capacity int,
  sort_order int not null default 0,
  poster_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists club_posters (
  club_id int primary key references clubs(id) on delete cascade,
  mime text not null,
  data bytea not null,
  updated_at timestamptz not null default now()
);

create table if not exists members (
  id serial primary key,
  club_id int not null references clubs(id) on delete cascade,
  student_no text not null,
  name text not null,
  role text not null default '부원',
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (club_id, student_no)
);
create index if not exists members_student_idx on members (student_no);

create table if not exists users (
  id serial primary key,
  username text not null unique,
  password_hash text not null,
  name text not null,
  student_no text,
  role text not null check (role in ('admin', 'leader', 'student')),
  club_id int references clubs(id) on delete set null,
  must_change_password boolean not null default false,
  failed_logins int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists applications (
  id serial primary key,
  club_id int not null references clubs(id) on delete cascade,
  user_id int not null references users(id) on delete cascade,
  student_no text not null,
  name text not null,
  motivation text not null default '',
  answer text not null default '',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  memo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, user_id)
);
create index if not exists applications_user_idx on applications (user_id);
`;
