# TogetherPlan

A wedding planner for two. A couple shares one plan: a countdown to the day, a checklist of tasks
they can assign to each other, and a calendar of deadlines. One partner makes the plan and the other
joins it with a six-character share code.

## Features

- **Dashboard:** countdown to the wedding, task totals (done and overdue), what's due today, and the
  share code until a partner joins.
- **Checklist:** add, edit, tick off and delete tasks, assign them to either partner or both, and
  filter by all, mine, pending, completed, overdue or due today.
- **Calendar:** days with deadlines are marked, and picking a day lists its tasks.
- **Sign-in:** email and password, and "Continue with Google" once a Google client ID is set.
- **Plans:** make a plan, join one by code (two people at most), change the wedding date, leave a
  plan, or delete it with all its tasks (only the person who made it can).
- **Works on phones:** a bottom navigation bar on small screens.

## How it's built

```
Next.js site (static export) ──▶ TogetherPlan API (Express 5 on AWS Lambda) ──▶ MongoDB Atlas
                                 its own sign-in: email and password, or Google
```

| Part | Folder | Stack |
| --- | --- | --- |
| Site | `src/` | Next.js 16 (App Router, static export), React 19, TypeScript, Tailwind CSS, shadcn/ui, react-hook-form with zod, date-fns |
| API | `api/` | Node.js 22, Express 5, Mongoose 9, bcryptjs (passwords), jose (sign-in tokens, Google ID tokens), serverless-http for Lambda |
| AWS setup | `infra/`, `deploy/` | AWS CDK (Amplify Hosting, Lambda, API Gateway, Parameter Store), bash scripts, GitHub Actions |

Passwords are stored only as bcrypt hashes, and the API signs its own sign-in tokens (valid for 7
days). It checks that the signed-in person is in a plan before it shows or changes anything in it,
and tasks can only be assigned to people in the plan. Google sign-in is checked against Google's keys
and our client ID, and never takes over an account that has a password.
A partner's changes show up within 20 seconds, or straight away when the app comes back into view.

The first version (June 2025) used Firebase for sign-in and data and was hosted on GitHub Pages.
That version is in this repository's history; nothing here uses Firebase any more.

## Run it on your computer

You need Node.js 22 and Docker (for a local MongoDB), or a MongoDB Atlas connection string.

1. **Database:**

   ```bash
   docker run -d --name together-plan-mongo -p 27017:27017 mongo:8
   ```

2. **API**, on <http://localhost:3001/api>:

   ```bash
   cd api
   cp .env.example .env      # then set JWT_SECRET, see the file
   npm install
   npm run dev
   ```

3. **Site**, on <http://localhost:9002>, in another terminal:

   ```bash
   cp .env.example .env.local   # works as it is with the API above
   npm install
   npm run dev
   ```

   To try Google sign-in on your computer, put your Google client ID in both `.env` files (see
   [deploy/README.md](deploy/README.md#sign-in-with-google-optional)).

## Tests

| What | Command | Needs |
| --- | --- | --- |
| API | `cd api && npm test` | MongoDB on `localhost:27017` (the Docker command above), or `MONGO_TEST_URL` |
| Site | `npm test`, `npm run typecheck`, `npm run build` | nothing else |
| AWS setup | `cd infra && npm test`, then `bash deploy/test/run-tests.sh` | nothing else; the deploy tests use a pretend AWS |

GitHub Actions runs all of them on every pull request (`.github/workflows/ci.yml`).

## Put it online

It runs on AWS, the same way as Notes-By-Nerds: the site on Amplify Hosting, the API on Lambda behind
API Gateway, and the data on a free MongoDB Atlas cluster, at `togetherplan.nikhilamin.com`. One
command builds the whole AWS setup, and every merge to `master` deploys after CI passes. It should
cost close to nothing at this size.

**[deploy/README.md](deploy/README.md)** is the step-by-step guide.
