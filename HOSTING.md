# VenueSphere free hosting guide

## 1. Local project
Open PowerShell in the project folder.
```powershell
cd "C:\d_backup\Programs\dsaproject\dsacomunityproject\civichall"
npm install
npm test
```
The test uses a temporary SQLite database. It checks that a booking reaches the local event subscriber. Node 22.13 or newer is required.

## 2. Neon database
Open https://console.neon.tech and select your VenueSphere project and production branch. Use Connect to copy the PostgreSQL connection string. Keep the string private. Use the full connection string shown by Neon, including its query parameters.

## 3. Publish this fix
In the same project folder:
```powershell
git add server.js
git commit -m "Use Neon HTTP queries and decouple startup"
git push
```
If you edited other files, include them in the commit as needed. The hosted service receives code from GitHub.

## 4. Render
Open https://dashboard.render.com and select the civichall web service. The service is managed by the existing Blueprint. Check that its plan is Free and that DATABASE_URL contains the full Neon connection string. ADMIN_TOKEN is the value used in the site's Admin form. Keep both values private. No persistent disk is needed.

Render normally starts an automatic deployment after the push. Watch the latest deployment under Events or Deploys until it is Live. If automatic deployment is off, use Manual Deploy and deploy the latest commit.

## 5. Verify
Open https://civichall.onrender.com . Free services can take around a minute to wake up after inactivity.
Open https://civichall.onrender.com/api/db-status . A connected database returns a JSON response with database set to connected.
Submit a future booking and track it using its ID and email. The live booking activity section receives updates using server-sent events and a three-second database check.

## Troubleshooting
- Bad Gateway during deployment: wait for the latest deployment to finish and check its logs.
- Database temporarily unavailable: verify the Neon project is active and the full connection string is present in Render. Check the latest deployment logs for the error name. Never post the connection string.
- If GitHub has the fix but Render is still on an older commit, check the service branch is main and deploy the latest commit.
- The app uses Neon HTTP queries and server-sent events. Neon Realtime SDK subscriptions are not configured.