from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
# AG-UI Protocol types and events (implemented manually since no Python package)
from enum import Enum
from pydantic import BaseModel
from pathlib import Path
import uuid
import json
import asyncio
import logging
# import torch
# import torchaudio
import numpy as np
from typing import Optional, List, Any, Dict
import io

# AG-UI Protocol Event Types
class EventType(str, Enum):
    RUN_STARTED = "RUN_STARTED"
    RUN_FINISHED = "RUN_FINISHED"
    RUN_ERROR = "RUN_ERROR"
    TEXT_MESSAGE_START = "TEXT_MESSAGE_START"
    TEXT_MESSAGE_CONTENT = "TEXT_MESSAGE_CONTENT"
    TEXT_MESSAGE_END = "TEXT_MESSAGE_END"
    MESSAGES_SNAPSHOT = "MESSAGES_SNAPSHOT"

# AG-UI Protocol Data Models
class Message(BaseModel):
    id: str
    role: str
    content: Optional[str] = None

class RunAgentInput(BaseModel):
    thread_id: str = ""
    run_id: str = ""
    state: Any = None
    messages: List[Message] = []
    tools: List[Dict] = []
    context: List[Dict] = []
    forwarded_props: Any = None

# Event Models
class BaseEvent(BaseModel):
    type: EventType
    timestamp: Optional[int] = None

class RunStartedEvent(BaseEvent):
    type: EventType = EventType.RUN_STARTED
    thread_id: str
    run_id: str

class RunFinishedEvent(BaseEvent):
    type: EventType = EventType.RUN_FINISHED
    thread_id: str
    run_id: str

class TextMessageStartEvent(BaseEvent):
    type: EventType = EventType.TEXT_MESSAGE_START
    message_id: str
    role: str = "assistant"

class TextMessageContentEvent(BaseEvent):
    type: EventType = EventType.TEXT_MESSAGE_CONTENT
    message_id: str
    delta: str

class TextMessageEndEvent(BaseEvent):
    type: EventType = EventType.TEXT_MESSAGE_END
    message_id: str

# Event Encoder for Server-Sent Events
class EventEncoder:
    def encode(self, event: BaseEvent) -> str:
        """Encode event as Server-Sent Event format"""
        event_data = event.model_dump()
        return f"data: {json.dumps(event_data)}\n\n"

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="LintSpeech API", description="Voice cloning and editing with AG-UI")

# CORS middleware for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://localhost:8573"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Storage directories
BASE = Path(__file__).parent.parent / "data"
PROFILES = BASE / "profiles"
AUDIO = BASE / "audio"
PROFILES.mkdir(parents=True, exist_ok=True)
AUDIO.mkdir(parents=True, exist_ok=True)

# Mount static files
app.mount("/static", StaticFiles(directory=str(AUDIO)), name="static")

# Mount frontend files
FRONTEND_DIST = Path(__file__).parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")
    
    # Serve frontend index.html for all non-API routes
    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        # Don't serve frontend for API routes
        if full_path.startswith(("api", "enroll", "awp", "health", "static", "docs", "openapi.json")):
            raise HTTPException(status_code=404, detail="Not found")
        
        # Serve index.html for all other routes (SPA routing)
        return FileResponse(str(FRONTEND_DIST / "index.html"))

# DTOs
class VoiceEnrollmentRequest(BaseModel):
    user_id: Optional[str] = None

class TTSGenerationData(BaseModel):
    text: str
    emotion: str = "neutral"
    strength: float = 50.0
    user_id: str

class EditSpan(BaseModel):
    start_time: float
    end_time: float
    new_text: str
    emotion: str = "neutral"
    strength: float = 50.0

class EditSpeechData(BaseModel):
    original_audio_url: str
    edits: List[EditSpan]
    user_id: str

# Global models (loaded on startup)
tts_model = None
pd_model = None
vocoder = None

@app.on_event("startup")
async def load_models():
    """Load ML models on startup"""
    global tts_model, pd_model, vocoder
    try:
        # For development - models are disabled
        logger.info("Models loading disabled for development")
        tts_model = None
        pd_model = None
        vocoder = None
        
    except Exception as e:
        logger.error(f"Error loading models: {e}")
        # Continue without models for development

def speaker_path(uid: str) -> Path:
    """Get speaker embedding file path"""
    return PROFILES / f"{uid}.pt"

