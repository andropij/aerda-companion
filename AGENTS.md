# Working agreement

- Work on a dedicated feature/fix branch. Never commit or deploy directly to main.
- Open a draft PR with Russian sections «Что изменили», «Что исправили», «Как проверили» and known limitations.
- Supply an isolated preview for user review. Never point a preview or tests at the production database.
- Merge into main only after the user explicitly approves the reviewed changes.
- Keep CHANGELOG.md updated; document relevant rule sources and whether an effect is automatic or manual.
- Use D&D 2024 / SRD 5.2.1. On dnd.su use next.dnd.su, not the 2014 section.
- Preserve user IDs, characters, sessions and private player diaries. Never copy credentials or real player data into a demo.
- Knowledge changes must be reviewable targeted patches with expected prior values. Never replace production with a preview database.
- Stay on free infrastructure unless the user explicitly approves spending.
- Run npm test. PostgreSQL integration tests require a separate TEST_DATABASE_URL and create only their own disposable schemas.
