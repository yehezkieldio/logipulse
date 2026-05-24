DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'telemetry_logs'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'logipulse_pub'
  ) THEN
    CREATE PUBLICATION logipulse_pub FOR TABLE telemetry_logs;
  END IF;
END $$;
