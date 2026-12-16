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

-- 서버 비밀값 (로그인 쿠키 서명 키 등). 환경변수가 없으면 처음 실행될 때 자동으로 만들어 여기에 보관
create table if not exists app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

-- 이메일 (아이디·비밀번호 찾기용)
alter table users add column if not exists email text;
alter table users add column if not exists email_verified_at timestamptz;
create unique index if not exists users_email_unique on users (lower(email)) where email is not null;

-- 메일로 보내는 인증번호·재설정 링크. 원래 값은 저장하지 않고 해시만 저장
create table if not exists email_codes (
  id serial primary key,
  user_id int references users(id) on delete cascade,
  purpose text not null check (purpose in ('verify', 'reset', 'find_id')),
  email text not null,
  code_hash text not null,
  attempts int not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_codes_lookup on email_codes (purpose, code_hash);
create index if not exists email_codes_recent on email_codes (lower(email), created_at);

-- 인증 전 이메일은 겹쳐도 되고, 인증된 이메일만 계정마다 달라야 함
drop index if exists users_email_unique;
create unique index if not exists users_email_verified_unique on users (lower(email)) where email_verified_at is not null;

-- 지원자 안내 (면접 일정 등). 지원한 학생에게만 보임
alter table clubs add column if not exists applicant_note text not null default '';

-- 공지사항
create table if not exists notices (
  id serial primary key,
  title text not null,
  body text not null default '',
  pinned boolean not null default false,
  author_id int references users(id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 변경 기록 (누가 언제 무엇을 바꿨는지)
create table if not exists activity_log (
  id serial primary key,
  actor_id int references users(id) on delete set null,
  actor_name text not null default '',
  actor_role text not null default '',
  club_id int references clubs(id) on delete set null,
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists activity_log_time on activity_log (created_at desc);

alter table clubs add column if not exists logo_updated_at timestamptz;
-- 비밀번호를 바꾸면 다른 기기의 로그인을 끊기 위한 번호
alter table users add column if not exists session_version int not null default 0;

create table if not exists club_logos (
  club_id int primary key references clubs(id) on delete cascade,
  mime text not null,
  data bytea not null,
  updated_at timestamptz not null default now()
);
`;
