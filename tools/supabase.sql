-- Block Puzzle 온라인 랭킹 설정
-- 수파베이스 대시보드 → SQL Editor → New query 에 전체를 붙여넣고 Run.
-- 실행 전에 아래 '여기에-호스트-비밀번호' 를 원하는 비밀번호로 바꾸세요 (랭킹 삭제용).

-- 1) 랭킹 표: 닉네임별 역대 최고 라운드
create table if not exists public.ranking (
  name text primary key check (char_length(name) between 1 and 12),
  best int  not null default 0 check (best between 0 and 50),
  at   timestamptz not null default now()   -- 최고 기록을 세운 시각 (같은 라운드면 먼저 세운 사람이 위)
);

-- 2) 호스트 비밀번호 (학생은 읽을 수 없는 표)
create table if not exists public.host_config (
  id  int primary key default 1 check (id = 1),
  pin text not null
);
insert into public.host_config (id, pin) values (1, '여기에-호스트-비밀번호')
on conflict (id) do update set pin = excluded.pin;

-- 3) 보안: 누구나 랭킹을 '읽기'만 가능. 쓰기·삭제는 아래 함수로만.
alter table public.ranking enable row level security;
alter table public.host_config enable row level security;
drop policy if exists "ranking read" on public.ranking;
create policy "ranking read" on public.ranking for select using (true);
grant select on public.ranking to anon, authenticated;
revoke insert, update, delete on public.ranking from anon, authenticated;
revoke all on public.host_config from anon, authenticated;

-- 4) 라운드 클리어 기록: 최고 기록보다 높을 때만 갱신.
--    한 번에 1라운드씩만 올릴 수 있어 큰 점수를 한 번에 조작하기 어렵다.
create or replace function public.submit_round(p_name text, p_round int)
returns int language plpgsql security definer set search_path = public as $$
declare cur int;
begin
  p_name := btrim(p_name);
  if char_length(p_name) not between 1 and 12 or p_round not between 1 and 50 then
    raise exception 'invalid';
  end if;
  select best into cur from ranking where name = p_name for update;
  if cur is null then
    if p_round <> 1 then return 0; end if;
    insert into ranking (name, best) values (p_name, 1);
    return 1;
  end if;
  if p_round = cur + 1 then
    update ranking set best = p_round, at = now() where name = p_name;
    return p_round;
  end if;
  return cur;
end $$;

-- 5) 호스트: 비밀번호 확인, 닉네임 하나 삭제, 전체 삭제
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

revoke all on function public.submit_round(text, int), public.host_check(text),
  public.host_delete(text, text), public.host_clear(text) from public;
grant execute on function public.submit_round(text, int), public.host_check(text),
  public.host_delete(text, text), public.host_clear(text) to anon;
