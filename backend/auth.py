from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from typing import Optional

from supabase import create_client, Client

from config import SUPABASE_URL, SUPABASE_SECRET_KEY


supabase: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY)
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = __import__("fastapi").Depends(bearer_scheme),
):
    """Validate the Supabase access token and return its authenticated user."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Bearer token is required")

    try:
        response = supabase.auth.get_user(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Authentication failed")

    if not response.user:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    return response.user


def get_current_admin(user=__import__("fastapi").Depends(get_current_user)):
    """Require an authenticated user whose trusted profile role is admin."""
    try:
        response = (
            supabase.table("profiles")
            .select("role")
            .eq("id", user.id)
            .single()
            .execute()
        )
    except Exception:
        raise HTTPException(status_code=403, detail="Unable to verify admin access")

    profile = response.data
    if not profile or profile.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")

    return user
