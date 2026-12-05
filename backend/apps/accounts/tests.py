from rest_framework.test import APIClient

from apps.accounts.models import User


def test_me_returns_role(db):
    user = User.objects.create_user(username="gate", password="pw-12345-xyz", role=User.Role.STAFF)
    client = APIClient()
    client.force_authenticate(user)
    res = client.get("/api/auth/me/")
    assert res.status_code == 200
    assert res.data["role"] == "staff"
    assert "password" not in res.data


def test_me_requires_login(db):
    assert APIClient().get("/api/auth/me/").status_code == 401
