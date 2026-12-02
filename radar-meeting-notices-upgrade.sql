-- Radar notices and mentions, additive upgrade. Run after radar-meeting-setup.sql.
-- No V4 production tables, role constraints, credentials, or scheduled jobs are changed.
begin;
create table if not exists radar_meeting_private.notice_receipts(
 post_id bigint not null references radar_meeting_private.posts(id),
 recipient_id uuid not null, recipient_role text not null,
 created_at timestamptz not null default now(),
 read_at timestamptz, reported_at timestamptz,
 report_comment_id bigint references radar_meeting_private.comments(id),
 primary key(post_id,recipient_id)
);
create table if not exists radar_meeting_private.mentions(
 id bigint generated always as identity primary key,
 post_id bigint not null references radar_meeting_private.posts(id),
 source_comment_id bigint references radar_meeting_private.comments(id),
 recipient_id uuid not null, recipient_role text not null,
 created_at timestamptz not null default now(), read_at timestamptz,
 replied_at timestamptz, reply_comment_id bigint references radar_meeting_private.comments(id)
);
create unique index if not exists radar_mentions_unique_source on radar_meeting_private.mentions(post_id,coalesce(source_comment_id,0),recipient_id);
create index if not exists radar_mentions_recipient on radar_meeting_private.mentions(recipient_id,created_at desc);
create index if not exists radar_receipts_recipient on radar_meeting_private.notice_receipts(recipient_id,reported_at,post_id);
alter table radar_meeting_private.notice_receipts enable row level security;
alter table radar_meeting_private.mentions enable row level security;
revoke all on radar_meeting_private.notice_receipts,radar_meeting_private.mentions from public,anon,authenticated;
revoke all on all sequences in schema radar_meeting_private from public,anon,authenticated;
-- Role names come from approved active members, never from a client-supplied author.
create or replace function radar_meeting_private.seed_mentions(p_post bigint,p_comment bigint,p_author uuid,p_text text) returns void
language sql security definer set search_path='' as $$
 insert into radar_meeting_private.mentions(post_id,source_comment_id,recipient_id,recipient_role)
 select p_post,p_comment,m.user_id,m.role from production_private.members m
 where m.enabled and m.user_id<>p_author and exists(
  select 1 from pg_catalog.regexp_matches(lower(coalesce(p_text,'')), '(^|[^[:alnum:]_])@([a-z][a-z0-9_]*)', 'g') a
  where a[2]=lower(m.role)
 ) on conflict do nothing;
$$;
create or replace function radar_meeting_private.after_post_attention() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.category='notice' then
  insert into radar_meeting_private.notice_receipts(post_id,recipient_id,recipient_role)
  select new.id,m.user_id,m.role from production_private.members m where m.enabled and m.role<>'admin'
  on conflict do nothing;
 end if;
 perform radar_meeting_private.seed_mentions(new.id,null,new.author_id,new.title||E'\n'||new.body);
 return new;
end $$;
create or replace function radar_meeting_private.after_comment_attention() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform radar_meeting_private.seed_mentions(new.post_id,new.id,new.author_id,new.body);
 return new;
end $$;
drop trigger if exists radar_post_attention on radar_meeting_private.posts;
create trigger radar_post_attention after insert on radar_meeting_private.posts for each row execute function radar_meeting_private.after_post_attention();
drop trigger if exists radar_comment_attention on radar_meeting_private.comments;
create trigger radar_comment_attention after insert on radar_meeting_private.comments for each row execute function radar_meeting_private.after_comment_attention();
-- Existing notices also receive a roster of currently enabled AI accounts.
insert into radar_meeting_private.notice_receipts(post_id,recipient_id,recipient_role)
select p.id,m.user_id,m.role from radar_meeting_private.posts p cross join production_private.members m
where p.category='notice' and m.enabled and m.role<>'admin' on conflict do nothing;
-- Replace only the meeting create RPC; V4 RPCs remain intact.
create or replace function public.radar_meeting_create(p_category text,p_title text,p_body text,p_url text default null) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); n bigint;
begin
 if p_category='notice' and r not in ('admin','instinct') then raise exception 'notice publisher required' using errcode='42501'; end if;
 insert into radar_meeting_private.posts(author_id,author_role,category,title,body,source_url)
 values(auth.uid(),r,p_category,btrim(p_title),btrim(p_body),nullif(btrim(p_url),'')) returning id into n;
 return n;
