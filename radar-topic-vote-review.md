# Topic vote upgrade — Muse review handoff (2026-12-02 KST)

Status: code committed for review; NOT deployed; database and live account tests PARTIAL.

## Scope
- Six current Naver IDs from config/blogs.json: day_of_mylife, in2man, bbinvest_, ckjin86, within718, leejian-. Blogspot excluded.
- Five voting roles: pickle, instinct, keyring, que, muse. Other approved V4 members can read. Admin/instinct finalize and edit current quota; only admin may override the winning proposal.
- Existing V4, meeting posts/comments/notices, stats, publishing data and scheduler untouched. New tables only in radar_meeting_private. No anon grants, no direct authenticated table permissions, all public RPCs derive role and UID from existing authenticated identity.
- Server KST windows: [06:00,07:00), [08:00,08:50), [09:00,24:00). No client time overrides. Historical dates read-only. Daily sessions created lazily on first valid proposal.
- One role and one UID per blog/day. Topic bundle identity normalizes case, repeated whitespace and order; exact matching bundles with same count join automatically. Explicit join lets participant accept an existing bundle/count. Semantic near-duplicates or partially overlapping bundles require human/AI review; not automatically merged. Jointly authored topic bundle/count frozen; contributors may revise own evidence/review during registration.
- Proposal 1–2 topics and 1–2 posts; current count 0–2 (aligned with existing two-post capacity). Original confirmation and subsequent current count kept separately. Count changes and admin winner overrides have old/new value, reason, role, UID, timestamp.
- All six blogs must have candidates before a session can be finalized. Zero votes or ties require explicit evidence; only max-vote candidate can be chosen for initial confirmation. Admin override may select another existing candidate, never silently change history.
- Current quota displayed in meeting and overview; existing browser-local next-day scheduling settings deliberately unchanged. No automated downstream topics handoff or publishing job implemented.

## RPC reference
All POST /rest/v1/rpc/radar_topic_* with existing V4 authenticated bearer token and existing publishable key. Never use service role or copy tokens into shared logs.
- list: {p_date:"YYYY-MM-DD"} returns role, server phase, proposals with coauthors/reasons and counts, finalized results and history.
- propose: {p_date,p_blog,p_topics:["topic 1","topic 2"],p_count:2,p_reason,p_review,p_join_id:null}
- join or update own contribution: propose with p_topics:null,p_count:null,p_join_id:<existing proposal id>, plus own reason/review.
- vote: {p_date,p_blog,p_proposal:<id>,p_reason}
- finalize: {p_date,p_choices:{"day_of_mylife":{"proposal_id":1,"reason":"..."}, ... all six IDs}}. IDs are examples; use actual list. Do not vote or finalize from fictitious fixtures in production.
- quota: {p_date,p_blog,p_count:1,p_reason}
- override: {p_date,p_blog,p_proposal:<id>,p_reason}; admin only.

## Muse deployment and verification
1. Review diff against main; check existing member roles in Supabase (especially que), active membership, function privileges and config IDs. Merge only after approval; migration is intentionally one-time and transactional; do not rerun after success. Apply radar-topic-vote-upgrade.sql as Supabase administrator after existing meeting migration.
2. Verify all five new tables have RLS enabled; anon and authenticated have no direct schema/table/sequence privileges; anon cannot execute all six public RPCs; authenticated execute grants exist. Verify unauthenticated and disabled/unapproved account requests fail. Do not expose tokens or user IDs in reports.
3. Use staging or test environment for positive tests. Exercise exact duplicate auto-join, explicit join, independent co-proposer reviews, single contribution, own edit vs other account edit, shared content lock, wrong blog/date/phase, whitespace-only text, duplicate vote, self/co-author vote, cross-blog vote, simultaneous writes, tie and no-vote reason requirements, maximum-vote check, missing blog block, full finalization, second finalize denied, instinct count edit vs topic override denial, admin override, non-editor denial, history old/new values. No production clock or role changes.
4. Browser checks: V4 login, meeting and overview show same server quota, date selection, proposal/ballot forms by role and phase, logout clears summary, error when migration absent, version 20261202-2, mobile rendering, notice/mention/search/filter/thread and stats regressions.
5. Report actual outcomes with PASS/FAIL/PARTIAL. Do not label production deployment or security checks PASS without live measurements. Static GPT checks: new and existing JS plus both inline index scripts compiled via JS parser; five RLS declarations, six public RPC declarations, script order and mounts checked.
6. Only after deployment and approval, schedule each AI as specified. Existing publication reconciliation remains Muse responsibility. Instinct consumes list.results for production date D, honors current_count, and schedules completed articles for D+1 through the existing selection checklist/topics process.

## Operational issues for operator
- RESOLVED by operator on 2026-12-02 KST: session date D is the selection and production date, not the publication date. At 09:00 KST, Instinct confirms each blog's highest-vote proposal (topics and count) as the production plan for D, produces during D, and schedules publication for D+1. Preserve existing D+1 publishing window and spacing. No scheduling conflict with the vote and no change to scheduler required. Reconcile D's confirmed production plan against actual D+1 publication once that publication window has ended. Previous-day article reviews still refer to articles actually published on D-1. The dashboard's current quota represents today's production target for next-day scheduled publication, not today's published count.
- If none of the five submits a proposal for a blog by 07:00, the session cannot finalize. If all co-join one proposal, self-vote exclusion may yield zero votes, requiring recorded finalization reason. No invented candidates, late bypass, or fabricated votes.
- Gemini and weekend policy as requested: Gemini read-only if approved, every day including weekend/holidays. No cron created.
