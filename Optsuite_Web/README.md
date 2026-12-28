# OptiSuite Web

A web page that reads the resolution limit from an image of a USAF 1951 target. It is a static site: the
[registration reader](../USAF_registration_method) runs in the browser (see [frontend/README.md](frontend/README.md)),
so it needs no server, and images stay on the user's computer unless they save a report. Accounts, microscope
profiles and saved reports use Supabase and are optional.

`backend/` is the earlier FastAPI service with the SIFT/YOLO scorer. The site no longer calls it.

## Run it

```bash
cd frontend
npm ci
npm run dev
```

For accounts and reports, copy `frontend/.env.example` to `frontend/.env` and fill in the Supabase URL and
publishable key.

## Build it

`npm run build` writes the site to `frontend/dist/`. Any static host can serve that folder, from any path.

## Python scorer (backend)

macOS / Linux:

```bash
python3 -m venv backend/.venv && source backend/.venv/bin/activate
pip install -r backend/requirements.txt
```

Windows (PowerShell):

```powershell
py -m venv backend/.venv
backend\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
```

`itk-elastix` is an extra dependency, needed only when `PT_TRANSFORM = "elastix"`
in [backend/usaf_registration/constants.py](backend/usaf_registration/constants.py):

```bash
pip install itk-elastix
```

## Model export (backend)

The standalone `backend/usaf_registration/export_model.py` script is retained for
manual ONNX exports. It is not part of the frontend build or startup flow.
With the Python venv above activated, run:

```bash
python backend/usaf_registration/export_model.py
```

To export a different checkpoint or destination:

```bash
python backend/usaf_registration/export_model.py --model backend/usaf_registration/models/<name>.pt --out <output-directory>
```

Other options: `--imgsz` (default 640), `--opset` (default 17), `--out`, and
`--no-simplify`.

## Run the container stack

The Compose stack builds the site, served by Nginx, and the FastAPI backend, which
the site no longer uses. Nginx forwards `/api/` to the backend, so the browser uses the same
origin for both. One backend API process handles jobs; its process pool has two
analysis workers.

Copy the example Compose settings, then set your Supabase URL and publishable
key in the new root `.env` file before building the frontend:

```powershell
Copy-Item .env.example .env
docker compose up --build -d
```

Open `http://127.0.0.1:8080`. Use `docker compose logs -f` to inspect the
services and `docker compose down` to stop them. The named `analysis_data`
volume keeps uploaded images, overlays, and analysis logs across container
recreation. Do not run `docker compose down -v` unless you intend to delete
that data.

By default, the web container binds only to localhost. To reach it from
another machine, put a TLS reverse proxy in front of it or change
`WEB_BIND_ADDRESS` in the root `.env`. Before allowing public traffic, add
server-side authentication to the analysis API: the current upload endpoint
does not verify a Supabase user token. Job status also lives only in memory,
so a restart loses active job status and this stack must stay at one backend
API instance until job state is moved to a shared store.
