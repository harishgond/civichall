# Free hosting with Render and Neon

## 1. Create a database
Visit https://neon.com and create a Free project. In the project dashboard, use Connect to copy the PostgreSQL connection string. Keep it private. This is DATABASE_URL.

## 2. Publish the updated code
In PowerShell in the project folder:
```powershell
npm install
git add server.js package.json package-lock.json render.yaml HOSTING.md
git commit -m "Use free Render and Neon hosting"
git push
```
If npm did not create package-lock.json, omit it from git add.

## 3. Create the Render Blueprint
Open https://dashboard.render.com/blueprints and select New Blueprint Instance. Connect harishgond/civichall. Render reads render.yaml. Enter the Neon connection string for DATABASE_URL and your chosen admin login value for ADMIN_TOKEN. Apply the Blueprint. The service uses the Free plan without a disk.

## 4. Open the site
Wait for Live, then open the onrender.com URL shown in the dashboard. The first request may take longer because free services spin down. Submit a test booking and track it with its ID and email. Existing local SQLite data is not automatically imported.

## Local development
Run npm install and npm start. Without DATABASE_URL, the app uses local SQLite. Node 22.13 or newer is required.

## Limits
Render and Neon free plans have usage limits. Check their dashboards and current pricing. The database is separate from the web service and persists across deployments.
## Live booking activity
The app streams booking changes using server-sent events at /api/live-updates. The server checks booking_updates every three seconds. This implementation does not use the Neon Realtime SDK.
Run npm test to verify the stream locally with a temporary SQLite database. The test does not connect to Neon.
