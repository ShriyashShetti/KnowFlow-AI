
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pypdf import PdfReader
from google import genai
from dotenv import load_dotenv
import chromadb
import firebase_admin
from firebase_admin import credentials, firestore
import os
import io
import uuid

# Load environment variables
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))

# Gemini configuration
api_key = os.getenv("GEMINI_API_KEY")
client = genai.Client(api_key=api_key) if api_key else None

MODEL_NAME = "gemini-3.5-flash-lite"

# Firebase configuration
db = None
firebase_error = None

SERVICE_ACCOUNT_PATH = os.getenv(
    "FIREBASE_SERVICE_ACCOUNT_PATH",
    os.path.join(BASE_DIR, "firebase-service-account.json")
)

try:
    if not firebase_admin._apps:
        if os.path.exists(SERVICE_ACCOUNT_PATH):
            cred = credentials.Certificate(SERVICE_ACCOUNT_PATH)
            firebase_admin.initialize_app(cred)
        else:
            raise FileNotFoundError(
                "Firebase service account JSON file not found."
            )

    db = firestore.client()
    print("Firebase connected successfully!")

except Exception as e:
    firebase_error = str(e)
    print("Firebase connection error:", firebase_error)

# ChromaDB persistent storage
DB_PATH = os.path.join(BASE_DIR, "chroma_db")
chroma_client = chromadb.PersistentClient(path=DB_PATH)

collection = chroma_client.get_or_create_collection(
    name="knowflow_documents"
)

app = FastAPI(title="KnowFlow AI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
    "FRONTEND_URL",
    "http://localhost:5173"
).split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    document_id: str
    question: str


class DocumentRequest(BaseModel):
    document_id: str


# Firebase save helper
def save_to_firestore(collection_name, document_id, data):
    if db is None:
        print("Firestore unavailable. Data not saved.")
        return False

    try:
        db.collection(collection_name).document(document_id).set(data)
        print(f"Saved successfully in {collection_name}")
        return True

    except Exception as e:
        print("Firestore save error:", str(e))
        return False


def check_gemini():
    if not client:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key not configured"
        )


def get_document_chunks(document_id):
    result = collection.get(
        where={"document_id": document_id},
        include=["documents", "metadatas"]
    )

    if not result["documents"]:
        raise HTTPException(
            status_code=404,
            detail="Document not found. Please upload the PDF again."
        )

    items = list(zip(result["documents"], result["metadatas"]))

    items.sort(
        key=lambda item: (
            item[1]["page"],
            item[1]["chunk_index"]
        )
    )

    return items


def generate_ai_response(prompt):
    check_gemini()

    try:
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=prompt
        )

        return response.text or "No response generated."

    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/")
def home():
    return {"message": "KnowFlow AI Backend is Running!"}


# Check Firebase connection
@app.get("/firebase-status")
def firebase_status():
    return {
        "firebase_connected": db is not None,
        "message": (
            "Firebase connected successfully"
            if db is not None
            else "Firebase is not connected"
        ),
        "error": firebase_error
    }


