import os
import uuid
import json
import time
import hashlib
from datetime import date as date_type, datetime, time as datetime_time, timezone

from telemetry import record_ai_usage
from config import GEMINI_MODEL, GEMINI_API_KEY, VECTOR_DIR

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    Depends,
    HTTPException,
    Form,
)

from fastapi.middleware.cors import (
    CORSMiddleware,
)

from fastapi.responses import (
    StreamingResponse,
)

from pydantic import BaseModel


# =====================================================
# PROJECT IMPORTS
# =====================================================

from auth import (
    supabase,
    get_current_user,
    get_current_admin,
)

from ingestion.pdf_loader import (
    extract_pdf_pages,
)

from ingestion.chunker import (
    create_chunks,
)

from rag.embeddings import (
    generate_embedding,
)

from rag.vector_store import (
    add_documents,
    delete_document,
    search_documents,
    collection,
)

from rag.rag_engine import (
    ask_question,
    stream_question,
)

from rag.agent import (
    ask_agent,
    stream_agent,
)


# =====================================================
# FASTAPI APP
# =====================================================

app = FastAPI(
    title="Enterprise GPT API",
    description=(
        "Enterprise AI Knowledge Assistant "
        "using RAG, LangChain Agents, "
        "multiple LLMs, ChromaDB and Supabase"
    ),
    version="1.0.0",
)


# =====================================================
# CORS
# =====================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "https://enterprise-gpt-self.vercel.app",
        "https://enterprise-gpt-git-feature-refe-9192c2-c9a9kiran-8761s-projects.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================================
# DOCUMENT DIRECTORY
# =====================================================

from pathlib import Path

DOCUMENT_DIR = Path("documents")
DOCUMENT_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = 20 * 1024 * 1024


# =====================================================
# REQUEST MODELS
# =====================================================

class ChatRequest(BaseModel):
    question: str
    provider: str = "gemini"
    department: str = "All Departments"
    conversation_history: list[dict] | None = None


class KnowledgeSearchRequest(BaseModel):
    query: str
    department: str = "All Departments"
    limit: int = 30


# =====================================================
# SUPPORTED LLM PROVIDERS
# =====================================================

SUPPORTED_PROVIDERS = {
    "gemini",
    "openai",
}


def telemetry_model(provider: str) -> str:
    """Return the configured model identifier for usage analytics."""
    return "gpt-5.4-mini" if provider == "openai" else GEMINI_MODEL



def fetch_all_rows(query, page_size: int = 1000):
    """Fetch every row from a Supabase query in bounded pages.

    Supabase/PostgREST applies a default row limit, so analytics must paginate
    to avoid silently undercounting larger enterprises.
    """
    rows = []
    offset = 0
    while True:
        result = query.range(offset, offset + page_size - 1).execute()
        page = result.data or []
        rows.extend(page)
        if len(page) < page_size:
            break
        offset += page_size
    return rows


def record_admin_audit(actor_id: str, action: str, target_type: str,
                       target_id: str, details: dict | None = None):
    """Persist admin governance activity without storing document contents."""
    try:
        supabase.table("admin_audit_logs").insert({
            "actor_id": actor_id,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "details": details or {},
        }).execute()
    except Exception as error:
        # Audit persistence is best-effort so an audit-table outage does not
        # turn an already-completed administrative action into a false failure.
        print("Admin audit log error:", str(error))


