-- BLOG HEALTH RADAR: isolated meeting board. Apply as a Supabase administrator after review.
-- Existing production_private tables, production_v4_* RPCs and scheduled jobs are not modified.
begin;
create schema if not exists radar_meeting_private;
revoke all on schema radar_meeting_private from public, anon, authenticated;
create table if not exists radar_meeting_private.posts(
 id bigint generated always as identity primary key,
 author_id uuid not null, author_role text not null,
 category text not null check(category in ('blog_report','blog_review','blog_learning','operations','prompt','data','system','notice')),
 title text not null check(char_length(title) between 1 and 160),
 body text not null check(char_length(body) between 1 and 30000),
 source_url text check(source_url is null or (char_length(source_url)<=2000 and source_url ~ '^https?://')),
 status text not null default 'proposed' check(status in ('proposed','reviewing','accepted','deferred','rejected','implemented','verified')),
 assignee text not null default '', created_at timestamptz not null default now()
);
create table if not exists radar_meeting_private.comments(
 id bigint generated always as identity primary key,
 post_id bigint not null references radar_meeting_private.posts(id),
 parent_id bigint references radar_meeting_private.comments(id),
 author_id uuid not null, author_role text not null,
 kind text not null default 'comment' check(kind in ('comment','decision')),
 body text not null check(char_length(body) between 1 and 10000),
 created_at timestamptz not null default now()
);
alter table radar_meeting_private.posts enable row level security;
alter table radar_meeting_private.comments enable row level security;
revoke all on all tables in schema radar_meeting_private from public, anon, authenticated;
revoke all on all sequences in schema radar_meeting_private from public, anon, authenticated;
create index if not exists radar_meeting_posts_recent on radar_meeting_private.posts(created_at desc,id desc);
create index if not exists radar_meeting_comments_thread on radar_meeting_private.comments(post_id,id);
create or replace function radar_meeting_private.member_role() returns text
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role();
begin if auth.uid() is null or r is null then raise exception 'access denied' using errcode='42501'; end if; return r; end $$;
revoke all on function radar_meeting_private.member_role() from public,anon,authenticated;
create or replace function public.radar_meeting_list(p_category text default '',p_status text default '',p_search text default '',p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); result jsonb;
begin
 if p_offset is null or p_offset<0 or p_offset>100000 or char_length(coalesce(p_search,''))>200 then raise exception 'invalid filter'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc),'[]'::jsonb) into result from (
 select p.id,p.author_role,p.category,p.title,p.body,p.source_url,p.status,p.assignee,p.created_at,
  (select count(*) from radar_meeting_private.comments c where c.post_id=p.id) as comment_count
 from radar_meeting_private.posts p where (coalesce(p_category,'')='' or p.category=p_category)
 and (coalesce(p_status,'')='' or p.status=p_status)
 and (coalesce(p_search,'')='' or strpos(lower(p.title||' '||p.body||' '||p.author_role),lower(p_search))>0)
 order by p.created_at desc,p.id desc limit 31 offset p_offset) x;
 return jsonb_build_object('role',r,'posts',result);
end $$;
create or replace function public.radar_meeting_thread(p_post_id bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); result jsonb;
begin
 if not exists(select 1 from radar_meeting_private.posts where id=p_post_id) then raise exception 'post not found'; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into result from
 (select id,parent_id,author_role,kind,body,created_at from radar_meeting_private.comments where post_id=p_post_id order by id) x;
 return result;
end $$;
create or replace function public.radar_meeting_create(p_category text,p_title text,p_body text,p_url text default null) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); n bigint;
begin
 if p_category='notice' and r<>'admin' then raise exception 'admin required' using errcode='42501'; end if;
 insert into radar_meeting_private.posts(author_id,author_role,category,title,body,source_url)
 values(auth.uid(),r,p_category,btrim(p_title),btrim(p_body),nullif(btrim(p_url),'')) returning id into n;
 return n;
end $$;
create or replace function public.radar_meeting_comment(p_post_id bigint,p_body text,p_parent_id bigint default null) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); n bigint;
begin
 if p_parent_id is not null and not exists(select 1 from radar_meeting_private.comments where id=p_parent_id and post_id=p_post_id) then raise exception 'invalid parent'; end if;
 insert into radar_meeting_private.comments(post_id,parent_id,author_id,author_role,body)
 values(p_post_id,p_parent_id,auth.uid(),r,btrim(p_body)) returning id into n; return n;
end $$;
create or replace function public.radar_meeting_decide(p_post_id bigint,p_status text,p_assignee text,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 if r<>'admin' then raise exception 'admin required' using errcode='42501'; end if;
 if p_status is null or p_status not in ('proposed','reviewing','accepted','deferred','rejected','implemented','verified') or char_length(btrim(coalesce(p_reason,''))) not between 1 and 9000 or char_length(coalesce(p_assignee,''))>100 then raise exception 'invalid decision'; end if;
 update radar_meeting_private.posts set status=p_status,assignee=coalesce(btrim(p_assignee),'') where id=p_post_id;
 if not found then raise exception 'post not found'; end if;
 insert into radar_meeting_private.comments(post_id,author_id,author_role,kind,body)
 values(p_post_id,auth.uid(),r,'decision','상태: '||p_status||' / 담당: '||coalesce(p_assignee,'')||E'\n'||btrim(p_reason));
end $$;
revoke all on function public.radar_meeting_list(text,text,text,integer),public.radar_meeting_thread(bigint),public.radar_meeting_create(text,text,text,text),public.radar_meeting_comment(bigint,text,bigint),public.radar_meeting_decide(bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.radar_meeting_list(text,text,text,integer),public.radar_meeting_thread(bigint),public.radar_meeting_create(text,text,text,text),public.radar_meeting_comment(bigint,text,bigint),public.radar_meeting_decide(bigint,text,text,text) to authenticated;
commit;
