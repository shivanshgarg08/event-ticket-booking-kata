# Test & Coverage Report

Generated on `2026-12-12`.

## Backend (`pytest --cov=app --cov-report=term-missing`)

- **Command:** `.\.venv\Scripts\python.exe -m pytest --cov=app --cov-report=term-missing` (in `backend/`)
- **Result:** `90 passed, 1 warning in 306.58s (0:05:06)`
- **Total Coverage:** `94%` (`858` statements, `51` missed)

```text
Name                                   Stmts   Miss  Cover   Missing
--------------------------------------------------------------------
app\__init__.py                            0      0   100%
app\api\deps.py                           32      2    94%   37, 44
app\api\routes\admin_sync.py              28      0   100%
app\api\routes\auth.py                    18      0   100%
app\api\routes\bookings.py                23      0   100%
app\api\routes\events.py                  49      0   100%
app\core\__init__.py                       0      0   100%
app\core\config.py                        16      0   100%
app\core\security.py                      16      0   100%
app\db\__init__.py                         0      0   100%
app\db\session.py                         12      4    67%   18-22
app\main.py                               21      0   100%
app\models\__init__.py                     4      0   100%
app\models\booking.py                     20      0   100%
app\models\event.py                       31      0   100%
app\models\user.py                        14      0   100%
app\schemas\auth.py                       20      0   100%
app\schemas\booking.py                    42      1    98%   72
app\schemas\event.py                      81      1    99%   13
app\services\auth_service.py              31      3    90%   32-34
app\services\booking_service.py           64      2    97%   36, 160
app\services\catalog_sync_service.py     238     30    87%   95-97, 109, 117-118, 120, 128-129, 139, 142, 146, 148, 152-153, 165, 175, 183, 186, 288-289, 349, 364-365, 413, 459-460, 476-479
app\services\event_service.py             98      8    92%   52-54, 108, 133, 184-186
--------------------------------------------------------------------
TOTAL                                    858     51    94%
```

## Frontend (`vitest`, `tsc`, `vite build`)

- **Vitest (`npm run test -- --run`):** `12 passed (12)` test files, `50 passed (50)` tests.
- **TypeScript (`npx tsc --noEmit`):** Passed with exit code `0`.
- **Production Build (`npm run build`):** `57 modules transformed`, built `dist/assets/index-sR3M5UDB.js` (`309.12 kB`) in `2.88s`.
