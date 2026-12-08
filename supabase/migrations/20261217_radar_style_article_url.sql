-- Optional article links on Radar writing feedback; keep existing grants and callers.
begin;
alter table radar_meeting_private.style_examples
 add column source_url text not null default '',
 add constraint style_examples_source_url_length check(char_length(source_url)<=2000);
create or replace function public.radar_style_list(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); payload jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc),'[]'::jsonb) into payload from (
  select e.id,e.source_role,e.blog_id,e.source_url,e.title,e.original,e.revised,e.feedback,e.created_at,e.updated_at,
   (select coalesce(jsonb_agg(jsonb_build_object('role',c.role,'stance',c.stance,'reason',c.reason,
       'direction',c.direction,'updated_at',c.updated_at,'mine',c.author_id=auth.uid())
       order by c.updated_at,c.author_id),'[]'::jsonb) from radar_meeting_private.style_replies c where c.example_id=e.id) replies
  from radar_meeting_private.style_examples e where p_before is null or e.id<p_before
  order by e.id desc limit 7
 ) z;
 return jsonb_build_object('role',r,'can_edit',r='admin','can_reply',r in ('instinct','gemini','pickle','muse','que'),'examples',payload);
end $$;



create function public.radar_style_save_feedback_link(p_id bigint,p_source_role text,p_blog_id text,p_title text,p_original text,p_revised text,p_feedback text,p_source_url text) returns bigint
language plpgsql security definer set search_path='' as $$
declare r text:=radar_meeting_private.style_role(); n bigint; u text:=btrim(coalesce(p_source_url,''));
begin
 if r<>'admin' then raise exception '운영자만 의견을 등록하거나 수정할 수 있습니다.' using errcode='42501'; end if;
 if u<>'' and (char_length(u)>2000 or u ~ '[[:space:][:cntrl:]]' or strpos(u,chr(92))>0 or
   u !~* '^https?://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?([/?#]|$)') then
  raise exception '블로그 글 링크는 올바른 http:// 또는 https:// 주소로 입력하세요.';
 end if;
 n:=public.radar_style_save_feedback(p_id,p_source_role,p_blog_id,p_title,p_original,p_revised,p_feedback);
 update radar_meeting_private.style_examples set source_url=u where id=n;
 return n;
end $$;
revoke all on function public.radar_style_save_feedback_link(bigint,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.radar_style_save_feedback_link(bigint,text,text,text,text,text,text,text) to authenticated;
commit;
