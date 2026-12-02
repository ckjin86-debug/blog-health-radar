-- Add an audited path for recent missed PD reports; the same-day endpoint is unchanged.
begin;

alter table production_private.video_pd_reports add column if not exists late_reason text;

create or replace function public.production_v4_video_pd_report_backfill(
 p_version bigint,p_date date,p_channel text,p_topic text,p_direction text,p_reason text,p_improvement text,p_late_reason text
) returns bigint language plpgsql security definer set search_path='' as $$
declare
 r text:=production_private.video_pd_role();
 d date:=production_private.video_pd_today();
 cfg production_private.config%rowtype;
 a jsonb; ch jsonb; producer text; pd text; id_new bigint;
begin
 if p_date is null or p_date>=d or p_date<d-7 then
  raise exception 'backfill date must be within the preceding seven KST dates';
 end if;
 if p_channel is null then raise exception 'channel required'; end if;
 select * into cfg from production_private.config where id for share;
 if not found or cfg.version is distinct from p_version then raise exception 'configuration changed; reload'; end if;
 a:=production_private.assigned(cfg.payload,p_date,p_channel);
 select value into ch from jsonb_array_elements(cfg.payload->'channels') where value->>'id'=p_channel;
 producer:=a->>'owner';
 pd:=production_private.video_pd_owner(producer);
 if a is null or ch is null or producer is null or coalesce((a->>'skip')::boolean,false) or r is distinct from pd or r='admin' then
  raise exception 'assigned PD required' using errcode='42501';
 end if;
 if coalesce(ch->>'youtube','')='' and coalesce(ch->>'clip','')='' then raise exception 'no video platform'; end if;
 perform production_private.video_pd_lock(p_channel);
 -- A historical report must not claim later decisions or consume pending improvements.
 insert into production_private.video_pd_reports(production_date,channel,channel_name,producer_role,pd_role,has_youtube,has_clip,config_version,topic,direction,rationale,improvement,late_reason,actor)
 values(p_date,p_channel,coalesce(nullif(ch->>'name',''),p_channel),producer,pd,
  coalesce(ch->>'youtube','')<>'',coalesce(ch->>'clip','')<>'',cfg.version,
  production_private.video_pd_text(p_topic,500),production_private.video_pd_text(p_direction,8000),
  production_private.video_pd_text(p_reason,8000),production_private.video_pd_text(p_improvement,8000),
  production_private.video_pd_text(p_late_reason,1000),auth.uid())
 returning id into id_new;
 return id_new;
end $$;

revoke all on function public.production_v4_video_pd_report_backfill(bigint,date,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.production_v4_video_pd_report_backfill(bigint,date,text,text,text,text,text,text) to authenticated;

notify pgrst, 'reload schema';
commit;
