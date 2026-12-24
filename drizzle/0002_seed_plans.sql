INSERT INTO subscription_plan (id, name, slug, description, price_in_cents, currency, interval, trial_days, features, is_active, sort_order)
VALUES
  ('plan_starter', 'Starter', 'starter', 'Get started with the basics', 0, 'usd', 'month', 0, '["5 items","Basic analytics","Community support"]', 1, 0),
  ('plan_pro', 'Pro', 'pro', 'Everything you need to grow', 2900, 'usd', 'month', 14, '["Unlimited items","Advanced analytics","Priority support","API access","Custom integrations"]', 1, 1);
