-- Migration 005: Seed Subscription Plans
-- Populates the default SaaS subscription plans (Free, Pro, Business, Enterprise)

INSERT INTO public.plans (
  name,
  slug,
  description,
  price_monthly,
  price_yearly,
  max_members,
  max_storage_mb,
  max_workspaces,
  features,
  sort_order
)
VALUES
  (
    'Free',
    'free',
    'Get started with basic features',
    0,
    0,
    10,
    1024,
    1,
    '{"channels": true, "groups": true, "direct_messages": true, "file_sharing": true, "meetings": false, "screen_sharing": false, "audit_logs": false, "custom_branding": false, "guest_access": false, "priority_support": false}'::jsonb,
    1
  ),
  (
    'Pro',
    'pro',
    'For growing teams',
    9.99,
    99.99,
    50,
    10240,
    5,
    '{"channels": true, "groups": true, "direct_messages": true, "file_sharing": true, "meetings": true, "screen_sharing": true, "audit_logs": false, "custom_branding": false, "guest_access": true, "priority_support": false}'::jsonb,
    2
  ),
  (
    'Business',
    'business',
    'For large organizations',
    19.99,
    199.99,
    200,
    51200,
    20,
    '{"channels": true, "groups": true, "direct_messages": true, "file_sharing": true, "meetings": true, "screen_sharing": true, "audit_logs": true, "custom_branding": true, "guest_access": true, "priority_support": true}'::jsonb,
    3
  ),
  (
    'Enterprise',
    'enterprise',
    'Custom solutions for enterprise',
    49.99,
    499.99,
    -1,
    -1,
    -1,
    '{"channels": true, "groups": true, "direct_messages": true, "file_sharing": true, "meetings": true, "screen_sharing": true, "audit_logs": true, "custom_branding": true, "guest_access": true, "priority_support": true, "sso": true, "api_access": true, "dedicated_support": true}'::jsonb,
    4
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price_monthly = EXCLUDED.price_monthly,
  price_yearly = EXCLUDED.price_yearly,
  max_members = EXCLUDED.max_members,
  max_storage_mb = EXCLUDED.max_storage_mb,
  max_workspaces = EXCLUDED.max_workspaces,
  features = EXCLUDED.features,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();
