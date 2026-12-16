import chromadb

from config import VECTOR_DIR


client = chromadb.PersistentClient(path=str(VECTOR_DIR))
collection = client.get_or_create_collection(name="enterprise_knowledge")


def add_documents(chunks, embeddings, user_id, document_id, department="General"):
    ids, documents, metadatas, vectors = [], [], [], []
    for index, chunk in enumerate(chunks):
        ids.append(f"{user_id}_{document_id}_{index}")
        documents.append(chunk["text"])
        metadatas.append({
            "user_id": user_id,
            "document_id": document_id,
            "department": department or "General",
            "source": chunk["source"],
            "page": chunk["page"],
        })
        vectors.append(embeddings[index])

    if not ids:
        return 0

    collection.add(ids=ids, documents=documents, embeddings=vectors, metadatas=metadatas)
    return len(ids)


def search_documents(query_embedding, user_id=None, top_k=5, department=None):
    # Enterprise knowledge is shared across employees. user_id is retained
    # for backwards compatibility but is deliberately not an access filter.
    where = {"department": department} if department and department.strip().lower() not in {"all departments", "all"} else None
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k,
        **({"where": where} if where else {}),
    )
    return results


def delete_document(user_id, document_id):
    # Deletion remains restricted to the uploader's own document.
    collection.delete(where={"$and": [{"user_id": user_id}, {"document_id": document_id}]})


def get_document_count(user_id):
    result = collection.get(where={"user_id": user_id})
    return len(result["ids"])
