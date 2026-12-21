<p align="center"><img src="docs/logo/icon.svg" alt="TogetherPlan logo: a heart with a tick in it" width="96" height="96"></p>

# TogetherPlan

[![CI](https://github.com/nikhil-amin/together-plan/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/nikhil-amin/together-plan/actions/workflows/ci.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Node.js 22](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![AWS Lambda and Amplify](https://img.shields.io/badge/AWS-Lambda%20%2B%20Amplify-FF9900?logo=amazonwebservices&logoColor=white)

**Live at [togetherplan.nikhilamin.com](https://togetherplan.nikhilamin.com)**

A wedding planner for two. A couple shares one plan: a countdown to the day, a checklist of tasks
they can assign to each other, and a calendar of deadlines. One partner makes the plan and the other
joins it with a six-character share code.

## Features

- **Dashboard:** countdown to the wedding, task totals (done and overdue), what's due today, and the
  share code until a partner joins.
- **Checklist:** add, edit, tick off and delete tasks, assign them to either partner or both, and
  filter by all, mine, pending, completed, overdue or due today.
- **Calendar:** days with deadlines are marked, and picking a day lists its tasks.
- **Sign-in:** email and password, like the other apps.
- **Plans:** make a plan, join one by code (two people at most), change the wedding date, leave a
  plan, or delete it with all its tasks (only the person who made it can).
- **Works on phones:** a bottom navigation bar on small screens.

## How it's built

```
Next.js site (static export) ──▶ TogetherPlan API (Express 5 on AWS Lambda) ──▶ MongoDB Atlas
                                 its own sign-in: email and password
```

| Part | Folder | Stack |
| --- | --- | --- |
| Site | `src/` | Next.js 16 (App Router, static export), React 19, TypeScript, Tailwind CSS, shadcn/ui, react-hook-form with zod, date-fns |
| API | `api/` | Node.js 22, Express 5, Mongoose 9, bcryptjs (passwords), jose (sign-in tokens), serverless-http for Lambda |
| AWS setup | `infra/`, `deploy/` | AWS CDK (Amplify Hosting, Lambda, API Gateway, Parameter Store), bash scripts, GitHub Actions |

A partner's changes show up within 20 seconds, or straight away when the app comes back into view.

### Project layout

```
src/        the Next.js site (pages in src/app, shared UI in src/components, API calls in src/lib/api.ts)
public/     app icons for phones (public/icons); the browser tab icon is src/app/icon.svg
docs/logo/  the logo as SVG: the heart mark alone, and the square app icon
api/        the Express API, its Mongoose models and its tests
infra/      the AWS CDK app: Amplify site, Lambda API, GitHub deploy role
deploy/     setup, deploy, status and teardown scripts, and the deploy guide
.github/    CI and Deploy workflows
```

## Security

- **Passwords:** stored only as bcrypt hashes, 8 to 128 characters.
- **Sign-in:** the API signs its own tokens, valid for 7 days. Sign-up and sign-in tries are rate
  limited per address.
- **Plans stay private:** the API checks that the signed-in person is in a plan before it shows or
  changes anything in it, and tasks can only be assigned to people in that plan. Joining by share
  code is rate limited per person, so codes can't be guessed quickly.
- **Secrets stay out of the code:** the database connection string and the token secret live in AWS
  Systems Manager Parameter Store, and the Lambda can read only its own folder there.
- **No AWS keys in GitHub:** the Deploy workflow signs in to AWS with GitHub's OIDC.
- **API hardening:** helmet headers, and CORS limited to the site's own addresses.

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

## Tests

| What | Command | Needs |
| --- | --- | --- |
| API | `cd api && npm test` | MongoDB on `localhost:27017` (the Docker command above), or `MONGO_TEST_URL` |
| Site | `npm test`, `npm run typecheck`, `npm run build` | nothing else |
| AWS setup | `cd infra && npm test`, then `bash deploy/test/run-tests.sh` | nothing else; the deploy tests use a pretend AWS |

GitHub Actions runs all of them on every pull request (`.github/workflows/ci.yml`).

## Put it online

It runs on AWS in Sydney, the same way as
[Notes-By-Nerds](https://github.com/nikhil-amin/Notes-By-Nerds): the site on Amplify Hosting, the
API on Lambda behind API Gateway, and the data on a free MongoDB Atlas cluster, at
[togetherplan.nikhilamin.com](https://togetherplan.nikhilamin.com). One command (`deploy/setup.sh`)
builds the whole AWS setup, and every merge to `master` deploys after CI passes. It should cost close
to nothing at this size.

**[deploy/README.md](deploy/README.md)** is the step-by-step guide.
