# Database

Keep database connectivity, migrations, and query helpers in this directory.

Suggested layout:

- `client.js` — shared database client
- `migrations/` — schema changes
- `repositories/` — database queries grouped by domain

Do not commit database credentials. Store them in environment variables such as `DATABASE_URL`.
