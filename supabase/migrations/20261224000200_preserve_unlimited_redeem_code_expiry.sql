-- Keep legacy unlimited code redemptions active indefinitely during backfill.
update public.conversor_redeem_codes c
set redeemed_expires_at = case
  when exists (
    select 1
    from public.conversor_subscriptions s
    where s.user_id = c.redeemed_by
      and s.plan_id = c.plan_id
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= c.redeemed_at + interval '5 minutes')
  )
  then (
    select s.expires_at
    from public.conversor_subscriptions s
    where s.user_id = c.redeemed_by
      and s.plan_id = c.plan_id
      and s.status = 'active'
      and (s.starts_at is null or s.starts_at <= c.redeemed_at + interval '5 minutes')
    order by
      case when s.starts_at is not null and abs(extract(epoch from (s.starts_at - c.redeemed_at))) <= 300 then 0 else 1 end,
      s.updated_at desc,
      s.created_at desc
    limit 1
  )
  else c.redeemed_at
end
where c.redeemed_at is not null and c.redeemed_by is not null;
