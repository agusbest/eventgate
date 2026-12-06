#!/usr/bin/env bash
set -o errexit
pip install -r requirements.txt
cd backend
python manage.py collectstatic --no-input
python manage.py migrate

# Optional: create an admin on the first deploy (no shell needed).
# Add DJANGO_SUPERUSER_USERNAME, DJANGO_SUPERUSER_EMAIL and DJANGO_SUPERUSER_PASSWORD in the Render dashboard.
if [[ -n "${DJANGO_SUPERUSER_USERNAME:-}" ]]; then
  python manage.py createsuperuser --noinput || echo "Superuser already exists, skipping."
fi

# Optional: demo event + demo accounts on every deploy. Set SEED_DEMO=1 in the Render dashboard.
# --reset wipes the demo event's registrations so the demo always starts clean.
# Set DEMO_ORGANIZER_PASSWORD (a private value) to also create the organizer account.
if [[ "${SEED_DEMO:-}" == "1" ]]; then
  python manage.py seed_demo --force --reset --regular-quota 50 --vip-quota 10
fi
