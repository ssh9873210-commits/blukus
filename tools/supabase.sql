-- Block Puzzle 온라인 랭킹 설정
-- 수파베이스 대시보드 → SQL Editor → New query 에 전체를 붙여넣고 Run.
-- 여러 번 실행해도 안전하다 (이미 있는 기록은 그대로 둔다).
--
-- 호스트 비밀번호(랭킹 삭제용): 처음 실행할 때만 아래 '여기에-호스트-비밀번호' 를 바꿔서 실행.
-- 이미 정했다면 그대로 두고 실행해도 바뀌지 않는다.
-- 나중에 바꾸려면: update public.host_config set pin = '새비밀번호';

create extension if not exists pgcrypto with schema extensions;

-- 1) 랭킹 표: 닉네임별 역대 최고 라운드 + 닉네임 비밀번호(암호화해서 저장)
create table if not exists public.ranking (
  name text primary key check (char_length(name) between 1 and 12),
  best int  not null default 0 check (best between 0 and 50),
  at   timestamptz not null default now()   -- 최고 기록을 세운 시각 (같은 라운드면 먼저 세운 사람이 위)
);
alter table public.ranking add column if not exists pin_hash text;
alter table public.ranking add column if not exists fails int not null default 0;
alter table public.ranking add column if not exists locked_until timestamptz;

-- 2) 호스트 비밀번호 (학생은 읽을 수 없는 표)
create table if not exists public.host_config (
  id  int primary key default 1 check (id = 1),
  pin text not null
);
insert into public.host_config (id, pin) values (1, '여기에-호스트-비밀번호')
on conflict (id) do nothing;

-- 3) 보안: 누구나 랭킹의 닉네임·라운드·시각만 읽을 수 있다 (비밀번호 칸은 못 읽음).
--    쓰기·삭제는 아래 함수로만.
alter table public.ranking enable row level security;
alter table public.host_config enable row level security;
drop policy if exists "ranking read" on public.ranking;
create policy "ranking read" on public.ranking for select using (true);
revoke all on public.ranking from anon, authenticated;
grant select (name, best, at) on public.ranking to anon, authenticated;
revoke all on public.host_config from anon, authenticated;

-- 4) 닉네임 확인
--    'ok' 비밀번호 맞음 / 'new' 새로 만듦 / 'absent' 없는 닉네임(p_create=false 일 때)
--    'wrong' 비밀번호 틀림 / 'locked' 5번 틀려서 1분 잠김
create or replace function public.claim_name(p_name text, p_pin text, p_create boolean)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r ranking%rowtype;
begin
  p_name := btrim(p_name);
  if char_length(p_name) not between 1 and 12 or p_pin !~ '^[0-9]{4}$' then
    raise exception 'invalid';
  end if;
  select * into r from ranking where name = p_name for update;
  if not found then
    if not p_create then return 'absent'; end if;
    insert into ranking (name, pin_hash) values (p_name, crypt(p_pin, gen_salt('bf')));
    return 'new';
  end if;
  if r.locked_until is not null and r.locked_until > now() then return 'locked'; end if;
  if r.pin_hash is null then -- 비밀번호 기능 전에 만든 기록: 처음 넣은 비밀번호로 정한다
    update ranking set pin_hash = crypt(p_pin, gen_salt('bf')), fails = 0 where name = p_name;
    return 'ok';
  end if;
  if r.pin_hash = crypt(p_pin, r.pin_hash) then
    update ranking set fails = 0, locked_until = null where name = p_name;
    return 'ok';
  end if;
  -- 5번 틀리면 1분 잠그고 횟수를 다시 센다
  update ranking set
    fails = case when fails + 1 >= 5 then 0 else fails + 1 end,
    locked_until = case when fails + 1 >= 5 then now() + interval '1 minute' end
  where name = p_name;
  return 'wrong';
end $$;

-- 5) 라운드 클리어 기록: 비밀번호가 맞고, 최고 기록보다 정확히 1 높을 때만 올린다.
--    돌려주는 값: 지금 서버 기록 (비밀번호가 틀리면 -1)
drop function if exists public.submit_round(text, int);
create or replace function public.submit_round(p_name text, p_pin text, p_round int)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare r ranking%rowtype;
begin
  p_name := btrim(p_name);
  if char_length(p_name) not between 1 and 12 or p_round not between 1 and 50 or p_pin !~ '^[0-9]{4}$' then
    raise exception 'invalid';
  end if;
  select * into r from ranking where name = p_name for update;
  if not found then
    -- 호스트가 지운 닉네임이면 이 비밀번호로 다시 만든다
    insert into ranking (name, pin_hash) values (p_name, crypt(p_pin, gen_salt('bf')))
    returning * into r;
  elsif r.pin_hash is null then
    update ranking set pin_hash = crypt(p_pin, gen_salt('bf')) where name = p_name;
  elsif r.pin_hash <> crypt(p_pin, r.pin_hash) then
    return -1;
  end if;
  if p_round = r.best + 1 then
    update ranking set best = p_round, at = now() where name = p_name;
    return p_round;
  end if;
  return r.best;
end $$;

-- 6) 호스트: 비밀번호 확인, 닉네임 하나 삭제(비밀번호도 함께 지워져 다시 만들 수 있음), 전체 삭제
create or replace function public.host_check(p_pin text)
returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from host_config where pin = p_pin);
$$;

create or replace function public.host_delete(p_pin text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not host_check(p_pin) then raise exception 'denied'; end if;
  delete from ranking where name = p_name;
end $$;

create or replace function public.host_clear(p_pin text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not host_check(p_pin) then raise exception 'denied'; end if;
  delete from ranking where true;
end $$;

revoke all on function public.claim_name(text, text, boolean), public.submit_round(text, text, int),
  public.host_check(text), public.host_delete(text, text), public.host_clear(text) from public;
grant execute on function public.claim_name(text, text, boolean), public.submit_round(text, text, int),
  public.host_check(text), public.host_delete(text, text), public.host_clear(text) to anon;
