# Archive

Files OptiSuite Web no longer uses, kept for reference. Nothing here is built, installed or served with the site.

- `backend/`: the earlier FastAPI service with the SIFT/YOLO scorer and its models. The site now reads images in the
  browser instead.
  Its test images are now in [../test_images/](../test_images); only the three reference images it loads are still here,
  so the image list in `constants.py` points at files that have moved.
- `frontend/`: icons and images the pages no longer show.

## Running the old backend

Run everything from this folder, because the code is imported as the package `backend`.

```bash
python3 -m venv backend/.venv && source backend/.venv/bin/activate
pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1
```

On Windows, create the environment with `py -m venv backend\.venv` and activate it with
`backend\.venv\Scripts\Activate.ps1`. The install is several GB, mostly PyTorch.

Or in a container: `docker build -f backend/Dockerfile -t optisuite-backend .`

The upload endpoint has no authentication, so don't expose it to a network.

`itk-elastix` is also needed when `PT_TRANSFORM = "elastix"` in
[backend/usaf_registration/constants.py](backend/usaf_registration/constants.py).

## Exporting a model to ONNX

```bash
python backend/usaf_registration/export_model.py --model backend/usaf_registration/models/<name>.pt --out <folder>
```

Other options: `--imgsz` (default 640), `--opset` (default 17) and `--no-simplify`.
