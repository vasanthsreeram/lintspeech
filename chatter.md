TITLE: Generating Speech with Chatterbox TTS in Python
DESCRIPTION: This Python snippet demonstrates how to initialize the Chatterbox TTS model and generate speech from a given text. It shows the basic steps of loading the model onto a CUDA device and saving the generated audio to a WAV file.
SOURCE: https://github.com/resemble-ai/chatterbox/blob/master/README.md#_snippet_1

LANGUAGE: Python
CODE:
```
import torchaudio as ta
from chatterbox.tts import ChatterboxTTS

model = ChatterboxTTS.from_pretrained(device="cuda")

text = "Ezreal and Jinx teamed up with Ahri, Yasuo, and Teemo to take down the enemy's Nexus in an epic late-game pentakill."
wav = model.generate(text)
ta.save("test-1.wav", wav, model.sr)
```

----------------------------------------

TITLE: Installing Chatterbox TTS with Pip
DESCRIPTION: This snippet provides the command to install the Chatterbox TTS library using pip, the Python package installer. This is the initial step required to set up the library for use in any Python project.
SOURCE: https://github.com/resemble-ai/chatterbox/blob/master/README.md#_snippet_0

LANGUAGE: Bash
CODE:
```
pip install chatterbox-tts
```

----------------------------------------

TITLE: Generating Speech with Custom Voice Prompt in Python
DESCRIPTION: This Python snippet extends the basic usage by demonstrating how to synthesize speech using a specified audio prompt. This allows the generated voice to mimic the style and characteristics of the provided audio file, enabling voice conversion or style transfer.
SOURCE: https://github.com/resemble-ai/chatterbox/blob/master/README.md#_snippet_2

LANGUAGE: Python
CODE:
```
# If you want to synthesize with a different voice, specify the audio prompt
AUDIO_PROMPT_PATH="YOUR_FILE.wav"
wav = model.generate(text, audio_prompt_path=AUDIO_PROMPT_PATH)
ta.save("test-2.wav", wav, model.sr)
```

TITLE: Implementing Real-time Streaming TTS with Chatterbox
DESCRIPTION: This Python snippet illustrates how to perform real-time streaming text-to-speech generation using Chatterbox. It demonstrates iterating through audio chunks as they are generated, allowing for immediate playback, and then concatenating them to form the complete audio output. Metrics like Real-Time Factor (RTF) are also accessible during the streaming process.
SOURCE: https://github.com/davidbrowne17/chatterbox-streaming/blob/master/README.md#_snippet_3

LANGUAGE: Python
CODE:
```
import torchaudio as ta
import torch
from chatterbox.tts import ChatterboxTTS

model = ChatterboxTTS.from_pretrained(device="cuda")
text = "Welcome to the world of streaming text-to-speech! This audio will be generated and played in real-time chunks."

# Basic streaming
audio_chunks = []
for audio_chunk, metrics in model.generate_stream(text):
    audio_chunks.append(audio_chunk)
    # You can play audio_chunk immediately here for real-time playback
    print(f"Generated chunk {metrics.chunk_count}, RTF: {metrics.rtf:.3f}" if metrics.rtf else f"Chunk {metrics.chunk_count}")

# Combine all chunks into final audio
final_audio = torch.cat(audio_chunks, dim=-1)
ta.save("streaming_output.wav", final_audio, model.sr)
```

----------------------------------------

TITLE: Streaming TTS with Voice Cloning and Parameter Control in Chatterbox
DESCRIPTION: This Python snippet demonstrates advanced streaming TTS with Chatterbox, incorporating voice cloning from a reference audio file. It shows how to pass an `audio_prompt_path` and fine-tune generation parameters like `exaggeration`, `cfg_weight`, and `chunk_size` for customized output and lower latency. It also highlights how to access and print real-time metrics such as latency to the first chunk.
SOURCE: https://github.com/davidbrowne17/chatterbox-streaming/blob/master/README.md#_snippet_4

LANGUAGE: Python
CODE:
```
import torchaudio as ta
import torch
from chatterbox.tts import ChatterboxTTS

model = ChatterboxTTS.from_pretrained(device="cuda")
text = "This streaming synthesis will use a custom voice from the reference audio file."
AUDIO_PROMPT_PATH = "reference_voice.wav"

audio_chunks = []
for audio_chunk, metrics in model.generate_stream(
    text, 
    audio_prompt_path=AUDIO_PROMPT_PATH,
    exaggeration=0.7,
    cfg_weight=0.3,
    chunk_size=25  # Smaller chunks for lower latency
):
    audio_chunks.append(audio_chunk)
    
    # Real-time metrics available
    if metrics.latency_to_first_chunk:
        print(f"First chunk latency: {metrics.latency_to_first_chunk:.3f}s")

# Save the complete streaming output
final_audio = torch.cat(audio_chunks, dim=-1)
ta.save("streaming_voice_clone.wav", final_audio, model.sr)
```

----------------------------------------

TITLE: Generating Basic TTS Audio with Chatterbox
DESCRIPTION: This Python snippet demonstrates how to perform basic text-to-speech generation using the ChatterboxTTS model. It shows how to load the model, generate audio from text, and save it to a WAV file. It also includes an example of synthesizing speech with a custom voice by providing an audio prompt path.
SOURCE: https://github.com/davidbrowne17/chatterbox-streaming/blob/master/README.md#_snippet_2

LANGUAGE: Python
CODE:
```
import torchaudio as ta
from chatterbox.tts import ChatterboxTTS

model = ChatterboxTTS.from_pretrained(device="cuda")
text = "Ezreal and Jinx teamed up with Ahri, Yasuo, and Teemo to take down the enemy's Nexus in an epic late-game pentakill."
wav = model.generate(text)
ta.save("test-1.wav", wav, model.sr)

# If you want to synthesize with a different voice, specify the audio prompt
AUDIO_PROMPT_PATH = "YOUR_FILE.wav"
wav = model.generate(text, audio_prompt_path=AUDIO_PROMPT_PATH)
ta.save("test-2.wav", wav, model.sr)
```

----------------------------------------

TITLE: Installing Chatterbox Streaming Library
DESCRIPTION: This snippet demonstrates how to set up a Python virtual environment and install the Chatterbox streaming library using pip. It ensures that the library and its dependencies are isolated within the project's environment.
SOURCE: https://github.com/davidbrowne17/chatterbox-streaming/blob/master/README.md#_snippet_0

LANGUAGE: Bash
CODE:
```
python3.10 -m venv .venv
source .venv/bin/activate
pip install chatterbox-streaming
```

----------------------------------------

TITLE: Building Chatterbox for Development
DESCRIPTION: This snippet outlines the steps to clone the Chatterbox streaming repository from GitHub and install it in editable mode for development purposes. This allows for local modifications to the library to be immediately reflected.
SOURCE: https://github.com/davidbrowne17/chatterbox-streaming/blob/master/README.md#_snippet_1

LANGUAGE: Bash
CODE:
```
git clone https://github.com/davidbrowne17/chatterbox-streaming.git
pip install -e .
```