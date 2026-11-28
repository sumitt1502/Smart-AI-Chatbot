import os
import time

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("GEMINI_API_KEY not found! Check your .env file.")


# Gemini Client
client = genai.Client(
    api_key=api_key,
    http_options=types.HttpOptions(
        timeout=60000
    )
)


def ask_ai(prompt, history=None):

    start_time = time.perf_counter()

    if history is None:
        history = []

    # Keep latest 10 messages
    recent_history = history[-4:]

    formatted_messages = []

    # Format conversation history
    for message in recent_history:

        role = message.get("role")
        text = message.get("text") or message.get("content") or ""

        if role in ("user", "assistant") and isinstance(text, str) and text.strip():

            gemini_role = "user" if role == "user" else "model"

            formatted_messages.append(
                types.Content(
                    role=gemini_role,
                    parts=[
                        types.Part.from_text(text=text)
                    ]
                )
            )

    # Add latest question
    formatted_messages.append(
        types.Content(
            role="user",
            parts=[
                types.Part.from_text(text=prompt)
            ]
        )
    )

    try:

        response = client.models.generate_content(

            model="gemini-3.1-flash-lite",

            contents=formatted_messages,

            config=types.GenerateContentConfig(

                system_instruction="""
                You are a helpful AI assistant for students.

                Instructions:
                - Answer in simple English.
                - Keep answers short, around 3-5 sentences.
                - Use previous messages to understand follow-up questions.
                - Include an example when useful.
                - Answer the latest question directly.
                """,

                thinking_config=types.ThinkingConfig(
                    thinking_level="low"
                )
            )
        )

        answer = response.text or "Sorry, I couldn't generate an answer."

    except Exception as e:

        print("Gemini API Error:", repr(e))

        answer = (
            "Sorry, the AI service is temporarily unavailable. "
            "Please try again later."
        )

    finally:

        end_time = time.perf_counter()

        response_time = end_time - start_time

        print(
            f"Gemini Response Time: {response_time:.2f} seconds"
        )

    return answer
                                                        