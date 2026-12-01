-- V4.6: shared reference library for all enabled production members.
-- Write authorization stays separate: do not change can_read or can_read_channel.
-- Apply after 20261202_production_v4_collector.sql.
begin;
create or replace function public.production_v4_performance(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role(); result jsonb;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 if from_date is null or to_date is null or to_date<from_date or to_date-from_date>92 then raise exception 'invalid date range'; end if;
 select coalesce(jsonb_agg(to_jsonb(z) order by z.period_end desc,z.observed_on desc,z.channel,z.platform,z.video_key),'[]'::jsonb) into result
 from (
 select p.id,p.channel,p.platform,p.video_key,p.video_url,p.title,p.published_on,p.period_start,p.period_end,p.observed_on,p.collected_at,p.metrics,p.source,
  pr.owner as producer,pr.task_date,st.payload->>'article' as article
 from production_private.performance p
 left join lateral (select x.owner,x.task_date,x.id from production_private.reports x where x.channel=p.channel and x.kind='publication' and (x.payload->>p.platform)=p.video_url order by x.id desc limit 1) pr on true
 left join lateral (select x.payload from production_private.reports x where x.channel=p.channel and x.owner=pr.owner and x.task_date=pr.task_date and x.kind='stage' order by x.id desc limit 1) st on true
 where p.period_end between from_date and to_date
 order by p.period_end desc,p.observed_on desc,p.id desc limit 10000
 ) z;
 return result;
end $$;

create or replace function public.production_v4_performance_reviews(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=production_private.current_role(); result jsonb;
begin
 if r is null then raise exception 'access denied' using errcode='42501'; end if;
 if from_date is null or to_date is null or to_date<from_date or to_date-from_date>92 then raise exception 'invalid date range'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'channel',x.channel,'week_start',x.week_start,'kind',x.kind,'author_role',x.author_role,'body',x.body,'created_at',x.created_at) order by x.week_start desc,x.id desc),'[]'::jsonb) into result
 from production_private.performance_reviews x where x.week_start between from_date and to_date;
 return result;
end $$;

create or replace function public.production_v4_reports(from_date date,to_date date) returns jsonb
language plpgsql stable security definer set search_path=''
as $$ declare r text:=production_private.current_role(); result jsonb; begin
if r is null then raise exception 'access denied' using errcode='42501'; end if;
if from_date is null or to_date is null or to_date<from_date or to_date-from_date>31 then raise exception 'invalid date range'; end if;
select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'date',x.task_date,'channel',x.channel,'owner',x.owner,'kind',x.kind,'payload',x.payload,'created_at',x.created_at) order by x.id),'[]'::jsonb)
into result from production_private.reports x
where x.task_date between from_date and to_date;
return result;
end $$;


revoke all on function public.production_v4_reports(date,date),public.production_v4_performance(date,date),public.production_v4_performance_reviews(date,date) from public,anon,authenticated;
grant execute on function public.production_v4_reports(date,date),public.production_v4_performance(date,date),public.production_v4_performance_reviews(date,date) to authenticated;
commit;
