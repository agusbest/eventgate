# Loaded automatically by `gunicorn` when it is started from the backend/ folder
# (render.yaml: `cd backend && gunicorn config.wsgi:application`).
#
# With gunicorn's default (1 sync worker) requests are handled strictly one at a time, so two buyers can
# never overlap and the row lock in register() would not really be exercised. Several workers and
# threads make concurrent requests real. Override from the dashboard with WEB_CONCURRENCY / GUNICORN_THREADS.
import os

workers = int(os.environ.get("WEB_CONCURRENCY", "2"))
threads = int(os.environ.get("GUNICORN_THREADS", "4"))
timeout = 60