def _sse_event(event_type: str, data: dict) -> str:
    """Format Server-Sent Event"""
    return f"data: {json.dumps({'type': event_type, 'data': data})}\n\n"

@app.post("/enroll")
async def enroll_voice(voice_sample: UploadFile = File(...)):
    """Enroll a new voice profile"""
    try:
        uid = str(uuid.uuid4())
        wav_path = PROFILES / f"{uid}.wav"
        
        # Save uploaded audio
        content = await voice_sample.read()
        with wav_path.open("wb") as f:
            f.write(content)
        
        # Create speaker embedding (simulated for now)
        emb_path = speaker_path(uid)
        # In production, this would extract speaker embedding from the audio
        # torch.save(torch.randn(256), emb_path)  # Placeholder embedding
        # For now, just create a dummy file
        with emb_path.open("w") as f:
            f.write("dummy_embedding")
        
        logger.info(f"Voice enrolled with ID: {uid}")
        return {"user_id": uid, "message": "Voice profile created successfully"}
        
    except Exception as e:
        logger.error(f"Error enrolling voice: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/awp")
async def ag_ui_endpoint(input_data: RunAgentInput):
    """Main AG-UI protocol endpoint"""
    async def event_generator():
        encoder = EventEncoder()
        
        # Send run started event
        yield encoder.encode(
            RunStartedEvent(
                type=EventType.RUN_STARTED,
                thread_id=input_data.thread_id,
                run_id=input_data.run_id
            )
        )
        
        try:
            # Extract the last user message to determine the task
            user_messages = [msg for msg in input_data.messages if msg.role == "user"]
            if not user_messages:
                raise ValueError("No user message found")
            
            last_message = user_messages[-1]
            message_content = last_message.content
            
            # Generate message ID
            message_id = str(uuid.uuid4())
            
            # Send text message start
            yield encoder.encode(
                TextMessageStartEvent(
                    type=EventType.TEXT_MESSAGE_START,
                    message_id=message_id,
                    role="assistant"
                )
            )
            
            # Determine if this is TTS generation or speech editing
            if "generate" in message_content.lower() or "synthesize" in message_content.lower():
                # Handle TTS generation
                async for chunk in handle_tts_generation(message_content, message_id, encoder):
                    yield chunk
            elif "edit" in message_content.lower() or "modify" in message_content.lower():
                # Handle speech editing
                async for chunk in handle_speech_editing(message_content, message_id, encoder):
                    yield chunk
            else:
                # Default help message
                yield encoder.encode(
                    TextMessageContentEvent(
                        type=EventType.TEXT_MESSAGE_CONTENT,
                        message_id=message_id,
                        delta="Hello! I can help you with voice cloning and speech editing. You can ask me to:\n\n"
                              "1. Generate speech: 'Generate speech from this text: [your text]'\n"
                              "2. Edit speech: 'Edit this audio file: [audio_url] and replace [text]'\n\n"
                              "Please provide more specific instructions."
                    )
                )
            
            # Send text message end
            yield encoder.encode(
                TextMessageEndEvent(
                    type=EventType.TEXT_MESSAGE_END,
                    message_id=message_id
                )
            )
            
        except Exception as e:
            logger.error(f"Error processing request: {e}")
            yield encoder.encode(
                TextMessageContentEvent(
                    type=EventType.TEXT_MESSAGE_CONTENT,
                    message_id=message_id,
                    delta=f"Error: {str(e)}"
                )
            )
        
        # Send run finished event
        yield encoder.encode(
            RunFinishedEvent(
                type=EventType.RUN_FINISHED,
                thread_id=input_data.thread_id,
                run_id=input_data.run_id
            )
        )
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream"
    )

