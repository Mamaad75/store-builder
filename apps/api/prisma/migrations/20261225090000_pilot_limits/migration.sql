-- Pilot exposure limits (ADR 0005 §18 P-3, roadmap §12.2 D-PILOT-CAP). EXPAND-only: the platform settings key list gains "pilot" (per-order
-- amount cap and platform-wide store cap; the defaults live in the application, so no row is written here). Reversible: down.sql.
ALTER TABLE "PlatformSetting" DROP CONSTRAINT "PlatformSetting_key_known";
ALTER TABLE "PlatformSetting" ADD CONSTRAINT "PlatformSetting_key_known" CHECK ("key" IN ('sms', 'payment', 'ai', 'rates', 'registration', 'pilot'));
