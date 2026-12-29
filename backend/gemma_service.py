
import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai


BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

MODEL_NAME = "gemini-3.5-flash-lite"

def get_gemma_client():
    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise RuntimeError(
            "Google API key not found. Check backend/.env."
        )

    return genai.Client(api_key=api_key)


def analyze_project(prompt: str) -> str:
    if not prompt or not prompt.strip():
        raise ValueError("Analysis prompt cannot be empty.")

    client = get_gemma_client()

    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
    )

    if not response.text:
        raise RuntimeError("Gemma returned an empty response.")

    return response.text.strip()
