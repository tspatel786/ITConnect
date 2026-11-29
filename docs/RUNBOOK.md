# ITConnect Operations & Runbook

> Document: `docs/RUNBOOK.md`

---

## 1. Deployments

- **Web Deployment**:
  - Live on Render (`srv-dc5up0kipgvc73b7ket0`).
  - Auto-deploys on every push to `main` branch on GitHub repository `https://github.com/tspatel786/ITConnect.git`.
  - Manual redeployment can be triggered via Render dashboard or API.
- **Database Migrations**:
  - Located in `supabase/migrations/`.
  - Numbered sequentially (`001` through `010`).
  - Never edit an existing migration file; always create a new numbered `.sql` file.

---

## 2. Rollback Procedures

If a deployment introduces a critical regression:
1. Revert git commit:
   ```bash
   git revert HEAD -m "revert: rollback recent deploy"
   git push origin main
   ```
2. Render will automatically detect the revert and rebuild the previous stable release within 90 seconds.

---

## 3. Incident Management & Support

- **Super Admin Emergency Session Revoke**:
  - Open `/super-admin/settings`.
  - Click "Revoke All Sessions" in case of account compromise.
- **System Maintenance Mode**:
  - Enable platform maintenance mode in `/super-admin/settings` to redirect non-admin traffic to the maintenance page.
- **Suspension of Malicious Tenants**:
  - Navigate to `/super-admin/organizations`.
  - Click "Suspend" next to the organization to instantly block access for all its users.
