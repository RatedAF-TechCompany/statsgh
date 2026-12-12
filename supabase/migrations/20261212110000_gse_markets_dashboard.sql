-- GSE markets dashboard (12 Dec 2026). Read-only helpers over existing official tables:
-- gse_daily_prices / gse_index_daily (Ghana Stock Exchange end-of-day), bog_fx_rates and bog_tbill_rates (Bank of Ghana).
-- No new tables; no writes. Security invoker, so the tables' public-read RLS still applies.

create or replace function public.gse_dashboard()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
with
d as (select max(trade_date) as d from public.gse_daily_prices),
sess as (  -- last 31 trading sessions (30 moves)
  select trade_date from (select distinct trade_date from public.gse_daily_prices) s
  order by trade_date desc limit 31
),
marks as (
  select
    (select d from d) as d,
    (select max(trade_date) from public.gse_daily_prices where trade_date < (select d from d)) as prev_d,
    (select max(trade_date) from public.gse_daily_prices where trade_date <= (select d from d) - 7) as wk_d,
    (select max(trade_date) from public.gse_daily_prices where trade_date < date_trunc('year', (select d from d))::date) as ys_d,
    (select max(trade_date) from public.gse_daily_prices where trade_date <= (select d from d) - 365) as y1_d,
    (select min(trade_date) from sess) as s0
),
latest as (
  select p.* from public.gse_daily_prices p, marks m where p.trade_date = m.d
),
base as (
  select p.symbol,
    max(p.close) filter (where p.trade_date = m.wk_d) as wk_close,
    max(p.close) filter (where p.trade_date = m.ys_d) as ys_close,
    max(p.close) filter (where p.trade_date = m.y1_d) as y1_close,
    max(p.close) filter (where p.trade_date > m.d - 365) as hi52,
    min(p.close) filter (where p.trade_date > m.d - 365) as lo52,
    avg(coalesce(p.value_traded, 0)) filter (where p.trade_date >= m.s0) as avg_value_30,
    jsonb_agg(p.close order by p.trade_date) filter (where p.trade_date >= m.s0) as spark
  from public.gse_daily_prices p, marks m
  where p.trade_date > m.d - 400 or p.trade_date in (m.ys_d, m.y1_d, m.wk_d)
  group by p.symbol
),
stocks as (
  select jsonb_agg(jsonb_build_object(
    'symbol', l.symbol,
    'name', coalesce(c.name, l.name, l.symbol),
    'sector', coalesce(c.sector, l.sector),
    'slug', c.slug,
    'close', l.close, 'prev', l.previous_close, 'change', l.change, 'pct', l.change_percent,
    'volume', l.volume, 'value', l.value_traded,
    'traded', coalesce(l.volume, 0) > 0,
    'wk_close', b.wk_close, 'ys_close', b.ys_close, 'y1_close', b.y1_close,
    'hi52', b.hi52, 'lo52', b.lo52, 'gse_year_high', l.year_high, 'gse_year_low', l.year_low,
    'avg_value_30', round(b.avg_value_30, 2), 'spark', b.spark
  ) order by l.symbol) as j
  from latest l
  left join base b on b.symbol = l.symbol
  left join public.companies c on c.symbol = l.symbol
),
sessions as (  -- per-session turnover and breadth, oldest first
  select jsonb_agg(jsonb_build_object('date', x.trade_date, 'value', x.value, 'volume', x.volume,
    'rose', x.rose, 'fell', x.fell, 'unchanged', x.unch, 'no_trades', x.none) order by x.trade_date) as j
  from (
    select p.trade_date, round(sum(coalesce(p.value_traded, 0)), 2) as value, sum(coalesce(p.volume, 0)) as volume,
      count(*) filter (where coalesce(p.volume, 0) > 0 and p.change_percent > 0) as rose,
      count(*) filter (where coalesce(p.volume, 0) > 0 and p.change_percent < 0) as fell,
      count(*) filter (where coalesce(p.volume, 0) > 0 and coalesce(p.change_percent, 0) = 0) as unch,
      count(*) filter (where coalesce(p.volume, 0) = 0) as none
    from public.gse_daily_prices p where p.trade_date in (select trade_date from sess)
    group by p.trade_date
  ) x
),
idx_rows as (select * from public.gse_index_daily where trade_date <= (select d from d)),
idx as (
  select jsonb_build_object(
    'latest', (select to_jsonb(i) - 'source' - 'fetched_at' from idx_rows i order by trade_date desc limit 1),
    'prev', (select to_jsonb(i) - 'source' - 'fetched_at' from idx_rows i order by trade_date desc offset 1 limit 1),
    'week', (select to_jsonb(i) - 'source' - 'fetched_at' from idx_rows i where trade_date <= (select max(trade_date) from idx_rows) - 7 order by trade_date desc limit 1),
    'year_start', (select to_jsonb(i) - 'source' - 'fetched_at' from idx_rows i where trade_date < date_trunc('year', (select max(trade_date) from idx_rows))::date order by trade_date desc limit 1),
    'series', (select jsonb_agg(jsonb_build_object('date', s.trade_date, 'ci', s.gse_ci, 'fsi', s.gse_fsi, 'cap_m', s.market_cap_m) order by s.trade_date)
               from (select * from idx_rows order by trade_date desc limit 260) s)
  ) as j
),
fx_rows as (
  select rate_date, pair, mid from public.bog_fx_rates where pair in ('USDGHS', 'GBPGHS', 'EURGHS')
),
fx as (
  select jsonb_object_agg(p.pair, jsonb_build_object(
    'series', (select jsonb_agg(jsonb_build_object('date', s.rate_date, 'mid', s.mid) order by s.rate_date)
               from (select * from fx_rows f where f.pair = p.pair order by rate_date desc limit 60) s),
    'year_start', (select jsonb_build_object('date', f.rate_date, 'mid', f.mid) from fx_rows f
                   where f.pair = p.pair and f.rate_date < date_trunc('year', (select max(rate_date) from fx_rows f2 where f2.pair = p.pair))::date
                   order by f.rate_date desc limit 1),
    'first', (select jsonb_build_object('date', f.rate_date, 'mid', f.mid) from fx_rows f where f.pair = p.pair order by f.rate_date asc limit 1)
  )) as j
  from (select distinct pair from fx_rows) p
),
tb as (
  select jsonb_agg(jsonb_build_object('issue_date', t.issue_date, 'tender_no', t.tender_no, 'tenor', t.tenor_days, 'rate', t.interest_rate, 'discount', t.discount_rate)
                   order by t.issue_date, t.tenor_days) as j
  from public.bog_tbill_rates t
  where t.tenor_days in (91, 182, 364)
    and t.issue_date in (select distinct issue_date from public.bog_tbill_rates order by issue_date desc limit 53)
)
select jsonb_build_object(
  'trade_date', m.d, 'prev_date', m.prev_d, 'week_date', m.wk_d, 'year_start_date', m.ys_d, 'year_ago_date', m.y1_d,
  'stocks', coalesce((select j from stocks), '[]'::jsonb),
  'sessions', coalesce((select j from sessions), '[]'::jsonb),
  'index', (select j from idx),
  'fx', coalesce((select j from fx), '{}'::jsonb),
  'tbills', coalesce((select j from tb), '[]'::jsonb),
  'generated_at', now()
)
from marks m;
$$;

comment on function public.gse_dashboard() is 'StatsGH /markets/gse dashboard payload: GSE end-of-day prices, index, breadth, BoG FX and T-bills in one read-only call.';

create or replace function public.gse_stock_history(p_symbol text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_array(p.trade_date, p.close, p.volume, p.value_traded, p.change_percent) order by p.trade_date), '[]'::jsonb)
  from public.gse_daily_prices p
  where p.symbol = upper(p_symbol);
$$;

comment on function public.gse_stock_history(text) is 'Full stored end-of-day history for one GSE symbol: [date, close, volume, value_traded, change_percent], oldest first.';

revoke all on function public.gse_dashboard() from public;
revoke all on function public.gse_stock_history(text) from public;
grant execute on function public.gse_dashboard() to anon, authenticated, service_role;
grant execute on function public.gse_stock_history(text) to anon, authenticated, service_role;
