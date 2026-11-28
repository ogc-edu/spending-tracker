# Categories

> **Status:** Active · **Plans:** [002](../docs/plans/002-database-schema-migrations.md) (seed), [004](../docs/plans/004-categories-accounts.md), [016](../docs/plans/016-polish-hardening.md) (follow-up: custom categories)

## What it does
- Every expense has one category. Categories are **global** (shared by all users on the device), not per-user.
- 12 defaults are seeded on first launch: Food, Groceries, Transport, Entertainment, Shopping, Bills, Health, Education, Travel, Gifts, Debt / Repayment, Other.
- Users can add a category (name + icon from a curated Ionicons grid) via `CategoryAddSheet`, from either:
  - the expense form's "+" chip (the new category is auto-selected), or
  - Settings → Categories "+ Add".
- Users can delete categories:
  - Settings → Categories → Edit → multi-select → "Delete selected (n)" → confirm.
  - Expense form: long-press a chip (450 ms) → delete badge → confirm.
- Deleting removes the category from pickers only; past expenses are not changed.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/settings.tsx` (Categories group), `src/app/expenses/new.tsx` (passes `onCreateCategory` / `onDeleteCategory`) |
| Components | `src/components/CategoryAddSheet.tsx`, `src/components/ExpenseForm.tsx` (chips, long-press delete), `src/components/ui/CategoryChip.tsx` (the single category pill, built on `Chip`; used in the expense form, Expenses filter sheet + pill, Analytics filter row, Settings), `src/components/ui/CategoryTile.tsx` (square icon tile for detail/edit headers and breakdown rows, not a chip), `src/components/categoryMeta.ts` (`categoryColorFor`, `useCategoryColor`, `CATEGORY_ICON_CHOICES`) |
| Theme | `categoryPalette` in `src/theme/colors.ts` |
| Service | `src/services/CategoryService.ts` |
| Repository | `src/repositories/drizzle/categoryRepository.ts`; commitment tx helpers `getCategoryByName` / `insertCategory` in `src/repositories/drizzle/commitmentRepository.ts` |
| Seed | `src/db/seed.ts` (`DEFAULT_CATEGORY_SEED`, `insertDefaultCategoriesIfEmpty`, `ensureRequiredCategories`) |
| Tables | `categories` (referenced by `expenses.category_id`) |

## Data model
`categories`: `id` (int PK), `name` (TEXT), `icon` (Ionicons name), `type` (TEXT, always `'expense'` today), `created_at` (epoch ms). No `user_id`.

## Rules & invariants
- Seeding (`initDb()`): `insertDefaultCategoriesIfEmpty` inserts all 12 only when the table is empty; `ensureRequiredCategories` then re-inserts **Debt / Repayment** on every boot if missing. Mark-paid in `CommitmentService` also creates it on demand inside the transaction.
- `CategoryService.create`: name trimmed, non-empty, ≤ 24 chars (`CATEGORY_NAME_MAX`), case-insensitively unique; type is always `'expense'`.
- `CategoryService.delete`: idempotent for unknown ids; refuses **Other** and **Debt / Repayment** (matched by trimmed lowercase name). The expense form hides the delete affordance only for Debt / Repayment; deleting Other there surfaces the service error.
- **Delete never cascades or reassigns.** `remove()` runs `PRAGMA foreign_keys = OFF` for the single DELETE and turns it back ON in `finally`. Expenses keep a dangling `category_id`; UIs render `'Uncategorized'` (expense detail/edit, AI snapshot in `src/services/toAskSnapshot.ts`) or fall back to the description.
- `ExpenseService` create/update requires the category to exist (`'unknown category'`), so editing an expense whose category was deleted requires picking a new one.
- Colors: `categoryPalette` has 12 entries index-aligned with seed ids 1..12; ids beyond wrap (`(id - 1) % 12`). `categoryColorFor(id, scheme)` / `useCategoryColor()` are theme-aware (`categoryColor()` is deprecated, dark-only); `CategoryTile` picks `lightTile`/`lightFg` in light mode.
- The commitment payment expense is always filed under Debt / Repayment (looked up by name).

## Tests
- `src/services/__tests__/categoryService.test.ts` — create trims/validates length/duplicates; delete leaves expenses untouched; Other and Debt / Repayment protected; idempotent missing ids.
- `src/repositories/drizzle/__tests__/categoryRepository.test.ts` — the 12 seeds in seed order; `byId`.
- `src/components/__tests__/expenseFormCategory.test.tsx` — category chips in the expense form.
- `src/theme/__tests__/tokens.test.ts` — 12 palette entries aligned with the seed.
- `src/db/__tests__/migrations.test.ts` — migrated DB + seed.

## Changing it
- Adding a seed category only affects fresh installs (seed runs on an empty table only); existing DBs need an `ensureRequiredCategories`-style step. Also extend `categoryPalette` or accept wrap-around colors.
- Do not rename Other or Debt / Repayment. Protection and commitment payments match them by name.
- Categories are global: a custom category created by one local user appears for all users on the device.
- Making categories per-user needs a schema change (`npm run db:generate`) and updates to every `CategoryRepository` caller.
- Related: [expenses](./expenses.md), [commitments](./commitments.md), [analytics](./analytics.md), [ai-assistant](./ai-assistant.md), [settings-appearance](./settings-appearance.md).