# Upload PDF
@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a PDF file"
        )

    contents = await file.read()

    try:
        reader = PdfReader(io.BytesIO(contents))
        document_id = str(uuid.uuid4())

        chunks = []
        metadatas = []
        ids = []

        for page_number, page in enumerate(reader.pages, start=1):
            page_text = page.extract_text() or ""
            page_text = page_text.strip()

            chunk_size = 1000
            overlap = 150

            for start in range(0, len(page_text), chunk_size - overlap):
                chunk = page_text[start:start + chunk_size]

                if not chunk.strip():
                    continue

                chunks.append(chunk)

                metadatas.append({
                    "document_id": document_id,
                    "filename": file.filename,
                    "page": page_number,
                    "chunk_index": len(chunks)
                })

                ids.append(str(uuid.uuid4()))

        if not chunks:
            raise HTTPException(
                status_code=400,
                detail="No readable text found. OCR support will be added later."
            )

        # Save PDF chunks in ChromaDB
        collection.add(
            documents=chunks,
            metadatas=metadatas,
            ids=ids
        )

        # Save document details in Firebase
        save_to_firestore(
            "documents",
            document_id,
            {
                "document_id": document_id,
                "filename": file.filename,
                "total_pages": len(reader.pages),
                "total_chunks": len(chunks),
                "created_at": firestore.SERVER_TIMESTAMP
            }
        )

        return {
            "message": "PDF uploaded and indexed successfully",
            "document_id": document_id,
            "filename": file.filename,
            "total_pages": len(reader.pages),
            "total_chunks": len(chunks),
            "extracted_text": "\n".join(chunks)[:5000]
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


# Chat with PDF
@app.post("/chat")
def chat_with_pdf(request: ChatRequest):

    items = get_document_chunks(request.document_id)

    number_of_results = min(5, len(items))

    search_results = collection.query(
        query_texts=[request.question],
        where={"document_id": request.document_id},
        n_results=number_of_results,
        include=["documents", "metadatas"]
    )

    documents = search_results["documents"][0]
    metadatas = search_results["metadatas"][0]

    context_parts = []
    citation_pages = set()

    for text, metadata in zip(documents, metadatas):
        page = metadata["page"]
        context_parts.append(f"[Page {page}]\n{text}")
        citation_pages.add(page)

    context = "\n\n".join(context_parts)

    prompt = f"""
You are KnowFlow AI, a PDF knowledge assistant.

Answer the user's question ONLY using the PDF context below.
If the answer is not available in the PDF, clearly say so.
Do not invent information.
Mention page citations like [Page 2] in your answer.

PDF CONTEXT:
{context}

USER QUESTION:
{request.question}
"""

    answer = generate_ai_response(prompt)

    # Save chat history in Firebase
    chat_id = str(uuid.uuid4())

    save_to_firestore(
        "chat_history",
        chat_id,
        {
            "chat_id": chat_id,
            "document_id": request.document_id,
            "question": request.question,
            "answer": answer,
            "citations": sorted(citation_pages),
            "created_at": firestore.SERVER_TIMESTAMP
        }
    )

    return {
        "answer": answer,
        "citations": sorted(citation_pages)
    }


# Smart Summary
@app.post("/summary")
def summarize_pdf(request: DocumentRequest):

    items = get_document_chunks(request.document_id)

    full_text = "\n\n".join(
        f"[Page {metadata['page']}]\n{text}"
        for text, metadata in items
    )

    prompt = f"""
Create a clear and useful summary of this PDF.

Include:
1. Main topic
2. Important points
3. Key concepts
4. Conclusion

Use simple language.
Do not add information that is not in the PDF.

PDF CONTENT:
{full_text[:30000]}
"""

    summary = generate_ai_response(prompt)

    # Save summary in Firebase
    summary_id = str(uuid.uuid4())

    save_to_firestore(
        "ai_generations",
        summary_id,
        {
            "generation_id": summary_id,
            "document_id": request.document_id,
            "type": "summary",
            "content": summary,
            "created_at": firestore.SERVER_TIMESTAMP
        }
    )

    return {"summary": summary}


# MCQ Quiz Generator
@app.post("/quiz")
def generate_quiz(request: DocumentRequest):

    items = get_document_chunks(request.document_id)

    full_text = "\n\n".join(
        f"[Page {metadata['page']}]\n{text}"
        for text, metadata in items
    )

    prompt = f"""
Create 5 multiple-choice questions based ONLY on this PDF.

For every question provide:
- Question
- Four options (A, B, C, D)
- Correct answer
- Short explanation

Use simple language.
Do not invent facts.

PDF CONTENT:
{full_text[:30000]}
"""

    quiz = generate_ai_response(prompt)

    # Save quiz in Firebase
    quiz_id = str(uuid.uuid4())

    save_to_firestore(
        "ai_generations",
        quiz_id,
        {
            "generation_id": quiz_id,
            "document_id": request.document_id,
            "type": "quiz",
            "content": quiz,
            "created_at": firestore.SERVER_TIMESTAMP
        }
    )

    return {"quiz": quiz}


# General AI endpoint
@app.post("/ask-ai")
def ask_ai(question: str):
    answer = generate_ai_response(question)
    return {"answer": answer}

