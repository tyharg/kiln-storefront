# Quickstart

Create a Kiln app, run it locally and change your first server-rendered page. You can do this with Go and Node.js before setting up a database.

## Install the CLI

On macOS or Linux, install Go 1.25.6 or later and Node.js 24 with npm. From the directory where you keep projects, run the following commands.

```sh
go install github.com/tyharg/kiln/cmd/kiln@v0.4.0
export PATH="$(go env GOPATH)/bin:$PATH"
kiln version
```

The last command should print v0.4.0. Add the export line to your shell profile if you want kiln on your path in future terminals.

## Start a new app

Use an unused directory name. The first run installs the web dependencies. This mode skips the Go API, worker and databases.

```sh
kiln new library
cd library
kiln dev --web
```

Open http://127.0.0.1:3000. You should see “Your application is ready.” If another app is using port 3000, run PORT=3100 kiln dev --web and use port 3100 instead.

## Change the homepage

Replace the contents of web/app/page.tsx with this component. Save the file. Kiln rebuilds the page and reloads your browser automatically.

```tsx
export default function Home() {
  return <main><h1>My library</h1></main>
}
```

You should see “My library”. To check the server HTML, run curl http://127.0.0.1:3000/ in a second terminal. The heading is present before any browser JavaScript runs.

## Add a database-backed route

This step is optional. Stop the web server with Control-C. Start Docker with Compose, or set DATABASE_URL and REDIS_URL for dedicated development services. Stay in the library folder.

```sh
kiln generate resource Book title:string cents:integer
kiln db migrate
kiln dev
```

Open /books for the list and /api/v1/books for its JSON. An empty array means the database is connected. The generated write actions require an admin identity. Press Control-C to stop the app and worker.

## Run the example instead

From a separate parent directory, with Docker running and the default ports free, clone the Kiln example storefront. Use a fresh development database for the demo seed.

```sh
git clone https://github.com/tyharg/kiln-storefront.git
cd kiln-storefront
kiln setup
kiln db seed
kiln dev
```

Open http://127.0.0.1:3000 and choose a product. The example includes a cart, demo accounts and simulated checkout. The guide stays available at /docs.

[Command line](https://tyharg.com/kiln/cli/) · [Developer guide](guide.md) · [Open the local guide](http://127.0.0.1:3000/docs/quickstart)