def validate_conversation_history(history: list[dict] | None) -> list[dict]:
    """Accept only recent plain-text user/assistant turns; never accept system/tool roles."""
    safe_messages = []
    for item in (history or [])[-10:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = item.get("content")
        if role not in {"user", "assistant"} or not isinstance(content, str):
            continue
        content = content.strip()
        if content:
            safe_messages.append({"role": role, "content": content[:4000]})
    return safe_messages


def validate_provider(
    provider: str,
):

    provider = (
        provider
        .lower()
        .strip()
    )

    if provider not in SUPPORTED_PROVIDERS:

        raise HTTPException(
            status_code=400,
            detail=(
                "Unsupported AI provider. "
                "Use 'gemini' or 'openai'."
            ),
        )

    return provider


# =====================================================
# ROOT
# =====================================================

@app.get("/")
def root():

    return {
        "message":
            "Enterprise GPT API is running"
    }


# =====================================================
# HEALTH CHECK
# =====================================================

@app.get("/health")
def health_check():

    return {
        "status": "healthy"
    }

# =====================================================
# ADMIN SYSTEM MONITORING
# =====================================================

@app.get("/admin/system-health")
def admin_system_health(admin=Depends(get_current_admin)):
    """Return dependency and document-index diagnostics for administrators."""
    checks = []
    started = time.perf_counter()

    try:
        supabase.table("profiles").select("id").limit(1).execute()
        checks.append({"name": "Supabase", "status": "healthy", "message": "Database query succeeded"})
    except Exception as error:
        checks.append({"name": "Supabase", "status": "error", "message": "Database query failed", "detail": str(error)[:240]})

    try:
        indexed_chunks = int(collection.count())
        document_rows = fetch_all_rows(
            supabase.table("documents").select("id,status,chunk_count,is_current")
        )
        current_ready = [
            row for row in document_rows
            if row.get("status") == "ready" and row.get("is_current", True) is not False
        ]
        expected_chunks = sum(int(row.get("chunk_count") or 0) for row in current_ready)
        failed_documents = sum(1 for row in document_rows if row.get("status") == "failed")
        processing_documents = sum(1 for row in document_rows if row.get("status") == "processing")
        indexed_rows = collection.get(include=["metadatas"])
        indexed_document_ids = sorted({
            str(metadata.get("document_id"))
            for metadata in (indexed_rows.get("metadatas") or [])
            if metadata and metadata.get("document_id")
        })
        expected_document_ids = sorted(str(row.get("id")) for row in current_ready)
        missing_document_ids = sorted(set(expected_document_ids) - set(indexed_document_ids))
        checks.append({
            "name": "Document indexing",
            "status": "healthy" if indexed_chunks == expected_chunks and not missing_document_ids else "warning",
            "message": "Indexed chunks compared with current ready documents",
            "indexed_chunks": indexed_chunks,
            "expected_chunks": expected_chunks,
            "ready_documents": len(current_ready),
            "processing_documents": processing_documents,
            "failed_documents": failed_documents,
            "missing_index_documents": len(missing_document_ids),
            "missing_document_ids": missing_document_ids[:20],
            "storage_path": str(VECTOR_DIR),
            "storage_path_exists": VECTOR_DIR.exists(),
            "storage_path_writable": os.access(str(VECTOR_DIR), os.W_OK),
            "storage_backend": "Local ChromaDB. Configure a Render Persistent Disk and set CHROMA_DB_PATH for durable storage.",
        })
    except Exception as error:
        checks.append({"name": "Document indexing", "status": "error", "message": "Unable to inspect document index", "detail": str(error)[:240]})

    checks.append({
        "name": "Gemini",
        "status": "configured" if GEMINI_API_KEY else "missing",
        "message": "API key configured; live inference not tested" if GEMINI_API_KEY else "GEMINI_API_KEY is not configured",
        "live_tested": False,
    })
    try:
        from llm.openai_llm import OPENAI_API_KEY
        openai_configured = bool(OPENAI_API_KEY)
    except Exception:
        openai_configured = False
    checks.append({
        "name": "OpenAI",
        "status": "configured" if openai_configured else "missing",
        "message": "API key configured; live inference not tested" if openai_configured else "OPENAI_API_KEY is not configured",
        "live_tested": False,
    })

    return {
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "backend": {"status": "healthy", "message": "Monitoring endpoint responded"},
        "duration_ms": round((time.perf_counter() - started) * 1000),
        "checks": checks,
    }


@app.post("/admin/system-health/reindex")
def reindex_missing_documents(admin=Depends(get_current_admin)):
    """Rebuild missing or incomplete vectors from the original PDFs in Supabase Storage."""
    results = []
    try:
        rows = fetch_all_rows(
            supabase.table("documents")
            .select("id,user_id,file_name,file_path,department,status,chunk_count,is_current")
        )
        ready = [
            row for row in rows
            if row.get("status") == "ready" and row.get("is_current", True) is not False
        ]
        indexed = collection.get(include=["metadatas"])
        indexed_counts = {}
        for metadata in indexed.get("metadatas") or []:
            if metadata and metadata.get("document_id"):
                key = str(metadata["document_id"])
                indexed_counts[key] = indexed_counts.get(key, 0) + 1

        candidates = [
            row for row in ready
            if indexed_counts.get(str(row["id"]), 0) != int(row.get("chunk_count") or 0)
        ]

        for document in candidates:
            document_id = str(document["id"])
            user_id = str(document["user_id"])
            file_path = None
            try:
                storage_path = document.get("file_path")
                if not storage_path:
                    raise ValueError("Original PDF storage path is missing")
                contents = bytes(supabase.storage.from_("documents").download(storage_path))
                if not contents.startswith(b"%PDF-"):
                    raise ValueError("Stored source is not a valid PDF")

                file_path = DOCUMENT_DIR / f"reindex_{user_id}_{document_id}_{Path(document.get('file_name') or 'document.pdf').name}"
                file_path.write_bytes(contents)
                pages = extract_pdf_pages(file_path)
                chunks = create_chunks(pages)
                if not chunks:
                    raise ValueError("No readable text could be extracted from the PDF")
                embeddings = [generate_embedding(chunk["text"]) for chunk in chunks]

                # Replace only this document's vectors after extraction and embedding succeed.
                delete_document(user_id=user_id, document_id=document_id)
                chunk_count = add_documents(
                    chunks=chunks,
                    embeddings=embeddings,
                    user_id=user_id,
                    document_id=document_id,
                    department=document.get("department") or "General",
                )
                supabase.table("documents").update({
                    "page_count": len(pages),
                    "chunk_count": chunk_count,
                    "processing_error": None,
                }).eq("id", document_id).execute()
                results.append({
                    "document_id": document_id,
                    "status": "reindexed",
                    "chunks": chunk_count,
                })
            except Exception as error:
                print(f"Admin reindex failed for {document_id}:", str(error))
                results.append({
                    "document_id": document_id,
                    "status": "error",
                    "message": str(error)[:240],
                })
            finally:
                if file_path and file_path.exists():
                    try:
                        file_path.unlink()
                    except Exception as cleanup_error:
                        print("Reindex temporary file cleanup error:", str(cleanup_error))

        succeeded = sum(1 for item in results if item["status"] == "reindexed")
        failed = len(results) - succeeded
        record_admin_audit(
            actor_id=str(admin.id),
            action="document_index_rebuild",
            target_type="document_index",
            target_id="current_ready_documents",
            details={"checked": len(candidates), "reindexed": succeeded, "failed": failed},
        )
        return {
            "message": "Document index rebuild completed",
            "checked": len(candidates),
            "reindexed": succeeded,
            "failed": failed,
            "results": results,
        }
    except HTTPException:
        raise
    except Exception as error:
        print("Admin document reindex error:", str(error))
        raise HTTPException(status_code=500, detail="Unable to rebuild the document index")


@app.post("/admin/system-health/providers/{provider}")
def test_ai_provider(provider: str, admin=Depends(get_current_admin)):
    """Run a small, administrator-triggered live model check."""
    provider = validate_provider(provider)
    started = time.perf_counter()
    try:
        from llm.provider import get_llm
        response = get_llm(provider).invoke("Reply with exactly: connection successful")
        content = getattr(response, "content", "")
        if isinstance(content, list):
            content = " ".join(str(item.get("text", "")) if isinstance(item, dict) else str(item) for item in content)
        if not str(content).strip():
            raise RuntimeError("The provider returned an empty response")
        return {
            "provider": provider,
            "status": "available",
            "message": "Live model request succeeded",
            "model": telemetry_model(provider),
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "tested_at": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as error:
        message = str(error).lower()
        if "429" in message or "quota" in message or "resource_exhausted" in message:
            category, friendly = "quota_or_rate_limit", "Provider quota or rate limit reached"
        elif "401" in message or "403" in message or "api key" in message or "unauthorized" in message:
            category, friendly = "authentication", "Provider authentication failed; check the API key and permissions"
        else:
            category, friendly = "connection_or_model", "Provider request failed; check provider availability and model access"
        return {
            "provider": provider,
            "status": "error",
            "message": friendly,
            "error_category": category,
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "tested_at": datetime.now(timezone.utc).isoformat(),
        }


# =====================================================
# GLOBAL KNOWLEDGE SEARCH
# =====================================================

@app.post("/search")
def global_knowledge_search(
    request: KnowledgeSearchRequest,
    user=Depends(get_current_user),
):
    query = request.query.strip()
    if len(query) < 2:
        raise HTTPException(status_code=400, detail="Enter at least 2 characters to search")
    if len(query) > 300:
        raise HTTPException(status_code=400, detail="Search query must be 300 characters or fewer")

    department = (request.department or "All Departments").strip()
    limit = max(1, min(int(request.limit or 30), 50))

    try:
        query_embedding = generate_embedding(query)
        results = search_documents(
            query_embedding=query_embedding,
            user_id=None,
            top_k=limit,
            department=department,
        )
        documents = (results.get("documents") or [[]])[0]
        metadatas = (results.get("metadatas") or [[]])[0]
        distances = (results.get("distances") or [[]])[0]
        matches = []
        for index, content in enumerate(documents):
            metadata = metadatas[index] if index < len(metadatas) else {}
            matches.append({
                "document_id": str(metadata.get("document_id") or ""),
                "source": str(metadata.get("source") or "Uploaded document"),
                "page": int(metadata.get("page") or 1),
                "department": str(metadata.get("department") or "General"),
                "snippet": str(content or "")[:900],
                "distance": distances[index] if index < len(distances) else None,
            })
        return {"matches": matches}
    except HTTPException:
        raise
    except Exception as error:
        print("Global knowledge search error:", str(error))
        raise HTTPException(status_code=500, detail="Unable to search company knowledge right now")


# =====================================================
# EMPLOYEE PROFILE AND ADMIN ROLE MANAGEMENT
# =====================================================

class ProfileUpdate(BaseModel):
    name: str | None = None
    department: str | None = None
    job_title: str | None = None


class RoleUpdate(BaseModel):
    role: str


@app.get("/profile")
def get_profile(user=Depends(get_current_user)):
    try:
        result = (
            supabase.table("profiles")
            .select("id, email, role, name, department, job_title, created_at")
            .eq("id", str(user.id))
            .single()
            .execute()
        )
        return {"profile": result.data}
    except Exception as error:
        print("Get profile error:", str(error))
        raise HTTPException(status_code=404, detail="Profile not found")


@app.patch("/profile")
def update_profile(
    request: ProfileUpdate,
    user=Depends(get_current_user),
):
    updates = request.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if value is not None and len(value.strip()) > 120:
            raise HTTPException(
                status_code=400,
                detail=f"{field.replace('_', ' ').title()} must be 120 characters or fewer",
            )
        if value is not None:
            updates[field] = value.strip() or None

    if not updates:
        raise HTTPException(status_code=400, detail="No profile fields supplied")

    try:
        result = (
            supabase.table("profiles")
            .update(updates)
            .eq("id", str(user.id))
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Profile not found")
        return {"profile": result.data[0]}
    except HTTPException:
        raise
    except Exception as error:
        print("Update profile error:", str(error))
        raise HTTPException(status_code=500, detail="Failed to update profile")


@app.get("/admin/employees")
def admin_get_employees(admin=Depends(get_current_admin)):
    try:
        employees = fetch_all_rows(
            supabase.table("profiles")
            .select("id, email, role, name, department, job_title, created_at")
            .order("created_at", desc=True)
        )
        return {"employees": employees}
    except Exception as error:
        print("Admin employee list error:", str(error))
        raise HTTPException(status_code=500, detail="Failed to load employees")


@app.patch("/admin/employees/{employee_id}/role")
def admin_update_employee_role(
    employee_id: str,
    request: RoleUpdate,
    admin=Depends(get_current_admin),
):
    new_role = request.role.strip().lower()
    if new_role not in {"user", "admin"}:
        raise HTTPException(status_code=400, detail="Role must be 'user' or 'admin'")

    if employee_id == str(admin.id) and new_role != "admin":
        raise HTTPException(status_code=400, detail="You cannot remove your own admin role")

    try:
        previous = (
            supabase.table("profiles")
            .select("id, role")
            .eq("id", employee_id)
            .maybe_single()
            .execute()
        )
        if not previous.data:
            raise HTTPException(status_code=404, detail="Employee not found")

        old_role = previous.data.get("role")
        result = (
            supabase.table("profiles")
            .update({"role": new_role})
            .eq("id", employee_id)
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Employee not found")

        if old_role != new_role:
            record_admin_audit(
                actor_id=str(admin.id),
                action="employee_role_changed",
                target_type="employee",
                target_id=employee_id,
                details={"from_role": old_role, "to_role": new_role},
            )
        return {"employee": result.data[0]}
    except HTTPException:
        raise
    except Exception as error:
        print("Admin role update error:", str(error))
        raise HTTPException(status_code=500, detail="Failed to update employee role")



# =====================================================
# DOCUMENT VERSION HELPERS
# =====================================================

def activate_document_version(document):
    """Make a successfully indexed version current and remove sibling vectors from retrieval."""
    document_id = str(document["id"])
    group_id = str(document["document_group_id"])
    siblings = fetch_all_rows(
        supabase.table("documents")
        .select("id,user_id")
        .eq("document_group_id", group_id)
        .neq("id", document_id)
    )
    for sibling in siblings:
        delete_document(user_id=str(sibling["user_id"]), document_id=str(sibling["id"]))
    if siblings:
        supabase.table("documents").update({"is_current": False}).eq(
            "document_group_id", group_id
        ).neq("id", document_id).execute()
    supabase.table("documents").update({"is_current": True}).eq("id", document_id).execute()


# =====================================================
# UPLOAD DOCUMENT
# =====================================================

@app.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    department: str = Form("General"),
    document_name: str = Form(""),
    document_type: str = Form("Other"),
    access_level: str = Form("Company"),
    effective_date: str = Form(""),
    description: str = Form(""),
    parent_document_id: str = Form(None),
    user=Depends(get_current_user),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="File name is missing")

    original_filename = Path(file.filename).name
    if not original_filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")

    normalized_department = (department or "General").strip() or "General"
    normalized_type = (document_type or "Other").strip()
    normalized_access = (access_level or "Company").strip()
    if len(normalized_department) > 80:
        raise HTTPException(status_code=400, detail="Department must be 80 characters or fewer")
    if normalized_type not in {"SOP", "Policy", "Process", "Guide", "Report", "Manual", "Other"}:
        raise HTTPException(status_code=400, detail="Choose a valid document type")
    if normalized_access not in {"Company", "Department", "Restricted"}:
        raise HTTPException(status_code=400, detail="Choose a valid access metadata value")
    if len((document_name or "").strip()) > 160:
        raise HTTPException(status_code=400, detail="Document name must be 160 characters or fewer")
    if len(description or "") > 1000:
        raise HTTPException(status_code=400, detail="Description must be 1,000 characters or fewer")
    if effective_date:
        try:
            date_type.fromisoformat(effective_date)
        except ValueError:
            raise HTTPException(status_code=400, detail="Effective date must use YYYY-MM-DD format")

    user_id = str(user.id)
    document_id = str(uuid.uuid4())
    contents = await file.read()

    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded PDF is empty")
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="PDF exceeds the 20 MB upload limit")
    if not contents.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="The selected file is not a valid PDF")

    file_hash = hashlib.sha256(contents).hexdigest()
    try:
        duplicate = supabase.table("documents").select("id").eq("file_hash", file_hash).limit(1).execute()
        if duplicate.data:
            raise HTTPException(status_code=409, detail="This exact PDF has already been uploaded. Open the existing document instead.")
    except HTTPException:
        raise
    except Exception as error:
        print("Duplicate check error:", str(error))
        raise HTTPException(status_code=500, detail="Could not verify whether this PDF is a duplicate")

    document_group_id = document_id
    version_number = 1
    if parent_document_id:
        parent_result = (supabase.table("documents").select("*")
            .eq("id", parent_document_id).maybe_single().execute())
        parent = parent_result.data
        if not parent:
            raise HTTPException(status_code=404, detail="Original document not found")
        if str(parent.get("user_id")) != user_id:
            raise HTTPException(status_code=403, detail="Only the original uploader can add a new version")
        if not parent.get("is_current", True):
            raise HTTPException(status_code=409, detail="Select the current version to upload a revision")
        document_group_id = str(parent.get("document_group_id") or parent["id"])
        versions = fetch_all_rows(
            supabase.table("documents").select("version_number")
            .eq("document_group_id", document_group_id)
        )
        version_number = max([int(v.get("version_number") or 1) for v in versions] or [1]) + 1
        # Keep the original document's classification when creating a revision.
        normalized_department = parent.get("department") or normalized_department
        normalized_type = parent.get("document_type") or normalized_type
        normalized_access = parent.get("access_level") or normalized_access
        document_name = parent.get("document_name") or document_name
        description = parent.get("description") or description

    storage_path = f"{user_id}/{document_id}_{original_filename}"
    safe_filename = f"{user_id}_{document_id}_{original_filename}"
    file_path = DOCUMENT_DIR / safe_filename

    storage_uploaded = False
    db_created = False

    try:
        with open(file_path, "wb") as output_file:
            output_file.write(contents)

        supabase.storage.from_("documents").upload(
            path=storage_path,
            file=contents,
            file_options={"content-type": "application/pdf"},
        )
        storage_uploaded = True

        supabase.table("documents").insert({
            "id": document_id,
            "user_id": user_id,
            "file_name": original_filename,
            "document_name": (document_name or original_filename).strip(),
            "file_path": storage_path,
            "department": normalized_department,
            "document_type": normalized_type,
            "access_level": normalized_access,
            "effective_date": effective_date or None,
            "description": (description or "").strip() or None,
            "status": "processing",
            "file_hash": file_hash,
            "processing_error": None,
            "document_group_id": document_group_id,
            "version_number": version_number,
            "is_current": False,
        }).execute()
        db_created = True

        pages = extract_pdf_pages(file_path)
        chunks = create_chunks(pages)

        if not chunks:
            raise ValueError("No text could be extracted from the PDF")

        embeddings = []
        for chunk in chunks:
            embeddings.append(generate_embedding(chunk["text"]))

        chunk_count = add_documents(
            chunks=chunks,
            embeddings=embeddings,
            user_id=user_id,
            document_id=document_id,
            department=normalized_department,
        )

        supabase.table("documents").update({
            "page_count": len(pages),
            "chunk_count": chunk_count,
            "status": "ready",
            "processing_error": None,
        }).eq("id", document_id).eq("user_id", user_id).execute()
        activate_document_version({"id": document_id, "document_group_id": document_group_id})
        record_admin_audit(
            actor_id=user_id,
            action="document_version_uploaded" if version_number > 1 else "document_uploaded",
            target_type="document",
            target_id=document_id,
            details={
                "document_name": (document_name or original_filename).strip(),
                "file_name": original_filename,
                "department": normalized_department,
                "version_number": version_number,
                "document_group_id": document_group_id,
                "page_count": len(pages),
                "chunk_count": chunk_count,
            },
        )

        return {
            "message": "Document version uploaded successfully" if version_number > 1 else "Document uploaded successfully",
            "version_number": version_number,
            "document_id": document_id,
            "file_name": original_filename,
            "pages": len(pages),
            "chunks": chunk_count,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Upload error:", str(error))

        if db_created:
            try:
                supabase.table("documents").update({
                    "status": "failed",
                    "processing_error": str(error)[:500],
                }).eq("id", document_id).eq("user_id", user_id).execute()
            except Exception as db_error:
                print("Database cleanup error:", str(db_error))

        # Keep the source PDF in private storage so indexing can be retried.

        raise HTTPException(status_code=500, detail="Document upload or processing failed. Please try again later.",
)

    finally:
        if file_path.exists():
            try:
                file_path.unlink()
            except Exception as cleanup_error:
                print("Temporary file cleanup error:", str(cleanup_error))



# =====================================================
# RETRY FAILED DOCUMENT PROCESSING
# =====================================================

@app.post("/documents/{document_id}/retry")
def retry_document_processing(document_id: str, user=Depends(get_current_user)):
    user_id = str(user.id)
    try:
        result = (supabase.table("documents").select("*")
            .eq("id", document_id).eq("user_id", user_id)
            .maybe_single().execute())
        document = result.data
        if not document:
            raise HTTPException(status_code=404, detail="Document not found or you do not own this document")
        if document.get("status") != "failed":
            raise HTTPException(status_code=409, detail="Only failed documents can be retried")
        storage_path = document.get("file_path")
        if not storage_path:
            raise HTTPException(status_code=422, detail="The original PDF is unavailable. Upload the document again.")

        contents = bytes(supabase.storage.from_("documents").download(storage_path))
        if not contents.startswith(b"%PDF-"):
            raise HTTPException(status_code=422, detail="The stored source is not a valid PDF. Upload it again.")

        safe_filename = f"{user_id}_{document_id}_{Path(document['file_name']).name}"
        file_path = DOCUMENT_DIR / safe_filename
        file_path.write_bytes(contents)
        try:
            supabase.table("documents").update({"status": "processing", "processing_error": None}).eq("id", document_id).eq("user_id", user_id).execute()
            pages = extract_pdf_pages(file_path)
            chunks = create_chunks(pages)
            if not chunks:
                raise ValueError("No readable text could be extracted from this PDF.")
            embeddings = [generate_embedding(chunk["text"]) for chunk in chunks]
            delete_document(user_id=user_id, document_id=document_id)
            chunk_count = add_documents(chunks=chunks, embeddings=embeddings, user_id=user_id,
                document_id=document_id, department=document.get("department") or "General")
            supabase.table("documents").update({
                "page_count": len(pages), "chunk_count": chunk_count,
                "status": "ready", "processing_error": None,
            }).eq("id", document_id).eq("user_id", user_id).execute()
            activate_document_version(document)
            record_admin_audit(
                actor_id=user_id,
                action="document_processing_retry_succeeded",
                target_type="document",
                target_id=document_id,
                details={
                    "document_name": document.get("document_name") or document.get("file_name"),
                    "version_number": document.get("version_number") or 1,
                    "page_count": len(pages),
                    "chunk_count": chunk_count,
                },
            )
            return {"message": "Document processed successfully", "document_id": document_id,
                "pages": len(pages), "chunks": chunk_count, "status": "ready"}
        except Exception as error:
            supabase.table("documents").update({
                "status": "failed", "processing_error": str(error)[:500],
            }).eq("id", document_id).eq("user_id", user_id).execute()
            record_admin_audit(
                actor_id=user_id,
                action="document_processing_retry_failed",
                target_type="document",
                target_id=document_id,
                details={
                    "document_name": document.get("document_name") or document.get("file_name"),
                    "version_number": document.get("version_number") or 1,
                    "error_category": type(error).__name__,
                },
            )
            raise HTTPException(status_code=500, detail="Document processing failed. Please check the document and try again.")
        finally:
            if file_path.exists():
                file_path.unlink()
    except HTTPException:
        raise
    except Exception as error:
        print("Document retry error:", str(error))
        raise HTTPException(status_code=500, detail="Could not retry document processing. Check backend logs and storage availability.")


# =====================================================
# NORMAL RAG CHAT
# =====================================================

@app.post("/chat")
def chat(
    request: ChatRequest,
    user=Depends(get_current_user),
):

    user_id = str(
        user.id
    )


    # -------------------------------------------------
    # Validate question
    # -------------------------------------------------

    if not request.question.strip():

        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty",
        )


    started_at = time.perf_counter()
    try:

        # ---------------------------------------------
        # Ask RAG engine
        # ---------------------------------------------

        result = ask_question(
            question=request.question,
            user_id=user_id,
        )
        usage = result.get("usage") if isinstance(result, dict) else None
        record_ai_usage(
            user_id=user_id,
            route="/chat",
            provider="gemini",
            model=telemetry_model("gemini"),
            latency_ms=int((time.perf_counter() - started_at) * 1000),
            status="success",
            usage=usage,
        )
        return result


    except HTTPException:

        raise


    except Exception as error:

        print(
            "Chat error:",
            str(error),
        )
        record_ai_usage(
            user_id=user_id,
            route="/chat",
            provider="gemini",
            model=telemetry_model("gemini"),
            latency_ms=int((time.perf_counter() - started_at) * 1000),
            status="failure",
            usage=None,
            error_category=type(error).__name__,
        )

        raise HTTPException(
            status_code=500,
            detail="Failed to generate answer",
        )


# =====================================================
# STREAMING RAG CHAT
# =====================================================

@app.post("/chat/stream")
def chat_stream(
    request: ChatRequest,
    user=Depends(get_current_user),
):

    user_id = str(
        user.id
    )


    # -------------------------------------------------
    # Validate question
    # -------------------------------------------------

    if not request.question.strip():

        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty",
        )


    # -------------------------------------------------
    # Convert RAG events to NDJSON
    # -------------------------------------------------

    def generate():
        started_at = time.perf_counter()
        had_error = False
        completed = False

        try:
            response_stream = stream_question(
                question=request.question,
                user_id=user_id,
            )

            for event in response_stream:
                if isinstance(event, dict) and event.get("type") == "error":
                    had_error = True

                json_event = json.dumps(event, ensure_ascii=False)
                yield json_event + "\n"

            completed = True

        except Exception as error:
            print("Streaming error:", str(error))
            error_event = {
                "type": "error",
                "message": "Failed to generate answer",
            }
            yield json.dumps(error_event, ensure_ascii=False) + "\n"

        finally:
            record_ai_usage(
                user_id=user_id,
                route="/chat/stream",
                provider="gemini",
                model=telemetry_model("gemini"),
                latency_ms=int((time.perf_counter() - started_at) * 1000),
                status="success" if completed and not had_error else "failure",
                usage=None,
                error_category="StreamingError" if not completed or had_error else None,
            )


    return StreamingResponse(
        generate(),
        media_type="application/x-ndjson",
        headers={
            "Cache-Control":
                "no-cache",

            "X-Accel-Buffering":
                "no",
        },
    )


