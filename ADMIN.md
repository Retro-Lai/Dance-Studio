# Events admin

Staff add, edit and delete events at **yoursite.com/admin**. Changes appear on the website calendar straight away.

## For staff: adding an event

1. Go to **yoursite.com/admin** and sign in with your username and password, then the 6-digit code from your phone (see below).
2. Fill in the form on the left:
   - **Event name** and **Date** are required.
   - For a break or a week-long event, tick **This event lasts more than one day** and choose the last day.
   - Pick the **kind of event**. This sets the event's color on the calendar.
3. Click **Add to calendar**. That's it.

To change or remove an event, find it in the list on the right and click **Edit** or **Delete**. Past events are under the **Past** tab.

Sign-ins last 12 hours. Click **Sign out** when you're on a shared computer.

### Two-step sign-in

After your password, the admin page asks for a 6-digit code from an authenticator app on your phone. This keeps the website safe even if someone learns your password.

- **The first time** you sign in, you'll see a QR code. Install a free app such as **Google Authenticator** or **Microsoft Authenticator**, tap **+**, and scan it. Then type the code the app shows for *Starlight Dance Studio*.
- **After that**, open the app each time you sign in and type the current code. Codes change every 30 seconds, so if one doesn't work, wait for the next one.
- **New phone or lost phone?** Ask the site owner to reset your two-step sign-in. You'll get a new QR code next time you sign in.

### Changing your password

To change your password, click **Change password** at the top of the admin page. You'll need your current password. If you've forgotten it, ask the site owner to set a new one.

---

## For the site owner: setup

The website now runs as a small Node.js app (`server.js`). It serves the website, the admin page and the events. Events are saved in `data/events.json` and staff logins in `data/users.json`. The calendar starts empty.

### Run it on your computer

Needs [Node.js](https://nodejs.org) 22.9 or newer.

1. In a terminal, in this folder, run `npm install` (first time only), then `npm start`.
2. Open http://localhost:3000 (website) and http://localhost:3000/admin (admin).

### Put it online

Any host that runs Node.js or Docker works, for example Fly.io, Railway or Render. The must-do is to **give it a persistent disk/volume** and set `DATA_DIR` to that folder. Without one, many hosts wipe saved files every time the app restarts or redeploys, and staff's events disappear. (Render's free plan has no persistent disk.)

Example with Fly.io (the included `Dockerfile` already sets `DATA_DIR=/data`):

```sh
fly launch --no-deploy
fly volumes create events_data --size 1
```

Then add this to the generated `fly.toml` and run `fly deploy`:

```toml
[mounts]
  source = "events_data"
  destination = "/data"
```

Logins made on your computer stay on your computer. Create them again on the live site (next section).

### Staff logins

Each person gets their own username and password. Everyone also uses two-step sign-in with an authenticator app, and sets it up the first time they sign in. Run these in this folder, or on the live server (on Fly.io: `fly ssh console`, then `cd /app` first):

| Command | What it does |
|---|---|
| `npm run add-user` | Adds a login. Use an existing username to change that person's password. |
| `npm run remove-user` | Removes a login. That person is signed out straight away. |
| `npm run list-users` | Shows who can sign in, and whether they've set up two-step sign-in. |
| `npm run reset-2fa` | For someone with a new or lost phone. They'll scan a new QR code at their next sign-in. |

Passwords are stored as one-way hashes, so nobody can read them from the file, including you. A forgotten password can't be recovered, only changed with `npm run add-user`.

### Good to know

- **Backups.** Everything lives in the data folder (`events.json`, `users.json`). Copy it now and then.
- **Too many wrong passwords** from one connection blocks sign-in from it for 15 minutes. Five wrong codes in a row sends the person back to the password step.
- **Phone clocks.** Codes depend on the time. If someone's codes never work, their phone's clock is probably wrong: set it to automatic.
- The site must be served over **HTTPS** (all the hosts above do this automatically) so the password is sent securely.
