# VenueSphere
Requires Node.js 22.13 or newer. Run npm start and open http://localhost:3000.
Set ADMIN_TOKEN in PowerShell with $env:ADMIN_TOKEN='choose-a-long-random-token' before starting to enable the administration portal.
Edit public/team.js to replace team members and college. Venue data is in server.js.
Bookings persist in civichall.db locally. Full Day reserves both slots. Pending requests hold slots until rejected.
This is a local demonstration. For production use a hosted database, authentication, HTTPS and operational monitoring. Vercel serverless does not provide persistent local SQLite storage; a database migration and serverless adapter are needed.
