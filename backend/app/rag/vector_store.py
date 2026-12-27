"""
Vector store: stores documents chunks as embeddings in ChromaDB, and 
retrieves the most relevant chunks for a given question.

Concept: an "Embedding" is a list of numbers representing the meaning of a 
piece of text. Similar meanings -> similar numbers. To find relevant chunks for a 
question, we embed the question too, and find the chunks whose embeddings are
numerically closest to it. 
"""
from pathlib import Path
import chromadb
from chromadb.utils import embedding_functions

from app.utils.logger import get_logger

logger = get_logger(__name__)

# Persists to disk so you don't have to re-embed documents every run
CHROMA_DIRECTORY = (
    Path(__file__).resolve().parents[2]
    / "data"
    / "processed"
    / "chroma_db"
)

chroma_client = chromadb.PersistentClient(
    path=str(CHROMA_DIRECTORY)
)

# Free, local embedding model - runs on your machine, no API key needed
embedding_fn = embedding_functions.DefaultEmbeddingFunction()

collection = chroma_client.get_or_create_collection(
    name="documents",
    embedding_function=embedding_fn,
)


def add_chunks(chunks: list[str], source:str):
    '''Adds text chunks to the vector store, tagged with their source filename.'''
    ids = [f'{source}-{i}' for i in range(len(chunks))]
    metadatas = [{'source':source} for _ in chunks]
    collection.add(documents=chunks, ids=ids, metadatas=metadatas)
    logger.info(f'Added {len(chunks)} chunks from {source} to vector store.')


def is_source_indexed(source: str) -> bool:
    """Checks if a document has already been chunked+embedded, to avoid re-doing it."""
    existing = collection.get(where={"source": source}, limit=1)
    return len(existing["ids"]) > 0


def retrieve_relevant_chunks(question: str, top_k: int = 4) -> list[str]:
    """Returns the top_k most relevant chunks for a given question."""
    results = collection.query(query_texts=[question], n_results=top_k)
    return results["documents"][0] if results["documents"] else []


def add_resource_chunks(
    resource_id: str,
    source: str,
    chunks: list[str],
    *,
    target_collection=None,
) -> int:
    """Index document chunks under a registered resource identity."""

    from app.rag.authorized_collection import (
        normalize_document_ids,
    )

    normalize_document_ids([resource_id])

    if not isinstance(source, str) or not source.strip():
        raise ValueError("Invalid document source")

    source = source.strip()

    if len(source) > 512:
        raise ValueError("Document source is too long")

    if not isinstance(chunks, list) or not chunks:
        raise ValueError("Document chunks are required")

    if any(
        not isinstance(chunk, str) or not chunk.strip()
        for chunk in chunks
    ):
        raise ValueError("Invalid document chunk")

    target = (
        collection
        if target_collection is None
        else target_collection
    )

    existing = target.get(
        where={"resource_id": resource_id},
        limit=1,
        include=["metadatas"],
    )

    if existing.get("ids"):
        raise ValueError("Document resource is already indexed")

    ids = [
        f"{resource_id}:{index}"
        for index in range(len(chunks))
    ]

    metadatas = [
        {
            "resource_id": resource_id,
            "source": source,
            "chunk_index": index,
        }
        for index in range(len(chunks))
    ]

    target.add(
        ids=ids,
        documents=chunks,
        metadatas=metadatas,
    )

    return len(chunks)


def is_resource_indexed(
    resource_id: str,
    *,
    target_collection=None,
) -> bool:
    """Check whether a registered document has indexed chunks."""

    from app.rag.authorized_collection import (
        normalize_document_ids,
    )

    normalize_document_ids([resource_id])

    target = (
        collection
        if target_collection is None
        else target_collection
    )

    result = target.get(
        where={"resource_id": resource_id},
        limit=1,
        include=["metadatas"],
    )

    return bool(result.get("ids"))


def retrieve_authorized_chunks(
    question: str,
    allowed_document_ids,
    top_k: int = 4,
    *,
    target_collection=None,
) -> list[str]:
    """Retrieve dense document context within authorized resources."""

    from app.rag.authorized_collection import (
        AuthorizedCollection,
        normalize_document_ids,
    )

    allowed = normalize_document_ids(
        allowed_document_ids
    )

    if not isinstance(question, str) or not question.strip():
        raise ValueError("A retrieval question is required")

    if type(top_k) is not int or top_k < 1 or top_k > 100:
        raise ValueError("Invalid retrieval limit")

    if not allowed:
        return []

    target = (
        collection
        if target_collection is None
        else target_collection
    )

    authorized = AuthorizedCollection(
        target,
        allowed,
    )

    result = authorized.query(
        query_texts=[question],
        n_results=top_k,
        include=["documents", "metadatas"],
    )

    documents = result.get("documents")

    if not documents:
        return []

    return documents[0]