# =====================================================
# AGENT CHAT
# =====================================================

@app.post("/agent/chat")
def agent_chat(
    request: ChatRequest,
    user=Depends(get_current_user),
):

    user_id = str(
        user.id
    )


    # -------------------------------------------------
    # Validate question
    # -------------------------------------------------

    if not request.question.strip():

        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty",
        )


    # -------------------------------------------------
    # Validate LLM provider
    # -------------------------------------------------

    provider = validate_provider(
        request.provider
    )


    started_at = time.perf_counter()
    try:

        # ---------------------------------------------
        # Ask Agent
        # ---------------------------------------------

        result = ask_agent(
            question=request.question,
            user_id=user_id,
            provider=provider,
            department=request.department,
            conversation_history=validate_conversation_history(request.conversation_history),
        )
        record_ai_usage(
            user_id=user_id,
            route="/agent/chat",
            provider=provider,
            model=telemetry_model(provider),
            latency_ms=int((time.perf_counter() - started_at) * 1000),
            status="success",
            usage=result.get("usage") if isinstance(result, dict) else None,
        )
        return result


    except HTTPException:

        raise


    except Exception as error:

        print(
            "Agent chat error:",
            str(error),
        )
        record_ai_usage(
            user_id=user_id,
            route="/agent/chat",
            provider=provider,
            model=telemetry_model(provider),
            latency_ms=int((time.perf_counter() - started_at) * 1000),
            status="failure",
            usage=None,
            error_category=type(error).__name__,
        )
        error_message = str(error)


        # ---------------------------------------------
        # API quota / credit error
        # ---------------------------------------------

        if (
            "429" in error_message
            or
            "RESOURCE_EXHAUSTED"
            in error_message
            or
            "quota" in error_message.lower()
            or
            "insufficient_quota"
            in error_message.lower()
            or
            "credit_balance_exhausted"
            in error_message.lower()
        ):

            raise HTTPException(
                status_code=429,
                detail=(
                    "The selected AI provider "
                    "has reached its API quota "
                    "or credit limit."
                ),
            )


        # ---------------------------------------------
        # Temporary provider error
        # ---------------------------------------------

        if (
            "503" in error_message
            or
            "UNAVAILABLE"
            in error_message
            or
            "high demand"
            in error_message.lower()
        ):

            raise HTTPException(
                status_code=503,
                detail=(
                    "The selected AI provider "
                    "is temporarily unavailable."
                ),
            )


        # ---------------------------------------------
        # Other error
        # ---------------------------------------------

        raise HTTPException(
            status_code=500,
            detail=(
                "Failed to generate "
                "agent response"
            ),
        )


