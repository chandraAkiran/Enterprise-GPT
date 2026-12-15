from fastapi import (
    Header,
    HTTPException
)

from supabase import (
    create_client,
    Client
)

from config import (
    SUPABASE_URL,
    SUPABASE_SECRET_KEY
)


supabase: Client = create_client(
    SUPABASE_URL,
    SUPABASE_SECRET_KEY
)


# ---------------------------------------------------------
# Get currently logged-in user
# ---------------------------------------------------------
def get_current_user(
    authorization: str = Header(None)
):

    if not authorization:
        raise HTTPException(
            status_code=401,
            detail="Authorization header is missing"
        )

    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Invalid authorization format"
        )

    token = authorization.split(
        " ",
        1
    )[1]

    try:
        response = (
            supabase
            .auth
            .get_user(token)
        )

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Authentication failed"
        )

    if not response.user:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    return response.user


# ---------------------------------------------------------
# Get currently logged-in ADMIN
# ---------------------------------------------------------
def get_current_admin(
    authorization: str = Header(None)
):

    # First authenticate the user
    user = get_current_user(
        authorization=authorization
    )

    try:
        # Check role in profiles table
        response = (
            supabase
            .table("profiles")
            .select("role")
            .eq("id", user.id)
            .single()
            .execute()
        )

    except Exception:
        raise HTTPException(
            status_code=403,
            detail="Unable to verify admin access"
        )

    profile = response.data

    if not profile:
        raise HTTPException(
            status_code=403,
            detail="User profile not found"
        )

    if profile.get("role") != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    return user



# ---------------------------------------------------------
# Resolve the authenticated user's department access scope
# ---------------------------------------------------------
def get_user_access_scope(user):
    """
    Return the user's role and department from profiles.
    Admins have organization-wide access; employees are
    restricted to their assigned department.
    """
    try:
        response = (
            supabase
            .table("profiles")
            .select("role, department")
            .eq("id", user.id)
            .single()
            .execute()
        )
    except Exception:
        raise HTTPException(
            status_code=403,
            detail="Unable to verify department access. Ask an administrator to check your profile.",
        )

    profile = response.data or {}
    role = profile.get("role") or "user"
    department = (profile.get("department") or "").strip()

    if role != "admin" and not department:
        raise HTTPException(
            status_code=403,
            detail="Your account has no department assigned. Ask an administrator to assign your department.",
        )

    return {
        "role": role,
        "department": department or None,
        "is_admin": role == "admin",
    }
