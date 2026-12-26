# Kiln guide

[Quickstart](quickstart.md) · [Open the local documentation](http://127.0.0.1:3000/docs)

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

Create web/app/about/page.tsx and paste this component into it. Refresh /about after the development server rebuilds.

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
