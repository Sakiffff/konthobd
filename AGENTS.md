<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep client-callable TanStack server functions in `src/lib/*.functions.ts` and AI credentials/provider calls in `*.server.ts` helpers so secrets never enter browser bundles.
- Handle audio uploads through a bounded same-origin server route because multipart audio should not be serialized into server-function JSON.
- Share one bounded Web Streams body reader across API routes so request byte caps and buffering behavior stay consistent.
- Return generated speech through a bounded same-origin binary route so the browser can autoplay and replay audio without serializing media over RPC.
- Persist provider access denials in a private service-role-only table and stop all later calls to that provider until access is restored.
- Keep anonymous feedback on the validated, insert-only path; store dialect, direction, rating, and optional note only, never source phrases or translations, to protect conversation privacy.
- Call Lovable AI through `@lovable.dev/ai-gateway` in server-only helpers, using generated model contracts and SDK-native error handling.
- Keep semantic retrieval and embedding work in server-only helpers, preserve dataset license metadata, and never persist user phrases so reference data cannot become conversation history.