# =====================================================
# AGENT STREAMING CHAT
# =====================================================

@app.post("/agent/chat/stream")
def agent_chat_stream(
    request: ChatRequest,
    user=Depends(get_current_user),
):

    user_id = str(
        user.id
    )


    # -------------------------------------------------
    # Validate question
    # -------------------------------------------------

    if not request.question.strip():

        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty",
        )


    # -------------------------------------------------
    # Validate LLM provider
    # -------------------------------------------------

    provider = validate_provider(
        request.provider
    )


    # -------------------------------------------------
    # Generate NDJSON stream
    # -------------------------------------------------

    def generate():
        started_at = time.perf_counter()
        had_error = False
        completed = False

        try:
            response_stream = stream_agent(
                question=request.question,
                user_id=user_id,
                provider=provider,
                department=request.department,
                conversation_history=validate_conversation_history(request.conversation_history),
            )

            for event in response_stream:
                if isinstance(event, dict) and event.get("type") == "error":
                    had_error = True

                json_event = json.dumps(event, ensure_ascii=False)
                yield json_event + "\n"

            completed = True

        except Exception as error:
            print("Agent streaming endpoint error:", str(error))
            error_event = {
                "type": "error",
                "message": "Failed to generate Agent response",
            }
            yield json.dumps(error_event, ensure_ascii=False) + "\n"

        finally:
            record_ai_usage(
                user_id=user_id,
                route="/agent/chat/stream",
                provider=provider,
                model=telemetry_model(provider),
                latency_ms=int((time.perf_counter() - started_at) * 1000),
                status="success" if completed and not had_error else "failure",
                usage=None,
                error_category="StreamingError" if not completed or had_error else None,
            )


    return StreamingResponse(
        generate(),
        media_type="application/x-ndjson",
        headers={
            "Cache-Control":
                "no-cache",

            "X-Accel-Buffering":
                "no",
        },
    )


