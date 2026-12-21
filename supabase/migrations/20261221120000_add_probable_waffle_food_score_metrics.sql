insert into public.game_score_metric_definitions (game_key, metric_key, metric_name, metric_category, description, display_order) values
('probable-waffle', 'resources_collected_food', 'Food Collected', 'resources', 'Total food gathered', 24),
('probable-waffle', 'resources_spent_food', 'Food Spent', 'resources', 'Total food used', 28),
('probable-waffle', 'final_resources_food', 'Final Food', 'resources', 'Food remaining at end', 32)
on conflict (game_key, metric_key) do nothing;
