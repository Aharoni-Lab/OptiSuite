# OptiSuite Web

A web page that reads the resolution limit from an image of a USAF 1951 target. It is a static site: the
[registration reader](../USAF_registration_method) runs in the browser (see [frontend/README.md](frontend/README.md)),
so it needs no server, and images stay on the user's computer unless they save a report. Accounts, microscope
profiles and saved reports use Supabase and are optional.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
make
```

This creates `frontend/.env` if there isn't one, installs the packages and starts the site at
`http://localhost:5173`. On Windows without `make`, run `dev.cmd`. `make help` lists the other commands.

For accounts and reports, put the Supabase URL and publishable key in `frontend/.env`. `make` never changes an
existing `.env`.

## Build it

`make build` writes the site to `frontend/dist/`. Any static host can serve that folder, from any path.

## Run it in a container

Copy `.env.example` to `.env`, fill in the Supabase settings if you want accounts, then:

```bash
docker compose up --build -d
```

Open `http://127.0.0.1:8080`. The container listens only on this computer. To reach it from another machine, put a
TLS reverse proxy in front of it or change `WEB_BIND_ADDRESS` in `.env`.

## Test images

[test_images/](test_images) holds microscope photos of the target to try on the site.

## Archive

[archive/](archive) holds the earlier Python backend and other files the site no longer uses.
