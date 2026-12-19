# CloudPulse
![MERN](https://img.shields.io/badge/Stack-MERN-2563EB)
![Tests](https://img.shields.io/badge/Tests-13%20Passing-22C55E)
![Code0](https://img.shields.io/badge/Code0-5%20Activities-6366F1)

A MERN-stack engineering operations prototype for investigating simulated cloud service failures. CloudPulse models a small e-commerce system as a dependency graph and helps an operator understand downstream impact, review potentially relevant deployments, and track recovery without requiring access to production infrastructure.

## Features

- Infrastructure dashboard with computed healthy, affected, failed and active incident metrics.
- Interactive service topology with **Why affected?** explanations. Select an affected service and trace one shortest impact path for a chosen active incident.
- Failure simulator, manual incident reporting, incident editing, status history, and deletion of resolved records.
- Breadth-first search (BFS) for transitive blast-radius detection, including multiple overlapping failures and cycles.
- Deterministic severity score based on service criticality and impacted dependents.
- Same-service deployment correlation within the preceding 60 minutes, not a confirmed root-cause diagnosis.
- Deployment history, recovery suggestions, incident search and filtering.
- MongoDB persistence, input validation, contextual errors, and a responsive Deep Obsidian interface.

## Technologies Used

| Layer | Technologies |
|-------|-------------|
| Frontend | React.js, Vite, CSS |
| Data Visualization | React Flow, Recharts |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| API Communication | REST API, Fetch API |
| Testing | Node.js Test Runner, Supertest |
| Version Control | Git, GitHub |
| AI Development | Code0 VS Code Extension |

## Architecture

```mermaid
flowchart LR
  A[React / Vite] -->|JSON REST| B[Express routes & controllers]
  B --> C[Domain logic: BFS / scoring / validation]
  B --> D[Workspace repository]
  D --> E[(MongoDB via Mongoose)]
```

A small, single-workspace application deliberately stores services, incidents and releases together as embedded documents. Conditional revision updates prevent lost writes and make each mutation atomic without requiring multi-document transactions. This choice is appropriate for the bounded demo, not for large production tenants.

```text
cloudpulse/
  client/
    src/
      components/ServiceGraph.jsx
      lib/api.js
      App.jsx
      main.jsx
      styles.css
  server/
    src/
      config/          MongoDB initialization
      controllers/     HTTP orchestration
      domain/          Business rules and algorithms
      middleware/      Error mapping
      models/          Mongoose schema
      repositories/    Data access and revision checks
      routes/          REST endpoint definitions
      app.js           Express app factory
      index.js         Server startup
    tests/
  docs/
    code0-usage.md
    screenshots/
  package.json        npm workspaces and scripts
  package-lock.json
```

## Getting started

Prerequisites: Node.js 22.12+ (Node 24 tested), npm, and MongoDB Atlas or a local MongoDB server.

1. Extract the complete ZIP into a new directory. Open its inner `cloudpulse` folder (containing the root `package.json`) in VS Code.
2. Install dependencies from the root:

   ```sh
   npm ci
   ```

3. Copy `server/.env.example` to `server/.env`. Set `MONGODB_URI` to your own MongoDB URI. For Atlas, create a database user and allow the current IP address. Include a database name (e.g. cloudpulse) in the URI. Never commit this file.
4. Start both applications:

   ```sh
   npm run dev
   ```

5. Visit http://localhost:5173. The API runs at http://localhost:5000. The initial seed creates eight services, several deployment records and one resolved incident automatically.

The Vite dev proxy forwards /api requests to port 5000. For separately hosted client and API, set `VITE_API_URL` (build-time) and `CLIENT_ORIGIN` (server) to the appropriate addresses. The production API and generated frontend bundle are separate deployment artifacts.

## API

| Method | Endpoint           | Purpose                             |
| ------ | ------------------ | ----------------------------------- |
| GET    | /api/health        | Process health                      |
| GET    | /api/workspace     | Computed workspace snapshot         |
| POST   | /api/incidents     | Report incident                     |
| POST   | /api/simulate      | Simulate service failure            |
| PATCH  | /api/incidents/:id | Update title, description or status |
| DELETE | /api/incidents/:id | Remove a resolved incident          |
| POST   | /api/deployments   | Record deployment                   |

Example: POST /api/simulate with JSON `{"serviceId":"payment"}`; the response includes the updated workspace and created incident ID. Errors use JSON `{"error":"message"}` with 400/404/409/500 status codes as appropriate.

## Algorithm

Each service lists its upstream dependencies. BFS constructs reverse adjacency lists, starts at the failed service, and visits downstream consumers once. Complexity is O(V + E) in time and space (excluding response formatting). Failed status takes precedence over affected status; multiple unresolved incidents are combined. For one incident the risk score is min(100, 15 × root criticality + 5 × sum of impacted criticalities). Scores >=75 are Critical, >=50 High, >=30 Medium, otherwise Low. This is an explainable demo heuristic, not an industry-standard risk assessment. 

### Performance Optimization

Incident assessment uses a first-match service ID Map
instead of repeated linear Array.find() searches.

This reduces the worst-case service lookup work from
O(V²) to O(V), including Map construction, with O(V)
additional memory.

The optimization preserves blast-radius results,
risk scores, severity thresholds and existing API
behavior. All executed regression tests passed.

This is a theoretical complexity improvement;
runtime performance has not been independently benchmarked.

## Testing

```sh
npm test
npm run build
```

Unit and HTTP tests cover graph cycles, overlapping incidents, recovery, deployment correlation, Mongoose validation, CRUD, malformed payloads, invalid service/status, not-found resources and duplicate incidents. HTTP tests inject an in-memory repository; they do not by themselves prove MongoDB persistence.

For optional real MongoDB integration, set `TEST_MONGODB_URI` in the shell (PowerShell: `$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017"`) and run `npm test`. This test uses a uniquely named disposable database, tests concurrent writes and reconnect persistence, and drops only that temporary database afterward. Use a dedicated local/test database server, not production.

## Screenshots

Actual application screenshots, captured using a local MongoDB database:

![Overview after a simulated failure](docs/screenshots/active-incident.png)

[Incident investigation](docs/screenshots/incident.png) · [Healthy overview](docs/screenshots/overview.png) · [Mobile layout](docs/screenshots/mobile.png)

## Verification Record

### Impact-path verification

With a dedicated local MongoDB instance and TEST_MONGODB_URI set, all 13 tests passed. Without that variable, 12 pass and the optional MongoDB integration test is skipped. The production build passed with a Vite bundle-size advisory.

In the browser, simulate Payment Service, then select **Trace to Notifications** in the incident drawer. The graph highlights **Payment Service → Billing Service → Notifications**. Use **Clear path**, select the Notifications node and choose **Why affected? → Trace from Payment Service** to get the same explanation. If Payment already has an active incident, open that incident instead.

![Highlighted route from Payment Service to Notifications](docs/screenshots/impact-path.png)

The API computes one BFS parent per reachable service for each incident. This keeps the count unique when branches converge. For equally short alternatives the first one visited in service order is shown. Highlighting reads the selected incident's explanation without changing stored health or incident records.

### Manual verification

The application was connected to MongoDB Atlas and
tested through the local browser interface.

Verified workflows include failure simulation,
incident resolution, service health restoration
and inspection of persisted workspace data in Atlas.

### Build advisory

Vite reports a large-chunk advisory for the main
JavaScript bundle. The production build completes
successfully. Further code splitting is a possible
future optimization.


## Demo

1. Open Overview and inspect the baseline service topology.
2. Record a release for Payment Service (optional; initial seed already includes a recent release).
3. Click **Simulate failure** and choose Payment Service.
4. Inspect critical severity, downstream services, correlated release and recovery checklist.
5. Change incident status to In Progress, then Resolved. Health returns to normal unless another failure is active.
6. Refresh the page to verify the persisted incident activity.

## AI Development Experience

CloudPulse was developed with ChatGPT assistance and
the required Code0 VS Code Extension.

Code0 was used with OpenRouter and GitHub Copilot CLI
as AI providers for repository analysis, refactoring,
testing, optimization and code review.

### Code0 Development Activities

| Activity | Contribution | Verification and outcome |
|----------|--------------|--------------------------|
| Mongoose Refactoring | Replaced deprecated update options with returnDocument: "after". | Reviewed the diff, ran tests and manually checked incident workflows. |
| Regression Testing | Generated tests for duplicate incident reopening and invalid update data integrity. | Corrected a seed-data assumption manually; both new tests passed. |
| Architecture Analysis | Analyzed data flow, BFS, overlapping incidents, deployment correlation and concurrency control. | Reviewed the explanation against the implementation. |
| Performance Optimization | Replaced repeated service lookups with a Map. | Reviewed the exact diff and verified 10 passing tests with no failures. |
| Code Quality and Security Review | Reviewed backend, frontend, validation, accessibility, dependencies and configuration. | Ran the dependency audit and production build; documented remaining limitations. |

AI-generated suggestions were reviewed before
acceptance. Test results, code changes and known
limitations were verified separately where applicable.

Detailed activity records:
[Code0 Usage Documentation](docs/code0-usage.md) 

## Known limitations

- Simulated events only; no live cloud, CI/CD, Kubernetes or monitoring system integrations.
- No authentication or tenant isolation; intended for local assessment/demo use. Do not expose it publicly without authorization and rate-limiting controls.
- Small, fixed service topology and single shared workspace; embedded arrays are unsuitable for unbounded history.
- Snapshot refreshes on actions or manual refresh; no WebSocket streaming.
- Recovery suggestions and severity are rules, not AI-generated diagnoses. Deployment timing is correlation only.
- The source code is available in a public GitHub repository. The application is intended for local demonstration and does not have a hosted deployment.
