from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

import auth


def credentials(token="valid-token", scheme="Bearer"):
    return HTTPAuthorizationCredentials(scheme=scheme, credentials=token)


def test_missing_bearer_credentials_returns_401():
    with pytest.raises(HTTPException) as exc:
        auth.get_current_user(None)
    assert exc.value.status_code == 401


def test_non_bearer_scheme_returns_401():
    with pytest.raises(HTTPException) as exc:
        auth.get_current_user(credentials(scheme="Basic"))
    assert exc.value.status_code == 401


def test_auth_provider_exception_returns_401(monkeypatch):
    client = Mock()
    client.auth.get_user.side_effect = RuntimeError("provider unavailable")
    monkeypatch.setattr(auth, "supabase", client)

    with pytest.raises(HTTPException) as exc:
        auth.get_current_user(credentials())

    assert exc.value.status_code == 401
    assert exc.value.detail == "Authentication failed"


def test_invalid_or_expired_token_returns_401(monkeypatch):
    client = Mock()
    client.auth.get_user.return_value = SimpleNamespace(user=None)
    monkeypatch.setattr(auth, "supabase", client)

    with pytest.raises(HTTPException) as exc:
        auth.get_current_user(credentials())

    assert exc.value.status_code == 401
    assert exc.value.detail == "Invalid or expired token"


def test_valid_token_returns_authenticated_user(monkeypatch):
    user = SimpleNamespace(id="employee-123")
    client = Mock()
    client.auth.get_user.return_value = SimpleNamespace(user=user)
    monkeypatch.setattr(auth, "supabase", client)

    assert auth.get_current_user(credentials()) is user
    client.auth.get_user.assert_called_once_with("valid-token")


def profile_client(profile_response=None, error=None):
    client = Mock()
    query = client.table.return_value.select.return_value.eq.return_value.single.return_value
    if error:
        query.execute.side_effect = error
    else:
        query.execute.return_value = SimpleNamespace(data=profile_response)
    return client


def test_admin_role_is_required(monkeypatch):
    client = profile_client({"role": "user"})
    monkeypatch.setattr(auth, "supabase", client)
    user = SimpleNamespace(id="employee-123")

    with pytest.raises(HTTPException) as exc:
        auth.get_current_admin(user)

    assert exc.value.status_code == 403
    assert exc.value.detail == "Admin access required"
    client.table.assert_called_once_with("profiles")


def test_admin_profile_lookup_failure_denies_access(monkeypatch):
    client = profile_client(error=RuntimeError("database unavailable"))
    monkeypatch.setattr(auth, "supabase", client)
    user = SimpleNamespace(id="employee-123")

    with pytest.raises(HTTPException) as exc:
        auth.get_current_admin(user)

    assert exc.value.status_code == 403


def test_admin_role_allows_access(monkeypatch):
    client = profile_client({"role": "admin"})
    monkeypatch.setattr(auth, "supabase", client)
    user = SimpleNamespace(id="admin-123")

    assert auth.get_current_admin(user) is user
    client.table.assert_called_once_with("profiles")
    client.table.return_value.select.assert_called_once_with("role")
    client.table.return_value.select.return_value.eq.assert_called_once_with("id", "admin-123")
