# Department Intelligence & Analytics

This feature adds department metadata to enterprise knowledge documents and chat sessions.

## Supported departments

- HR
- Finance
- Sales
- Marketing
- IT
- Operations
- Legal
- General

## What changed

- PDF uploads require a department selection (defaults to General).
- Document records and ChromaDB chunk metadata store the department.
- The chat page lets users select a department or search across all departments.
- Department selection is persisted on newly created chat sessions.
- RAG retrieval filters documents by the selected department while retaining the authenticated-user filter.
- The General department includes legacy vectors that predate department metadata.
- The user dashboard shows document/page/chunk totals, department document distribution, processing states, monthly uploads, and chat sessions by department.
- The admin dashboard shows enterprise-wide department metrics and department-tagged chat sessions.

All displayed counts are calculated from Supabase records. The dashboard does not generate sample statistics.

## Required Supabase migration

Before deploying the updated backend/frontend, open the Supabase project SQL Editor and run the complete migration:

`supabase/migrations/202612130001_department_intelligence.sql`

The migration adds:
- `documents.department`
- `chat_sessions.department`
- indexes for department and user/department lookups

Both columns default to `General`, so existing database rows remain valid.

## Deployment order

1. Run the Supabase migration.
2. Deploy the backend from this branch to the existing Render service.
3. Deploy the frontend from this branch to the existing Vercel project.
4. Sign in and upload a small test PDF for each department you want to verify.
5. Create a new chat session, select a department, and ask a question that is answered by that department's uploaded document.

Do not merge this branch into `main` until the migration and deployment smoke tests pass.

## Smoke-test checklist

- [ ] Existing login and admin authorization still work.
- [ ] Uploading a PDF with each supported department stores the selected value.
- [ ] The document list displays its department.
- [ ] User analytics show only the signed-in user's documents and chat sessions.
- [ ] Admin analytics show aggregate department totals across the workspace.
- [ ] Selecting a department in chat retrieves only that department's chunks.
- [ ] Selecting All departments searches across the user's departments.
- [ ] Existing documents remain accessible under General.
- [ ] Deleting a document removes its vectors, storage object, and database record as before.

## Notes

- Department attribution is a user-selected classification, not automatic document classification.
- Existing chat sessions receive the migration default `General`; newly created sessions record the selected department.
- The analytics endpoint reports chat sessions by department, not individual message counts per department.
- Existing ChromaDB chunks without department metadata are treated as General during retrieval. Newly uploaded documents carry explicit department metadata.
- The admin analytics endpoint is protected by the existing `get_current_admin` dependency.
