ALTER TABLE `users` ADD `accounts_seeded_at` integer;--> statement-breakpoint
-- Hand-added backfill: every user that exists at upgrade time has already been
-- through the default-wallet seed, so stamp them all. Without this, a user who
-- deleted all their wallets would get the defaults back on the first boot after
-- the upgrade. New users (NULL) are seeded once by seedDefaultAccounts.
UPDATE `users` SET `accounts_seeded_at` = `created_at` WHERE `accounts_seeded_at` IS NULL;
