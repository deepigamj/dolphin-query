# Dolphin AI Studio - Installation and Verification Guide

Follow the sections in order. Every step states what you should see when it worked.

## 1. What you need

| Item | Minimum | Why |
|---|---|---|
| Node.js | 20 or newer (`node --version`) | Runs the app |
| Bun | 1.0 or newer (`bun --version`) | Installs packages and runs the dev server |
| Disk space | ~600 MB | Dependencies |
| Network | Open to `ai.gateway.lovable.dev` | The AI features call this service |
| Backend access | The project's hosted database | Stores the sample data, history and designed databases |

No database files ship inside the project. The sample store data, the practice
problems, the query history and the databases created by Database Designer all
live in the hosted backend the project is connected to.

## 2. Unpack the project

1. Unzip the archive to any folder.
2. Open a terminal in that folder.
3. Check the folder contents:

```bash
ls
# expected: src  public  drizzle  package.json  bunfig.toml  vite.config.ts  tsconfig.json
```

If `node_modules` is missing, that is normal - it is installed in the next step.

## 3. Install packages

```bash
bun install
```

Worked when: the command ends without `error` lines and a `node_modules`
folder appears next to `package.json`.

## 4. Check the services the app needs

The app reads two settings at startup:

- The backend address and its public key, already written in `.env`
  (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).
- A server-side key for the AI service, provided by the hosting platform.

Check the local file:

```bash
cat .env
```

Worked when: both `VITE_` lines have values. If the AI key is not supplied by
the platform, the pages load but every AI action (Generate SQL, Generate
Schema, Hint) returns "AI is not configured on this project."

## 5. Run the app

```bash
bun run dev
```

Worked when: the terminal prints a local address, usually
`http://localhost:8080`, and opening it shows the **Workspace** page with
`CONNECTED DATABASES (5)` in the left panel.

## 6. Verify every feature

Run each check and compare with the expected result.

| # | Check | Steps | Expected |
|---|---|---|---|
| 1 | Workspace read query | Type `Show the five most expensive products with their name and price, sorted by price descending.` then **Generate SQL** | SQL block with `SELECT name, price FROM products ORDER BY price DESC LIMIT 5`, result table with 5 rows, `Query Status: Success`, `Statement Type: SELECT` |
| 2 | Write request is not run | Type `Create a table for students with name, roll number and marks.` | A `CREATE TABLE` statement, and the result area says the query was not run on the sample data |
| 3 | Other languages | Pick **Tamil**, ask for the customers in Chennai | SQL is produced and the explanation is written in Tamil |
| 4 | Practice Mode | Open **Practice Mode**, pick Problem #1, write `SELECT name, city FROM customers`, press **Run & Check** | `Test Result` shows the answer matched; the topic counter (for example `SELECT 1/2`) increases and the solved problem is marked |
| 5 | Database Designer | Open **Database Designer**, describe a library system, press **Generate Schema** | An ER diagram with tables and relationships, plus a DDL you can copy or export |
| 6 | Designer to Workspace | After generating a schema, open the Workspace and press **Refresh Schema** | The new database appears under `CONNECTED DATABASES` and can be selected and queried |
| 7 | History | Open **History** | Every run is listed with its output preview; **Inspect** opens the full SQL and rows; **Load more** adds the older entries; the filters show All / Correct / Wrong |

## 7. Stop the app

Press `Ctrl+C` in the terminal running `bun run dev`.

## 8. If something does not work

| Symptom | Cause and fix |
|---|---|
| `bun: command not found` | Install Bun: `curl -fsSL https://bun.sh/install | bash`, then reopen the terminal |
| Port already in use | Stop the other process, or run the dev server on another port |
| Pages load but AI actions fail | The AI key is missing or out of credit on the hosting platform |
| `CONNECTED DATABASES` is empty or the sidebar shows no tables | The backend is not reachable: check `.env` values and your network |
| History is empty | Nothing has been run yet in this backend; run a query in the Workspace first |
| Practice shows no problems | The practice problems are not loaded in the backend; the migration that seeds them has not been applied |

## 9. What is in this folder

- `Input/` - twelve numbered inputs, one file each, with the exact text to enter.
- `Output/` - the matching output for each input, plus a screenshot of each page.
- `Procedure to intall and run/` - this guide.