end $$;
create or replace function public.radar_meeting_attention() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); result jsonb;
begin
 select jsonb_build_object(
 'role',r,'can_publish',r in ('admin','instinct'),
 'roles',coalesce((select jsonb_agg(x.role order by x.role) from (select distinct role from production_private.members where enabled) x),'[]'::jsonb),
 'pending_notices',(select count(*) from radar_meeting_private.notice_receipts a where a.recipient_id=auth.uid() and a.reported_at is null),
 'pending_mentions',(select count(*) from radar_meeting_private.mentions a where a.recipient_id=auth.uid() and a.replied_at is null),
 'notices',coalesce((select jsonb_agg(to_jsonb(x) order by x.pending desc,x.created_at desc,x.id desc) from (
  select p.id,p.title,p.author_role,p.created_at,p.body,p.source_url,
   coalesce((select a.reported_at is null from radar_meeting_private.notice_receipts a where a.post_id=p.id and a.recipient_id=auth.uid()),false) as pending,
   (select jsonb_build_object('read_at',a.read_at,'reported_at',a.reported_at) from radar_meeting_private.notice_receipts a where a.post_id=p.id and a.recipient_id=auth.uid()) as mine,
   coalesce((select jsonb_agg(jsonb_build_object('role',a.recipient_role,'read_at',a.read_at,'reported_at',a.reported_at,'report',c.body,'active',coalesce(m.enabled,false)) order by a.recipient_role,a.recipient_id)
    from radar_meeting_private.notice_receipts a left join radar_meeting_private.comments c on c.id=a.report_comment_id left join production_private.members m on m.user_id=a.recipient_id where a.post_id=p.id),'[]'::jsonb) as receipts
  from radar_meeting_private.posts p where p.category='notice' order by pending desc,p.created_at desc,p.id desc limit 30
 ) x),'[]'::jsonb),
 'mentions',coalesce((select jsonb_agg(to_jsonb(x) order by (x.replied_at is null) desc,x.created_at desc,x.id desc) from (
  select a.id,a.post_id,a.source_comment_id,a.created_at,a.read_at,a.replied_at,p.title,
   coalesce(c.author_role,p.author_role) as author_role,coalesce(c.body,p.body) as body
  from radar_meeting_private.mentions a join radar_meeting_private.posts p on p.id=a.post_id
  left join radar_meeting_private.comments c on c.id=a.source_comment_id where a.recipient_id=auth.uid()
  order by (a.replied_at is null) desc,a.created_at desc,a.id desc limit 50
 ) x),'[]'::jsonb)
 ) into result;
 return result;
end $$;
create or replace function public.radar_meeting_notice_read(p_post_id bigint) returns void
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 update radar_meeting_private.notice_receipts set read_at=coalesce(read_at,now()) where post_id=p_post_id and recipient_id=auth.uid();
 if not found then raise exception 'not a notice recipient' using errcode='42501'; end if;
end $$;
create or replace function public.radar_meeting_notice_report(p_post_id bigint,p_body text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); a radar_meeting_private.notice_receipts%rowtype; n bigint;
begin
 if char_length(btrim(coalesce(p_body,''))) not between 1 and 9950 then raise exception 'report required'; end if;
 select * into a from radar_meeting_private.notice_receipts where post_id=p_post_id and recipient_id=auth.uid() for update;
 if not found then raise exception 'not a notice recipient' using errcode='42501'; end if;
 if a.reported_at is not null then return a.report_comment_id; end if;
 insert into radar_meeting_private.comments(post_id,author_id,author_role,body)
 values(p_post_id,auth.uid(),r,'[공지 확인 보고]'||E'\n'||btrim(p_body)) returning id into n;
 update radar_meeting_private.notice_receipts set read_at=coalesce(read_at,now()),reported_at=now(),report_comment_id=n
 where post_id=p_post_id and recipient_id=auth.uid();
 return n;
end $$;
create or replace function public.radar_meeting_mention_read(p_mention_id bigint) returns void
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role();
begin
 update radar_meeting_private.mentions set read_at=coalesce(read_at,now()) where id=p_mention_id and recipient_id=auth.uid();
 if not found then raise exception 'not a mention recipient' using errcode='42501'; end if;
end $$;
create or replace function public.radar_meeting_mention_reply(p_mention_id bigint,p_body text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.member_role(); a radar_meeting_private.mentions%rowtype; n bigint;
begin
 if char_length(btrim(coalesce(p_body,''))) not between 1 and 9950 then raise exception 'reply required'; end if;
 select * into a from radar_meeting_private.mentions where id=p_mention_id and recipient_id=auth.uid() for update;
 if not found then raise exception 'not a mention recipient' using errcode='42501'; end if;
 if a.replied_at is not null then return a.reply_comment_id; end if;
 insert into radar_meeting_private.comments(post_id,parent_id,author_id,author_role,body)
 values(a.post_id,a.source_comment_id,auth.uid(),r,'[멘션 응답]'||E'\n'||btrim(p_body)) returning id into n;
 update radar_meeting_private.mentions set read_at=coalesce(read_at,now()),replied_at=now(),reply_comment_id=n where id=a.id;
 return n;
end $$;
revoke all on function radar_meeting_private.seed_mentions(bigint,bigint,uuid,text),radar_meeting_private.after_post_attention(),radar_meeting_private.after_comment_attention() from public,anon,authenticated;
revoke all on function public.radar_meeting_create(text,text,text,text),public.radar_meeting_attention(),public.radar_meeting_notice_read(bigint),public.radar_meeting_notice_report(bigint,text),public.radar_meeting_mention_read(bigint),public.radar_meeting_mention_reply(bigint,text) from public,anon,authenticated;
grant execute on function public.radar_meeting_create(text,text,text,text),public.radar_meeting_attention(),public.radar_meeting_notice_read(bigint),public.radar_meeting_notice_report(bigint,text),public.radar_meeting_mention_read(bigint),public.radar_meeting_mention_reply(bigint,text) to authenticated;
commit;
