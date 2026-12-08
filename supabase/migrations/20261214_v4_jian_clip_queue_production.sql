-- Queue owns future Jian Clip production; Dec 8 already has Instinct reports.
begin;
do $$
declare p jsonb; old jsonb; a jsonb; d date; j int; k text; patch record; f text;
 cutover constant date:='2026-12-09';
 old_list constant text:=$old$own not in ('pickle','instinct','gemini')$old$;
begin
 select payload into strict p from production_private.config where id for update;
 old:=p;
 if (select count(*) from jsonb_array_elements(p->'channels') c where c->>'id'='jian')<>1
 or not exists (select 1 from jsonb_array_elements(p->'channels') c where c->>'id'='jian' and coalesce(c->>'clip','')<>'' and coalesce(c->>'youtube','')='')
 or (select count(*) from production_private.members where role='que' and enabled)<>1
 or jsonb_array_length(p->'weekly')<>7
 or (p->>'effectiveFrom')::date not between cutover-90 and cutover
 or to_regprocedure('production_private.video_pd_assigned_owner(text,date,jsonb,text)') is null
 then raise exception 'Jian Clip configuration or Queue PD membership did not match'; end if;
 if exists(select 1 from production_private.reports where channel='jian' and task_date>=cutover and owner<>'que')
 or exists(select 1 from production_private.video_pd_reports where channel='jian' and production_date>=cutover and producer_role<>'que')
 then raise exception 'Future Jian records already exist; leave their assignments unchanged'; end if;
 -- Pin the already-effective historical schedule without rewriting existing date overrides or reports.
 d:=(p->>'effectiveFrom')::date;
 while d<cutover loop
  k:=d::text;
  if not coalesce((old->'overrides'->k) ? 'jian',false) then
   a:=old->'weekly'->(extract(isodow from d)::int-1)->'jian';
   if a is not null then
    p:=jsonb_set(p,array['overrides',k],coalesce(p->'overrides'->k,'{}'::jsonb)||jsonb_build_object('jian',a));
   end if;
  end if;
  d:=d+1;
 end loop;
 for j in 0..6 loop
  a:=p->'weekly'->j->'jian';
  if coalesce(a->>'owner','')='instinct' and coalesce(a->>'skip','false')<>'true' then
   p:=jsonb_set(p,array['weekly',j::text,'jian','owner'],'"que"'::jsonb);
  end if;
 end loop;
 for patch in select key,value from jsonb_each(old->'overrides') where key>=cutover::text loop
  if patch.value->'jian'->>'owner'='instinct' and coalesce(patch.value->'jian'->>'skip','false')<>'true' then
   p:=jsonb_set(p,array['overrides',patch.key,'jian','owner'],'"que"'::jsonb);
  end if;
 end loop;
 p:=jsonb_set(p,'{owners,que}',coalesce(p->'owners'->'que','{"name":"큐","rule":"이지안 네이버 클립 직접 제작 및 담당 PD 검수"}'::jsonb));
 if (select count(*) from jsonb_array_elements(p->'weekly') w where w->'jian'->>'owner'='que')<>7 then
  raise exception 'Expected seven regular Queue assignments for Jian Clip'; end if;
 f:=pg_get_functiondef('public.production_v4_save_deliverables(bigint,date,text,boolean,boolean,text)'::regprocedure);
 if length(f)-length(replace(f,old_list,''))<>length(old_list) then
  raise exception 'Unexpected deliverables validation'; end if;
 execute replace(f,old_list,old_list||$new$ and not (own='que' and channel_id='jian')$new$);
 update production_private.config set payload=p,version=version+1,updated_at=now() where id;
end $$;
alter table production_private.reports drop constraint reports_owner_check;
alter table production_private.reports add constraint reports_owner_check
 check(owner in ('pickle','muse','instinct','gemini','keyring') or (owner='que' and channel='jian'));
notify pgrst,'reload schema';
commit;
