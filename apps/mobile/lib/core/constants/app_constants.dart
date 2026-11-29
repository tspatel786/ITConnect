class AppConstants {
  static const String appName = 'ITConnect';
  static const String supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://luneqznvgoilkadpkjki.supabase.co',
  );
  static const String supabaseAnonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue: 'sb_publishable_eqm_hmebBPKJoX8a_ZTyYw_bN8APjTf',
  );
  static const String liveKitUrl = String.fromEnvironment(
    'LIVEKIT_URL',
    defaultValue: 'ws://localhost:7880',
  );
  static const int messagePageSize = 50;
  static const int maxFileSize = 50 * 1024 * 1024; // 50MB
  static const Duration connectionTimeout = Duration(seconds: 30);
}
