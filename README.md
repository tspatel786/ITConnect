# ITConnect

Enterprise communication SaaS platform — Slack + Teams + WhatsApp combined.

## Tech Stack

- **Frontend (Web):** React 18, TypeScript, Vite, Tailwind CSS v4, Zustand, React Query
- **Frontend (Mobile):** Flutter / Dart
- **Backend:** Supabase (PostgreSQL, Auth, Realtime, Storage, Edge Functions)
- **Video/Audio:** LiveKit
- **Monitoring:** Sentry

## Project Structure

```
apps/
  web/          — React + TypeScript web application
  mobile/       — Flutter mobile application
supabase/       — Database migrations, edge functions, seed data
```

## Getting Started

```bash
# Clone the repository
git clone <repo-url>
cd ITConnect

# Copy environment variables
cp .env.example .env

# Install web dependencies
cd apps/web
npm install

# Start the dev server
npm run dev
```

## License

Proprietary — All rights reserved.
