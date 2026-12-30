# Hosting CivicHall on Render

## Before you start
Install Node.js 24 and Git. Create GitHub and Render accounts.
Render requires a paid Starter web service and persistent disk for this configuration. Review the price shown in Render before deploying. This deployment starts with a new empty database; local bookings are not uploaded.

## 1. Edit your team
Open public/team.js and replace the placeholder team members and college. Venue information is in server.js.

## 2. Test locally
Open PowerShell in the project folder and run:
```powershell
npm start
```
Visit http://localhost:3000. Stop with Ctrl+C. To use the admin page locally, set ADMIN_TOKEN in the terminal before starting.

## 3. Upload to GitHub
Create an empty GitHub repository named civichall. In PowerShell run the following, replacing YOUR_GITHUB_USERNAME with your GitHub username.
```powershell
cd "C:\d_backup\Programs\dsaproject\dsacomunityproject\civichall"
git init
git add .
git status
git commit -m "Prepare CivicHall for hosting"
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/civichall.git
git push -u origin main
```
If origin already exists, use git remote set-url origin with the repository URL instead of git remote add. The database and local environment files are excluded by .gitignore.

## 4. Deploy on Render
1. Sign in to https://render.com .
2. Select New and Blueprint, then connect your GitHub repository.
3. Render reads render.yaml. Review the service and disk charges.
4. When prompted for ADMIN_TOKEN, enter the value you will use in the site's Admin form.
5. Apply the Blueprint and wait for the deploy to finish.
6. Open the public onrender.com URL shown on the service page.

The service uses npm install and npm start. Render supplies PORT. DB_PATH points to the persistent disk at /var/data.

## 5. Check the live website
Open the URL on your phone or another computer. Submit a future booking, copy its ID, and track it using the same email. Open Admin, enter the configured token, and approve or reject the request. Track it again to see the result.

## 6. Publish updates
After editing files locally:
```powershell
git add .
git commit -m "Update CivicHall"
git push
```
Render deploys changes from the connected branch when auto-deploy is enabled. The disk retains bookings across deploys. Keep a backup of important data.

## Troubleshooting
- Build fails: inspect the Render build logs and confirm the repository root contains package.json and render.yaml.
- App fails to start: check service logs and the Node version.
- Bookings disappear: confirm the persistent disk is attached at /var/data and DB_PATH is /var/data/civichall.db.
- Admin unavailable: check that ADMIN_TOKEN is set on the service and redeploy after changing it.
- Do not use Vercel static hosting for this SQLite server. The included configuration targets a persistent Node web service.
