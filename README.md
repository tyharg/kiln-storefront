<img src="web/public/jug.svg" width="64" alt="Loam pitcher">

# Loam · A Kiln storefront

A working ceramics shop built with [Kiln v0.2.0](https://github.com/tyharg/kiln/tree/v0.2.0). Browse six pieces, follow recommendations, add to a guest bag, sign in, and place a simulated order. The confirmation worker updates order history. No payments are collected and no emails are sent.

![Loam tableware](web/public/table.png)

## Run locally

Requires Go 1.25.6+, Node 24.x with npm, and Docker with Compose. Alternatively provide your own PostgreSQL, Redis, and MongoDB connections.

```sh
go install github.com/tyharg/kiln/cmd/kiln@v0.2.0
export PATH="$(go env GOPATH)/bin:$PATH"
git clone https://github.com/tyharg/kiln-storefront.git
cd kiln-storefront
kiln setup
kiln db seed
kiln dev
```

Visit [Loam](http://localhost:3000) and [your account](http://localhost:3000/account).

| Local demo | Email | Password |
|---|---|---|
| Shopper | buyer@kiln.test | pottery-demo |
| Inventory manager | admin@kiln.test | pottery-demo |

These accounts share demo data. Use only disposable development databases. The seed refuses to run with KILN_ENV=production. Never expose a seeded database to the public.

To skip Docker, set DATABASE_URL, REDIS_URL and MONGODB_URI in an ignored .env file at the root. Use dedicated databases. The MongoDB database defaults to kiln. Run the same setup and seed commands. Start with unused ports 3000 and 8080.

## Web runtime

The Node entry point is `web/.kiln/server.mjs`. Kiln discovers file routes, renders the shell with React, hydrates client components and forwards browser calls to the Go API. Set API_ORIGIN at runtime to change the upstream. For production, run `npm --prefix web run build` and `npm --prefix web start` alongside the Go API and worker.

## Follow an order

1. Kiln streams React HTML for the catalog and product detail pages on its Node server. Recommendations stream through Suspense using an aggregation on MongoDB pairings.
2. The typed browser client updates a Redis bag. Login rotates the session and merges guest quantities with the signed-in bag. Prices are integer cents.
3. The orders service validates a cart revision, serializes checkout per account, and conditionally decrements stock in PostgreSQL. Concurrent attempts cannot reserve the last item twice. Repeating a completed request returns the existing receipt.
4. The transaction stores line items and an order.placed event. A separate worker consumes a Redis Stream and marks the purchase confirmed. Refresh account history to see the new status.
5. Sign in as admin and open [inventory](http://localhost:3000/studio) to create, edit or archive pieces. Image numbers 0–5 select positions on the contact sheet. The dashboard uses the generated SDK and admin-protected actions.

## Explore the source

- [Go controllers](app/controllers) and [domain services](app/services)
- [Ent schemas](ent/schema) and the [concurrent checkout test](cmd/server/checkout_test.go)
- [Kiln pages](web/app) and [generated OpenAPI](web/generated/openapi.json)
- [Image sources and logo](ARTWORK.md)

Run `kiln routes`, `kiln services` or `kiln models` to inspect the app. Regenerate after contract changes with `kiln sync`. Use `kiln db generate` after editing Ent schemas.

## Tests

```sh
go vet ./...
go test -race ./...
npm --prefix web test
npm --prefix web run check
npm --prefix web run build
```

Set TEST_DATABASE_URL to a separate, disposable PostgreSQL database plus REDIS_URL to run the concurrent checkout and authorization test. With the seeded app running on port 3000 and Chrome installed, run `npm --prefix web run smoke`. The browser test purchases one Grove Pitcher. It expects an empty buyer bag and at least one available pitcher.

## Optional CMS and deployment

The default storefront has no Payload dependency. Follow the [CMS instructions](https://github.com/tyharg/kiln/blob/main/docs/data.md) for `kiln add payload`. The inventory dashboard is at /studio so Payload can use /admin. Set PAYLOAD_DATABASE_URI, PAYLOAD_SECRET and PAYLOAD_EDITOR_TOKEN. Publish editorial content on unclaimed URLs.

The [deployment guide](https://github.com/tyharg/kiln/blob/main/docs/deployment.md) covers Cloudflare Tunnel, AWS Fargate and Azure Container Apps. The included templates require existing managed data services, network and secret references. The manual workflow requires configured infrastructure, protected deployment credentials and remote Terraform state.

MIT © tyharg.