async def handle_tts_generation(message_content: str, message_id: str, encoder: EventEncoder):
    """Handle TTS generation requests"""
    try:
        # Extract text from message (simplified parsing)
        text_to_synthesize = message_content.replace("generate speech from this text:", "").strip()
        if not text_to_synthesize:
            text_to_synthesize = "Hello, this is a test of the LintSpeech system."
        
        # Simulate TTS generation progress
        yield encoder.encode(
            TextMessageContentEvent(
                type=EventType.TEXT_MESSAGE_CONTENT,
                message_id=message_id,
                delta="🔊 Starting speech synthesis...\n"
            )
        )
        
        # Simulate progress updates
        for progress in [25, 50, 75, 90]:
            await asyncio.sleep(0.5)
            yield encoder.encode(
                TextMessageContentEvent(
                    type=EventType.TEXT_MESSAGE_CONTENT,
                    message_id=message_id,
                    delta=f"⏳ Progress: {progress}%\n"
                )
            )
        
        # Generate audio file path
        audio_filename = f"tts_{uuid.uuid4().hex}.wav"
        audio_path = AUDIO / audio_filename
        
        # Simulate TTS generation (in production, use actual TTS model)
        if tts_model:
            # Use actual TTS model
            # wav = tts_model.generate(text_to_synthesize)
            # torchaudio.save(str(audio_path), wav, tts_model.sr)
            pass
        else:
            # Create dummy audio file for development
            sample_rate = 22050
            duration = 3  # seconds
            frequency = 440  # Hz
            t = np.linspace(0, duration, int(sample_rate * duration))
            waveform = np.sin(2 * np.pi * frequency * t)
            # For now, just create a dummy file
            with audio_path.open("w") as f:
                f.write("dummy_audio_file")
        
        yield encoder.encode(
            TextMessageContentEvent(
                type=EventType.TEXT_MESSAGE_CONTENT,
                message_id=message_id,
                delta=f"✅ Speech synthesis complete!\n\n"
                      f"Generated text: \"{text_to_synthesize}\"\n"
                      f"Audio file: [Listen]({'/static/' + audio_filename})\n"
            )
        )
        
    except Exception as e:
        logger.error(f"TTS generation error: {e}")
        yield encoder.encode(
            TextMessageContentEvent(
                type=EventType.TEXT_MESSAGE_CONTENT,
                message_id=message_id,
                delta=f"❌ Error generating speech: {str(e)}\n"
            )
        )

async def handle_speech_editing(message_content: str, message_id: str, encoder: EventEncoder):
    """Handle speech editing requests"""
    try:
        yield encoder.encode(
            TextMessageContentEvent(
                type=EventType.TEXT_MESSAGE_CONTENT,
                message_id=message_id,
                delta="🎛️ Starting speech editing...\n"
            )
        )
        
        # Simulate editing progress
        for progress in [20, 40, 60, 80, 95]:
            await asyncio.sleep(0.7)
            yield encoder.encode(
                TextMessageContentEvent(
                    type=EventType.TEXT_MESSAGE_CONTENT,
                    message_id=message_id,
                    delta=f"⏳ Editing progress: {progress}%\n"
                )
            )
        
        # Generate edited audio file
        edited_filename = f"edited_{uuid.uuid4().hex}.wav"
        edited_path = AUDIO / edited_filename
        
        # Simulate PlayDiffusion editing (in production, use actual PlayDiffusion)
        if pd_model and vocoder:
            # Use actual PlayDiffusion model
            pass  # Implementation would go here
        else:
            # Create dummy edited audio for development
            sample_rate = 22050
            duration = 4  # seconds
            frequency = 523  # Hz (C5)
            t = np.linspace(0, duration, int(sample_rate * duration))
            waveform = np.sin(2 * np.pi * frequency * t) * 0.7
            # For now, just create a dummy file
            with edited_path.open("w") as f:
                f.write("dummy_edited_audio_file")
        
        yield encoder.encode(
            TextMessageContentEvent(
                type=EventType.TEXT_MESSAGE_CONTENT,
                message_id=message_id,
                delta=f"✅ Speech editing complete!\n\n"
                      f"Edited audio: [Listen]({'/static/' + edited_filename})\n"
                      f"The specified segments have been replaced with new content.\n"
            )
        )
        
    except Exception as e:
        logger.error(f"Speech editing error: {e}")
        yield encoder.encode(
            TextMessageContentEvent(
                type=EventType.TEXT_MESSAGE_CONTENT,
                message_id=message_id,
                delta=f"❌ Error editing speech: {str(e)}\n"
            )
        )

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "models_loaded": {
            "tts_model": tts_model is not None,
            "pd_model": pd_model is not None,
            "vocoder": vocoder is not None
        }
    }

@app.get("/api")
async def root():
    """Root endpoint"""
    return {
        "message": "LintSpeech API",
        "version": "1.0.0",
        "endpoints": {
            "enroll": "/enroll",
            "ag_ui": "/awp",
            "health": "/health"
        }
    }

# Mount frontend static files (must be last to catch all remaining routes)
FRONTEND_DIST = Path(__file__).parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8573) 