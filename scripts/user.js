// Manage staff logins for /admin.
//   npm run add-user       add a staff login, or change someone's password
//   npm run remove-user    remove a staff login
//   npm run list-users     show who can sign in
//   npm run reset-2fa      for someone with a new/lost phone: they set up two-step sign-in again

const readline = require("node:readline");
const { USERS_FILE, loadUsers, setUser, removeUser, setTotpSecret } = require("../users.js");

const action = process.argv[2];

async function ask(questions) {
  const rl = readline.createInterface({ input: process.stdin });
  const answers = [];
  process.stdout.write(questions[0]);
  for await (const line of rl) {
    answers.push(line.trim());
    if (answers.length === questions.length) break;
    process.stdout.write(questions[answers.length]);
  }
  rl.close();
  return answers;
}

(async () => {
  if (action === "list") {
    const users = loadUsers();
    console.log(users.length ? users.map(u => `  ${u.username.padEnd(20)} ${u.totpSecret ? "two-step on" : "two-step not set up yet (asked at next sign-in)"}`).join("\n") : "No staff logins yet. Run: npm run add-user");
    return;
  }
  if (action === "add") {
    const [username, password] = await ask(["Username: ", "Password (at least 10 characters): "]);
    if (!username || /\s/.test(username)) return fail("Username can't be blank or contain spaces.");
    if (!password || password.length < 10) return fail("Password must be at least 10 characters.");
    const isNew = setUser(username, password);
    console.log(isNew ? `\nAdded "${username}". They can now sign in at /admin, and will be asked to set up two-step sign-in.` : `\nChanged the password for "${username}".`);
    console.log(`(Saved to ${USERS_FILE})`);
    return;
  }
  if (action === "remove") {
    const [username] = await ask(["Username to remove: "]);
    console.log(removeUser(username) ? `Removed "${username}". They're signed out straight away.` : `No login called "${username}".`);
    return;
  }
  if (action === "reset-2fa") {
    const [username] = await ask(["Username: "]);
    console.log(setTotpSecret(username, null)
      ? `Reset. Next time "${username}" signs in, they'll be shown a new QR code to scan.`
      : `No login called "${username}".`);
    return;
  }
  fail("Use: npm run add-user | remove-user | list-users | reset-2fa");
})();

function fail(msg) { console.error("\n" + msg); process.exitCode = 1; }