# =====================================================
# GET USER DOCUMENTS
# =====================================================

@app.get("/documents")
def get_documents(
    user=Depends(get_current_user),
):

    user_id = str(
        user.id
    )


    try:

        documents = fetch_all_rows(
            supabase.table("documents")
            .select("*")
            .order("created_at", desc=True)
        )

        return {"documents": documents}


    except Exception as error:

        print(
            "Get documents error:",
            str(error),
        )


        raise HTTPException(
            status_code=500,
            detail="Failed to load documents",
        )



# =====================================================
# DELETE USER DOCUMENT
# =====================================================

@app.delete("/documents/{document_id}")
def delete_user_document(
    document_id: str,
    user=Depends(get_current_admin),
):
    try:
        # ---------------------------------------------
        # Find document (any employee's document)
        # ---------------------------------------------

        result = (
            supabase
            .table("documents")
            .select("*")
            .eq("id", document_id)
            .execute()
        )

        documents = result.data or []

        if not documents:
            raise HTTPException(
                status_code=404,
                detail="Document not found",
            )

        document = documents[0]
        document_owner_id = str(document["user_id"])

        # ---------------------------------------------
        # Delete vectors belonging to document owner
        # ---------------------------------------------

        delete_document(
            user_id=document_owner_id,
            document_id=document_id,
        )

        # ---------------------------------------------
        # Delete PDF from Supabase Storage
        # ---------------------------------------------

        storage_path = document.get("file_path")

        if storage_path:
            supabase.storage.from_("documents").remove([
                storage_path
            ])

        # ---------------------------------------------
        # Delete database record
        # ---------------------------------------------

        (
            supabase
            .table("documents")
            .delete()
            .eq("id", document_id)
            .execute()
        )

        # ---------------------------------------------
        # Record admin audit event
        # ---------------------------------------------

        record_admin_audit(
            actor_id=str(user.id),
            action="document_deleted",
            target_type="document",
            target_id=document_id,
            details={
                "document_name": (
                    document.get("document_name")
                    or document.get("file_name")
                ),
                "owner_id": document_owner_id,
            },
        )

        return {
            "message": "Document deleted successfully"
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Delete document error:", str(error))

        raise HTTPException(
            status_code=500,
            detail="Failed to delete document",
        )


# =====================================================
# DASHBOARD
# =====================================================

@app.get("/dashboard")
def dashboard(
    user=Depends(get_current_user),
):

    user_id = str(
        user.id
    )


    try:

        # ---------------------------------------------
        # User documents
        # ---------------------------------------------

        documents_result = (
            supabase
            .table("documents")
            .select(
                "id",
                count="exact"
            )
            .eq(
                "user_id",
                user_id
            )
            .execute()
        )


        # ---------------------------------------------
        # User chat sessions
        # ---------------------------------------------

        sessions_result = (
            supabase
            .table("chat_sessions")
            .select(
                "id",
                count="exact"
            )
            .eq(
                "user_id",
                user_id
            )
            .execute()
        )


        # ---------------------------------------------
        # User chat messages
        # ---------------------------------------------

        messages_result = (
            supabase
            .table("chat_messages")
            .select(
                "id",
                count="exact"
            )
            .eq(
                "user_id",
                user_id
            )
            .execute()
        )


        return {
            "documents":
                documents_result.count or 0,

            "chat_sessions":
                sessions_result.count or 0,

            "chat_messages":
                messages_result.count or 0,
        }


    except Exception as error:

        print(
            "Dashboard error:",
            str(error),
        )


        raise HTTPException(
            status_code=500,
            detail="Failed to load dashboard",
        )


# =====================================================
# ADMIN - GET ALL DOCUMENTS
# =====================================================

@app.get("/admin/documents")
def admin_get_documents(
    admin=Depends(
        get_current_admin
    ),
):

    try:

        documents = fetch_all_rows(
            supabase.table("documents")
            .select("*")
            .order("created_at", desc=True)
        )

        return {"documents": documents}


    except Exception as error:

        print(
            "Admin get documents error:",
            str(error),
        )


        raise HTTPException(
            status_code=500,
            detail=(
                "Failed to load "
                "admin documents"
            ),
        )


# =====================================================
# ADMIN - DEPARTMENT ANALYTICS
# =====================================================

@app.get("/admin/analytics")
def admin_department_analytics(
    user=Depends(get_current_admin),
):
    """Aggregate enterprise-wide document and chat usage metrics."""
    try:
        documents = fetch_all_rows(
            supabase.table("documents")
            .select("id, department, status, page_count, chunk_count, created_at")
        )

        sessions = fetch_all_rows(
            supabase.table("chat_sessions")
            .select("id, created_at, user_id")
        )
        messages_result = (
            supabase.table("chat_messages")
            .select("id", count="exact")
            .execute()
        )

        departments = {}
        total_pages = 0
        total_chunks = 0
        status_counts = {"ready": 0, "processing": 0, "failed": 0, "other": 0}

        for document in documents:
            department = (document.get("department") or "General").strip() or "General"
            bucket = departments.setdefault(department, {
                "department": department,
                "documents": 0,
                "pages": 0,
                "chunks": 0,
            })
            pages = int(document.get("page_count") or 0)
            chunks = int(document.get("chunk_count") or 0)
            bucket["documents"] += 1
            bucket["pages"] += pages
            bucket["chunks"] += chunks
            total_pages += pages
            total_chunks += chunks

            status = (document.get("status") or "other").lower()
            status_counts[status if status in status_counts else "other"] += 1

        department_rows = sorted(
            departments.values(),
            key=lambda item: (-item["documents"], item["department"].lower()),
        )

        # Aggregate persisted chat sessions into a daily activity series.
        # This reports session counts only; token/cost/latency metrics are not
        # inferred because those events are not currently persisted.
        from datetime import datetime, timedelta, timezone
        today = datetime.now(timezone.utc).date()
        usage_by_day = []
        for days_ago in range(13, -1, -1):
            day = today - timedelta(days=days_ago)
            count_for_day = 0
            for session in sessions:
                created_at = session.get("created_at")
                if not created_at:
                    continue
                try:
                    session_day = datetime.fromisoformat(
                        created_at.replace("Z", "+00:00")
                    ).date()
                    if session_day == day:
                        count_for_day += 1
                except (TypeError, ValueError):
                    continue
            usage_by_day.append({
                "date": day.isoformat(),
                "sessions": count_for_day,
            })

        active_chat_users = len({
            session.get("user_id")
            for session in sessions
            if session.get("user_id")
        })

        recent_documents = sorted(
            documents,
            key=lambda item: item.get("created_at") or "",
            reverse=True,
        )[:8]

        return {
            "totals": {
                "documents": len(documents),
                "departments": len(department_rows),
                "pages": total_pages,
                "chunks": total_chunks,
                "chat_sessions": len(sessions),
                "chat_messages": messages_result.count or 0,
                "active_chat_users": active_chat_users,
            },
            "status_counts": status_counts,
            "departments": department_rows,
            "usage_by_day": usage_by_day,
            "recent_documents": recent_documents,
        }
    except Exception as error:
        print("Admin analytics error:", str(error))
        raise HTTPException(
            status_code=500,
            detail="Failed to load department analytics",
        )


# =====================================================
# ADMIN - AI REQUEST TELEMETRY
# =====================================================

@app.get("/admin/ai-usage")
def admin_ai_usage(user=Depends(get_current_admin)):
    """Return persisted AI request, latency, and provider token metrics."""
    try:
        from datetime import datetime, timedelta, timezone

        since = datetime.now(timezone.utc) - timedelta(days=29)
        events = fetch_all_rows(
            supabase.table("ai_usage_events")
            .select("created_at, route, provider, status, latency_ms, input_tokens, output_tokens, total_tokens")
            .gte("created_at", since.isoformat())
            .order("created_at", desc=True)
        )
        daily = {}
        provider_counts = {}
        route_counts = {}
        successful = 0
        failed = 0
        latency_values = []
        input_values = []
        output_values = []
        total_values = []

        for event in events:
            provider = event.get("provider") or "unknown"
            bucket = provider_counts.setdefault(provider, {
                "provider": provider, "requests": 0, "success": 0, "failure": 0
            })
            bucket["requests"] += 1

            route = event.get("route") or "unknown"
            route_bucket = route_counts.setdefault(route, {
                "route": route, "requests": 0, "success": 0, "failure": 0
            })
            route_bucket["requests"] += 1

            if event.get("status") == "success":
                successful += 1
                bucket["success"] += 1
                route_bucket["success"] += 1
            else:
                failed += 1
                bucket["failure"] += 1
                route_bucket["failure"] += 1

            if event.get("latency_ms") is not None:
                latency_values.append(int(event["latency_ms"]))
            for field, target in (
                ("input_tokens", input_values),
                ("output_tokens", output_values),
                ("total_tokens", total_values),
            ):
                if event.get(field) is not None:
                    target.append(int(event[field]))

            created_at = event.get("created_at")
            if created_at:
                try:
                    day = datetime.fromisoformat(created_at.replace("Z", "+00:00")).date()
                    if day >= since.date():
                        key = day.isoformat()
                        daily[key] = daily.get(key, 0) + 1
                except (TypeError, ValueError):
                    pass

        daily_usage = []
        for offset in range(29, -1, -1):
            day = (datetime.now(timezone.utc).date() - timedelta(days=offset)).isoformat()
            daily_usage.append({"date": day, "requests": daily.get(day, 0)})

        return {
            "totals": {
                "requests": len(events),
                "success": successful,
                "failure": failed,
                "average_latency_ms": round(sum(latency_values) / len(latency_values), 1) if latency_values else None,
                "input_tokens": sum(input_values) if input_values else None,
                "output_tokens": sum(output_values) if output_values else None,
                "total_tokens": sum(total_values) if total_values else None,
                "requests_with_token_usage": len(total_values),
            },
            "daily_usage": daily_usage,
            "providers": sorted(provider_counts.values(), key=lambda item: item["requests"], reverse=True),
            "routes": sorted(route_counts.values(), key=lambda item: item["requests"], reverse=True),
        }
    except Exception as error:
        print("Admin AI usage analytics error:", str(error))
        raise HTTPException(status_code=500, detail="Failed to load AI usage analytics")




# =====================================================
# =====================================================
# ADMIN - EMPLOYEE ACTIVITY ANALYTICS
# =====================================================


# =====================================================
# ADMIN - AI ANSWER FEEDBACK ANALYTICS
# =====================================================

@app.get("/admin/answer-feedback")
def admin_answer_feedback(user=Depends(get_current_admin)):
    """Aggregate assistant answer feedback for the last 30 days."""
    try:
        from datetime import datetime, timedelta, timezone
        today = datetime.now(timezone.utc).date()
        since = datetime.now(timezone.utc) - timedelta(days=29)
        messages = fetch_all_rows(
            supabase.table("chat_messages")
            .select("user_id, feedback, created_at")
            .eq("role", "assistant")
            .gte("created_at", since.isoformat())
            .order("created_at", desc=True)
        )
        profiles = fetch_all_rows(supabase.table("profiles").select("id, department"))
        departments_by_user = {
            str(profile.get("id")): profile.get("department") or "Unassigned"
            for profile in profiles
        }
        totals = {"helpful": 0, "not_helpful": 0, "no_feedback": 0, "responses": len(messages)}
        daily, departments = {}, {}
        for message in messages:
            feedback = message.get("feedback")
            if feedback not in ("helpful", "not_helpful"):
                feedback = "no_feedback"
            totals[feedback] += 1
            department = departments_by_user.get(str(message.get("user_id")), "Unassigned")
            bucket = departments.setdefault(department, {
                "department": department, "helpful": 0, "not_helpful": 0,
                "no_feedback": 0, "responses": 0
            })
            bucket[feedback] += 1
            bucket["responses"] += 1
            created_at = message.get("created_at")
            if created_at:
                try:
                    day = datetime.fromisoformat(created_at.replace("Z", "+00:00")).date().isoformat()
                    day_bucket = daily.setdefault(day, {"date": day, "helpful": 0, "not_helpful": 0})
                    if feedback in ("helpful", "not_helpful"):
                        day_bucket[feedback] += 1
                except (TypeError, ValueError):
                    pass
        daily_feedback = []
        for offset in range(29, -1, -1):
            day = (today - timedelta(days=offset)).isoformat()
            daily_feedback.append(daily.get(day, {"date": day, "helpful": 0, "not_helpful": 0}))
        rated = totals["helpful"] + totals["not_helpful"]
        return {
            "period_days": 30, "start_date": since.date().isoformat(), "end_date": today.isoformat(),
            "totals": {**totals, "rated_responses": rated,
                       "positive_rate": round(totals["helpful"] / rated * 100, 1) if rated else None},
            "daily_feedback": daily_feedback,
            "departments": sorted(departments.values(), key=lambda item: item["responses"], reverse=True),
        }
    except Exception as error:
        print("Admin answer feedback analytics error:", str(error))
        raise HTTPException(status_code=500, detail="Failed to load answer feedback analytics")


@app.get("/admin/employee-activity")
def admin_employee_activity(
    start_date: str | None = None,
    end_date: str | None = None,
    admin=Depends(get_current_admin),
):
    """Return per-employee operational activity for a requested date range (default: last 30 days)."""
    try:
        from datetime import datetime, timedelta, timezone
        today = datetime.now(timezone.utc).date()
        parsed_start = date_type.fromisoformat(start_date) if start_date else today - timedelta(days=29)
        parsed_end = date_type.fromisoformat(end_date) if end_date else today
        if parsed_start > parsed_end:
            raise HTTPException(status_code=400, detail="Start date must be on or before end date")
        since = datetime.combine(parsed_start, datetime_time.min, tzinfo=timezone.utc).isoformat()
        until = datetime.combine(parsed_end, datetime_time.max, tzinfo=timezone.utc).isoformat()
        profiles = fetch_all_rows(supabase.table("profiles").select("id, email, name, department, job_title, role").order("email"))
        documents = fetch_all_rows(supabase.table("documents").select("user_id, created_at").gte("created_at", since).lte("created_at", until))
        sessions = fetch_all_rows(supabase.table("chat_sessions").select("user_id, created_at").gte("created_at", since).lte("created_at", until))
        events = fetch_all_rows(supabase.table("ai_usage_events").select("user_id, created_at, status, total_tokens").gte("created_at", since).lte("created_at", until))
        activity = {}
        for profile in profiles:
            employee_id = profile["id"]
            activity[employee_id] = {
                "user_id": employee_id, "name": profile.get("name") or profile.get("email") or "Unnamed employee",
                "email": profile.get("email"), "department": profile.get("department") or "Unassigned",
                "job_title": profile.get("job_title"), "role": profile.get("role") or "user",
                "document_uploads": 0, "chat_sessions": 0, "ai_requests": 0,
                "successful_requests": 0, "failed_requests": 0, "tokens_recorded": 0, "last_activity_at": None,
            }
        def touch(employee_id, timestamp):
            row = activity.get(employee_id)
            if row and timestamp and (row["last_activity_at"] is None or timestamp > row["last_activity_at"]):
                row["last_activity_at"] = timestamp
        for document in documents:
            employee_id = document.get("user_id")
            if employee_id in activity:
                activity[employee_id]["document_uploads"] += 1
                touch(employee_id, document.get("created_at"))
        for session in sessions:
            employee_id = session.get("user_id")
            if employee_id in activity:
                activity[employee_id]["chat_sessions"] += 1
                touch(employee_id, session.get("created_at"))
        for event in events:
            employee_id = event.get("user_id")
            if employee_id in activity:
                row = activity[employee_id]
                row["ai_requests"] += 1
                row["successful_requests" if event.get("status") == "success" else "failed_requests"] += 1
                if event.get("total_tokens") is not None:
                    row["tokens_recorded"] += int(event["total_tokens"])
                touch(employee_id, event.get("created_at"))
        rows = sorted(activity.values(), key=lambda row: (row["ai_requests"] + row["chat_sessions"] + row["document_uploads"], row["name"].lower()), reverse=True)
        return {"period_days": (parsed_end - parsed_start).days + 1, "start_date": parsed_start.isoformat(), "end_date": parsed_end.isoformat(), "employees": rows, "totals": {
            "employees": len(rows), "active_employees": sum(1 for row in rows if row["last_activity_at"]),
            "document_uploads": sum(row["document_uploads"] for row in rows),
            "chat_sessions": sum(row["chat_sessions"] for row in rows), "ai_requests": sum(row["ai_requests"] for row in rows),
        }}
    except HTTPException:
        raise
    except ValueError:
        raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD format")
    except Exception as error:
        print("Admin employee activity analytics error:", str(error))
        raise HTTPException(status_code=500, detail="Failed to load employee activity analytics")

# ADMIN - GOVERNANCE AUDIT LOG
# =====================================================

@app.get("/admin/audit-logs")
def admin_get_audit_logs(
    offset: int = 0,
    limit: int = 25,
    action: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    admin=Depends(get_current_admin),
):
    """Return a bounded page of employee and administrator governance events."""
    if offset < 0:
        raise HTTPException(status_code=400, detail="Offset cannot be negative")
    limit = max(1, min(limit, 100))
    supported_actions = {
        "employee_role_changed",
        "document_deleted",
        "document_uploaded",
        "document_version_uploaded",
        "document_processing_retry_succeeded",
        "document_processing_retry_failed",
        "document_index_rebuild",
    }
    if action and action not in supported_actions:
        raise HTTPException(status_code=400, detail="Unsupported audit action filter")
    try:
        query = (
            supabase.table("admin_audit_logs")
            .select("id, actor_id, action, target_type, target_id, details, created_at")
        )
        if action:
            query = query.eq("action", action)
        if start_date:
            parsed_start = date_type.fromisoformat(start_date)
            query = query.gte("created_at", datetime.combine(parsed_start, datetime_time.min, tzinfo=timezone.utc).isoformat())
        if end_date:
            parsed_end = date_type.fromisoformat(end_date)
            query = query.lte("created_at", datetime.combine(parsed_end, datetime_time.max, tzinfo=timezone.utc).isoformat())
        if start_date and end_date and date_type.fromisoformat(start_date) > date_type.fromisoformat(end_date):
            raise HTTPException(status_code=400, detail="Start date must be on or before end date")
        result = (
            query.order("created_at", desc=True)
            .range(offset, offset + limit)
            .execute()
        )
        rows = result.data or []
        actor_ids = list({
            str(row.get("actor_id"))
            for row in rows[:limit]
            if row.get("actor_id")
        })
        actors_by_id = {}
        if actor_ids:
            profiles = fetch_all_rows(
                supabase.table("profiles")
                .select("id, name, email")
                .in_("id", actor_ids)
            )
            actors_by_id = {
                str(profile.get("id")): profile
                for profile in profiles
                if profile.get("id")
            }

        for row in rows[:limit]:
            actor = actors_by_id.get(str(row.get("actor_id")), {})
            row["actor_name"] = actor.get("name") or actor.get("email") or None
            row["actor_email"] = actor.get("email")

        return {
            "audit_logs": rows[:limit],
            "offset": offset,
            "limit": limit,
            "has_more": len(rows) > limit,
        }
    except HTTPException:
        raise
    except ValueError:
        raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD format")
    except Exception as error:
        print("Admin audit log retrieval error:", str(error))
        raise HTTPException(status_code=500, detail="Failed to load audit logs")


# =====================================================
# ADMIN - DELETE ANY USER DOCUMENT
# =====================================================

@app.delete("/admin/documents/{document_id}")
def admin_delete_document(
    document_id: str,
    admin=Depends(
        get_current_admin
    ),
):

    try:

        # ---------------------------------------------
        # Find document
        # ---------------------------------------------

        result = (
            supabase
            .table("documents")
            .select("*")
            .eq(
                "id",
                document_id
            )
            .execute()
        )


        documents = (
            result.data or []
        )


        if not documents:

            raise HTTPException(
                status_code=404,
                detail="Document not found",
            )


        document = documents[0]


        # ---------------------------------------------
        # Get document owner
        # ---------------------------------------------

        document_owner_id = str(
            document["user_id"]
        )


        # ---------------------------------------------
        # Delete vectors from ChromaDB
        # ---------------------------------------------

        delete_document(
            user_id=document_owner_id,
            document_id=document_id,
        )


        # ---------------------------------------------
        # Delete PDF from Supabase Storage
        # ---------------------------------------------

        storage_path = document.get(
            "file_path"
        )


        if storage_path:

            supabase.storage.from_(
                "documents"
            ).remove([
                storage_path
            ])


        # ---------------------------------------------
        # Delete database record
        # ---------------------------------------------

        (
            supabase
            .table("documents")
            .delete()
            .eq(
                "id",
                document_id
            )
            .execute()
        )

        record_admin_audit(
            actor_id=str(admin.id),
            action="document_deleted",
            target_type="document",
            target_id=document_id,
            details={
                "document_name": document.get("document_name") or document.get("file_name"),
                "owner_id": document_owner_id,
            },
        )

        # ---------------------------------------------
        # Success
        # ---------------------------------------------

        return {
            "message":
                "Document deleted successfully by admin"
        }


    except HTTPException:

        raise


    except Exception as error:

        print(
            "Admin delete document error:",
            str(error),
        )


        raise HTTPException(
            status_code=500,
            detail="Failed to delete document",
        )
    
