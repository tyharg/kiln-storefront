# Kiln guide

[Quickstart](quickstart.md) · [Open the local documentation](http://127.0.0.1:3000/docs)

## Command line

Use Kiln to generate code, run the app, inspect routes and prepare a production build.

### Find a command

Run kiln by itself to see the available commands. Each command has its own help and examples. Project commands work from subdirectories, including pages and controllers.

```sh
kiln
kiln help generate
kiln g resource --help
kiln docs
```

The CLI prints errors to standard error and exits with a nonzero status. Set NO_COLOR to disable terminal colors.

### Start a server

Use kiln server, kiln s, kiln dev or kiln runserver. Run one of these commands at a time. The first needs no database. The second runs the web server, Go API and worker together.

```sh
kiln s --web -p 3100
kiln server -p 3100 --api-port 8181
```

The full stack needs Docker Compose or configured stores. Use kiln setup for a fresh checkout. Use kiln setup --web to install only browser and rendering dependencies.

### Preview and generate code

Try these examples in a new project. The first command lists the planned files. Remove --dry-run to write them. Resource fields accept string, integer, decimal and bool.

```sh
kiln g scaffold Book title:string cents:integer --dry-run
kiln g resource Book title:string cents:integer
kiln g controller Welcome
kiln g service Inventory
kiln g page 'authors/[name]'
```

Scaffold is an alias for resource. Open /authors/Ada to try the dynamic page. The Welcome controller handles GET /api/v1/welcome. Use kiln sync to refresh generated wiring and clients after editing Go actions.

### Inspect the application

Filter by part of a URL, action or policy. Limit output to pages or API actions. Use JSON for scripts.

```sh
kiln routes -g books
kiln routes --method GET --json
kiln routes --web
kiln services --json
kiln models
```

Run kiln doctor to check local tools, generated wiring and database configuration. It does not connect to the databases. Use kiln doctor --web for a web-only project.

### Work with migrations

Run these commands separately. Edit the generated SQL file before migrating. Check the target database and review pending changes first.

```sh
kiln g migration add_book_index
kiln db status
kiln db:migrate
kiln db status
```

The status command reads the SQL migration ledger in PostgreSQL. It does not start services or show Ent schema differences. Both db migrate and db:migrate work. Use kiln db seed only on a disposable development database.

### Test and build

Run the Go suite, web tests and TypeScript checks. Add --race for Go race detection. Build the server and the production web bundle together, or select one side.

```sh
kiln test --race
kiln test --api --run TestBook
kiln build
kiln build --web
```

The binaries and bundles go into .kiln/server and web/.kiln. Run kiln setup --web first if the JavaScript dependencies are missing.

### Enable shell completion

For a Zsh session, initialize completion and load Kiln’s command and flag suggestions.

```sh
autoload -Uz compinit && compinit
source <(kiln completion zsh)
```

For Bash, Fish and PowerShell, run kiln completion --help for the supported shells and kiln completion bash --help for shell-specific instructions.

## Hot reload

Keep the browser open while editing a page, a client component or the Go API.

### Start the watcher

From your project, run kiln s for the full stack. For pages that need no API, use kiln s --web instead. Open the local URL and save a file in web/app.

```sh
kiln s
```

Keep the development server on loopback. Its error overlay may include source code. Use kiln build for deployment.

### What changes on save

Edit a CSS rule to see the new style without losing focus. Edit the label of an exported “use client” component to keep compatible React state. Changing hooks or exports can reset state. Server pages, layouts and Go changes reload the document, so unsaved form input can be lost.

Kiln does not replay POST submissions. Return to a GET page after a form action to resume live updates.

### Recover from a build error

The last successful build stays available after a compile error. Read the browser message and terminal output, fix the file and save again. The overlay clears on recovery. If the API cannot start, check its logs and run kiln doctor.

The watcher never runs migrations. After editing a schema, stop the server, review the migration, run kiln db migrate and restart. Restart after changing environment variables or dependencies.

### Upgrade an existing project

Commit local edits first. From the project root, update both the CLI and the Go module, install React Refresh for development and sync the generated runtime. Review the generated files and lockfile before committing.

```sh
go install github.com/tyharg/kiln/cmd/kiln@v0.4.0
go get github.com/tyharg/kiln@v0.4.0
go mod tidy
npm --prefix web install --save-dev --save-exact react-refresh@0.19.0
kiln sync
kiln s
```

Upgrading from v0.3 or earlier signs browser users out once. New browser sessions and bearer tokens use separate Redis keys. Deploy all API replicas together to avoid inconsistent sign-in during the transition.

### Check production settings

Run this command with the deployment environment loaded. Set KILN_ENV and NODE_ENV to production. Set KILN_ALLOWED_HOSTS to the public hostname and internal API hostname, separated by commas without ports. Include the host used by API_ORIGIN.

```sh
kiln check --deploy
```

The check runs offline. Verify database connections, TLS, reverse proxy behavior and worker processing in staging.

## Book catalog

Kiln builds web applications with Go and React. Start with a small book catalog to see how a page, a database table and an API fit together.

### Install Kiln

You need Go 1.25.6 or later, Node.js 24 with npm, and Docker with Compose. Start Docker, then run these commands in a terminal on macOS or Linux.

```sh
go install github.com/tyharg/kiln/cmd/kiln@latest
export PATH="$(go env GOPATH)/bin:$PATH"
kiln version
```

If your terminal cannot find kiln, add the export line to your shell profile and open a new terminal.

### Build a catalog

If you completed the optional book step in the quickstart, skip this section. Otherwise, from a fresh project directory, generate the Book model, service, controller and page. Prices use integer cents.

```sh
kiln new library
cd library
kiln generate resource Book title:string cents:integer
kiln db migrate
kiln dev
```

Open http://127.0.0.1:3000/books. An empty list is expected. Anyone can read the catalog, and the generated write actions require an administrator.

### Check that it works

Leave the development process running. Open a second terminal in the library folder to list the API routes and read your empty catalog.

```sh
kiln routes
curl http://127.0.0.1:3000/api/v1/books
```

An empty JSON array means the route reached the database. Press Control-C in the first terminal when you are finished.

## Pages and routing

A page is a React component in a folder. Kiln turns the folder name into a URL and renders the component on the server.

### Make a page

Create web/app/about/page.tsx and paste this component into it. Save the file and open /about. Further edits appear automatically.

```tsx
export default function About() {
  return <main><h1>About our library</h1></main>
}
```

Use web/app/layout.tsx for the shared document, navigation and footer. Nested layouts wrap only the pages below them.

### Read a URL

A folder in square brackets captures part of the path. Put this example in web/app/authors/[name]/page.tsx, then visit /authors/Ada.

```tsx
type Props = { params: { name: string } }

export default function Author({ params }: Props) {
  return <h1>Books by {params.name}</h1>
}
```

A literal folder such as authors/new takes priority over [name]. A final [...parts] folder collects multiple segments. Parenthesized folders group pages without changing the URL.

### Handle missing content

Import notFound or redirect from @/generated/kiln/request. Call them in the page before returning the JSX so Kiln can choose the response status.

```tsx
import { notFound, redirect } from "@/generated/kiln/request"

if (!book) notFound()
if (!signedIn) redirect("/account")
```

Use searchParams for query values such as the term in /books?term=history. Both params and searchParams are ordinary objects.

## Rendering and interactivity

Kiln sends HTML first. It adds JavaScript to the parts of the page that handle clicks, update state or use browser features.

### Read data on the server

The generated Book controller gives you a typed client. Try this in web/app/reading/page.tsx after creating the catalog.

```tsx
import { publicApi } from "@/generated/server"

export default async function Reading() {
  const books = await publicApi.booksIndex()
  return <ul>{books.map(book =>
    <li key={book.ID}>{book.title}</li>
  )}</ul>
}
```

Use publicApi for anonymous data. Call await serverApi() inside the current request for a signed-in reader. Never share that client across visitors.

### Add a button

Put this component in web/app/counter.tsx. Import it into a page and render <Counter />. Kiln hydrates the button by connecting the server HTML to React’s event handlers.

```tsx
"use client"
import { useState } from "react"

export function Counter() {
  const [n, set] = useState(0)
  return <button onClick={() => set(n + 1)}>Read {n}</button>
}
```

Pass plain JSON data to client components. Use the api export from @/generated/api for browser requests. Server-only imports fail the browser build.

### Stream slower sections

Await the data needed for the page title and status first. Put a slow async child inside Suspense. React can send the fallback while the child waits.

```tsx
import { Suspense } from "react"

<Suspense fallback={<p>Finding related books…</p>}>
  <RelatedBooks />
</Suspense>
```

A failure after streaming starts cannot change the HTTP status. Handle optional sections locally and keep the rest of the page usable. The default 30-second render budget starts before the page loads data. Set KILN_RENDER_TIMEOUT_MS to adjust it.

## Controllers and services

A controller translates an HTTP request into a method call. A service holds the application rules. Keep the two separate so the same rules can serve pages, tests and workers.

### Write a service

In the library project, create app/services/greeting_service.go. The file name tells Kiln which type to construct.

```go
package services

type Greeting struct{}

func (*Greeting) Text() string {
    return "Welcome to the library"
}
```

### Connect a controller

Create app/controllers/welcome_controller.go. Kiln fills the exported Greeting field when it builds the server. If you chose a different project name, adjust the module import.

```go
package controllers

import (
    "library/app/services"
    "github.com/tyharg/kiln"
)

type WelcomeController struct {
    Greeting *services.Greeting
}

func (c *WelcomeController) Index(
    ctx *kiln.Context, _ kiln.Empty,
) (string, error) {
    return c.Greeting.Text(), nil
}
```

### Call your new endpoint

Run these commands from the project root while kiln dev is running. The response should be the welcome message.

```sh
kiln fmt
kiln services
kiln routes
curl http://127.0.0.1:3000/api/v1/welcome
```

Index reads a collection. Show reads one item. Create, Update and Delete handle writes. Keep request-specific data in the method arguments because services are shared.

### Update one field

Generated resource updates accept only the fields you want to change. The server leaves every omitted field alone. Zero, false and an empty string are explicit values. Null is invalid for a non-null field.

```tsx
await api.booksUpdate(12, { cents: 0 })
```

This example makes book 12 free and keeps its title. An administrator must be signed in. For custom inputs, use kiln.Field[int] and call Get() to read the value and whether the field was sent.

## Databases and migrations

Use PostgreSQL for records that must change together. Redis holds short-lived data such as a session. MongoDB is optional and works well for documents with a different shape.

### Change the database

Edit an Ent schema in ent/schema. Regenerate the typed Go client, inspect your changes, then apply the migration.

```sh
kiln db generate
kiln db migrate
kiln models
```

For custom SQL, add a new numbered file under db/migrations. Kiln records the file name after applying it. Editing an applied file will not rerun it. Back up production data before a migration.

### Use existing services

Set DATABASE_URL and REDIS_URL in the ignored .env file at the project root to use your own development services. With both set, setup skips Docker Compose. Keep development and production data separate.

```sh
kiln setup
kiln db seed
```

The seed command needs a services.Seed function. The example storefront includes one. A new project can start with empty tables.

### Add documents

For a local MongoDB service, run these commands from your project. With an external database, set MONGODB_URI and MONGO_DATABASE instead.

```sh
kiln add mongodb
kiln setup
```

Inject *kiln.App into a service and check App.Mongo before use. In the example storefront, MongoDB supplies recommended product slugs. PostgreSQL still determines which products are active and what they cost.

## Accounts and permissions

Authentication identifies a visitor. A policy decides whether that visitor can call an action. A service then limits which records they can read or change.

### Protect an action

Put a policy comment directly above a controller method. Run kiln sync after changing it. The user policy requires a signed-in identity. The admin policy also checks the role.

```go
// Policy: user
func (c *WelcomeController) Index(
    ctx *kiln.Context, _ kiln.Empty,
) (string, error) {
    return c.Greeting.Text(), nil
}
```

An anonymous request receives 401. A signed-in visitor without the required permission receives 403. An action without a policy is public.

### Start a session

After verifying the password, a login controller can store the account ID and role in Redis. Read the role from a trusted account record.

```go
err := ctx.Login(kiln.Identity{ID: accountID, Role: role})
```

The browser receives an HTTP-only cookie. A session lasts 24 hours. Call ctx.Logout() to revoke the current token. Role changes require session revocation or expiry.

### Check ownership

For a private order history, take the owner from ctx.User.ID and use it in the database query. Never rely on an email or owner ID supplied by the browser.

```go
return c.Orders.History(ctx, ctx.User.ID)
```

The example storefront includes a session controller, protected inventory writes and buyer-specific order history. A freshly generated resource supplies policy checks. Your application supplies the sign-in flow.

## Background jobs

Use a job when work can finish after the response. A bookstore might save an order immediately and send the confirmation later.

### Record the event

Inside the same SQL transaction that writes the order, call Emit after the business writes succeed. Return its error to the transaction wrapper.

```go
return kiln.Emit(ctx, tx, "order.placed", orderID)
```

A rollback removes both the order and its pending event. After commit, a worker publishes the event ID through Redis and reads the payload from PostgreSQL. Each notification includes the current attempt number so a delayed duplicate cannot skip the retry wait.

### Make retries safe

Register a handler under the same event name in services.Configure. A worker can receive the same event again. Use the event ID to deduplicate an external action. Setting a confirmed flag to true twice is safe. Sending an email twice is usually a bug.

### Find a stuck job

kiln dev starts a worker automatically. In production, run the server binary in worker mode as a separate process. Inspect outstanding work with this read-only query.

```sql
SELECT id, kind, attempts, due, last_error
FROM kiln_outbox
WHERE NOT done
ORDER BY due, id
LIMIT 20;
```

A future due time can mean a job is leased or waiting to retry. Six failed attempts stop automatic processing. Investigate the stored error before retrying manually.

## Editorial pages

Enable Payload when someone needs to edit text pages without changing application code. Kiln uses Payload’s Local API and includes a small editor for drafts and publication.

### Install the editor

Start with a free /admin route and no catch-all at the root. Use Node 24.22.3 or later in the 24.x line. Generate two independent secrets once in your project root.

```sh
umask 077
echo "PAYLOAD_SECRET=$(openssl rand -hex 32)" >> .env
echo "PAYLOAD_EDITOR_TOKEN=$(openssl rand -hex 32)" >> .env
kiln add payload
kiln setup
kiln dev
```

Keep .env out of Git. PAYLOAD_DATABASE_URI selects the editorial database. By default the local database is kiln_content.

### Publish a page

Open /admin. Enter the editor token and a free path such as /reading-list. Write a title and body, then save a draft. Open the path in another tab. It should return 404 until you publish it.

Use Load current draft to reopen a page. A file-based route takes priority over editorial content at the same URL.

### Limit access

The built-in editor uses one shared token. Protect /admin with HTTPS and an access policy in production. Rotate the token to revoke access. The full Payload administration console and media upload interface are outside this editor.

## Build and deploy

Kiln runs three processes. Node serves pages, the Go API handles application requests, and a Go worker completes background jobs.

### Build the app

From the project root, generate the clients and check both halves of the application. Use npm install once if the project has no lockfile.

```sh
kiln sync
go test -race ./...
go build -o server ./cmd/server
npm --prefix web ci
npm --prefix web test
npm --prefix web run build
```

Use the same Kiln version for the CLI and your Go module. The web build creates web/.kiln/server.mjs and the browser assets.

### Start the processes

Set real database connection variables and KILN_ENV=production in the process environment. Run the migration once. Start the three long-running commands in separate processes.

```sh
./server migrate
./server serve
./server worker
npm --prefix web start
```

The web process defaults to 127.0.0.1:3000. The API defaults to 127.0.0.1:8080. Set API_ORIGIN if the API is on another host. Only expose the web entry point to browsers.

### Choose a cloud target

Generate the Terraform templates for your provider. Review networking, identity, database access, secrets and remote state before planning a deployment.

```sh
kiln infra init aws
# Or choose Azure
kiln infra init azure
```

The templates use Cloudflare Tunnel for inbound traffic. Bypass shared caches for authenticated pages and API responses. Rolling back the application leaves database migrations in place.

## Troubleshooting

Start with the smallest check that separates a build problem, a routing mistake and an unavailable service.

### The browser cannot reach the app

Check the Go process directly, then make the same catalog request through the web server.

```sh
curl -i http://127.0.0.1:8080/healthz
curl -i http://127.0.0.1:8080/readyz
curl -i http://127.0.0.1:3000/api/v1/books
```

A 503 from readiness means a configured database did not respond in time. A 502 through the web server points to API_ORIGIN or the upstream process. A 504 before the page loads means the render budget expired. Check slow upstream requests.

### A route is missing

Run kiln routes for the Go API. For a web page, check that its file ends in page.tsx and that the URL follows its folders. Rebuild after adding a route to a production app.

```sh
kiln routes
kiln sync
npm --prefix web run build
```

A duplicate route pattern fails the build. Rename the conflicting directory or remove the extra page.

### A write fails

A 401 means the request needs a session. A 403 means the policy denied access. A 415 means the action expected application/json. A 422 identifies an invalid field. A 409 indicates a conflict, such as a stale cart. Read the response detail and the Go logs before retrying.

### A button does nothing

Check the browser console and confirm that /_kiln/client.js loads. The component file should begin with "use client". Pass only JSON-compatible props and keep database calls inside server code.
