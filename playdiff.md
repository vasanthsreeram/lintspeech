# PlayDiffusion Documentation

PlayDiffusion is a novel diffusion-based approach for audio speech editing and text-to-speech synthesis developed by Play.AI. This document provides comprehensive information on how to use, understand, and implement PlayDiffusion.

## Table of Contents
- [Overview](#overview)
- [Key Features](#key-features)
- [Architecture](#architecture)
- [Installation](#installation)
- [Basic Usage](#basic-usage)
- [Advanced Usage](#advanced-usage)
- [Training Process](#training-process)
- [API Reference](#api-reference)
- [Examples](#examples)
- [Troubleshooting](#troubleshooting)
- [References](#references)

## Overview

PlayDiffusion addresses a fundamental limitation of autoregressive transformer models: the inability to modify portions of generated audio (known as inpainting) without leaving discontinuity artifacts. Unlike traditional AR models that must regenerate entire sequences, PlayDiffusion can edit specific segments while preserving surrounding context and speaker characteristics.

### The Problem with Traditional Models

Consider the sentence: *"The answer is out there, Neo. Go grab it!"*

If you want to change "Neo" to "Trinity" after generation, traditional AR models face these limitations:

1. **Regenerate the entire sentence** - Computationally expensive and leads to prosody variations
2. **Replace just the word** - Results in noticeable artifacts at word boundaries  
3. **Regenerate from midway point** - Risks changing prosody of unedited portions

## Key Features

- **Non-autoregressive generation**: Generate all tokens simultaneously and refine through denoising steps
- **Speech inpainting**: Edit specific portions of audio without affecting surrounding content
- **Speaker preservation**: Maintains consistent speaker characteristics across edits
- **Efficiency**: Up to 50x faster than autoregressive approaches for certain tasks
- **High quality**: Seamless transitions and natural-sounding results

## Architecture

PlayDiffusion uses a 4-step process:

### 1. Audio Encoding
- Converts audio waveform into discrete token representation
- Works with both real speech and TTS-generated audio
- Each unit in the representation is called a "token"

### 2. Masking
- Target segments for editing are masked in the token sequence
- Surrounding context tokens remain unchanged

### 3. Diffusion Denoising
- A diffusion model conditioned on updated text denoises the masked region
- Non-autoregressive approach processes all tokens simultaneously
- Preserves context at edit boundaries

### 4. Audio Decoding
- BigVGAN decoder transforms tokens back to speech waveform
- Conditioned on speaker embedding from original clip

## Installation

### From Hugging Face Hub

```bash
# Install required dependencies
pip install torch torchaudio transformers diffusers

# Clone the repository
git clone https://github.com/playht/PlayDiffusion.git
cd PlayDiffusion

# Install additional requirements
pip install -r requirements.txt
```

### Docker Setup

```dockerfile
FROM nvidia/cuda:12.4.0-runtime-ubuntu22.04

# System dependencies
RUN apt-get update && apt-get install -y git python3.10 python3-pip ffmpeg
RUN python3 -m pip install --upgrade pip

# Install PlayDiffusion
WORKDIR /app
RUN git clone https://github.com/playht/PlayDiffusion.git
RUN pip install -r PlayDiffusion/requirements.txt

# Download model weights
RUN mkdir -p /opt/checkpoints/pd
RUN wget -qO /opt/checkpoints/pd/model.pt https://huggingface.co/playht/PlayDiffusion/resolve/main/model_weights.pt
RUN wget -qO /opt/checkpoints/pd/bigvgan.pt https://huggingface.co/playht/bigvgan/resolve/main/pretrained.pt
```

## Basic Usage

### Text-to-Speech Generation

```python
from playdiffusion import PlayDiffusionModel, BigVGANDecoder
import torch

# Load models
model = PlayDiffusionModel.load_from_checkpoint("/path/to/model.pt")
vocoder = BigVGANDecoder.load_from_checkpoint("/path/to/bigvgan.pt")

# Generate speech
text = "Hello, this is a test of PlayDiffusion"
speaker_embedding = load_speaker_embedding("speaker.pt")

# Generate tokens
tokens = model.generate(
    text=text,
    speaker_embedding=speaker_embedding,
    num_inference_steps=20
)

# Convert to audio
audio = vocoder.decode(tokens)
```

### Speech Inpainting

```python
# Load original audio
original_audio = load_audio("original.wav")
original_tokens = model.encode(original_audio)

# Create mask for editing (example: mask tokens 50-70)
mask = torch.zeros(len(original_tokens))
mask[50:70] = 1  # 1 indicates tokens to be replaced

# Generate edited version
new_text = "replacement text for masked region"
edited_tokens = model.edit(
    original_tokens=original_tokens,
    mask=mask,
    text_condition=new_text,
    speaker_embedding=speaker_embedding,
    num_inference_steps=20
)

# Convert back to audio
edited_audio = vocoder.decode(edited_tokens)
```

## Advanced Usage

### Custom Speaker Embeddings

```python
from playdiffusion import SpeakerEncoder

# Extract speaker embedding from reference audio
speaker_encoder = SpeakerEncoder()
reference_audio = load_audio("reference_speaker.wav")
speaker_embedding = speaker_encoder.extract_embedding(reference_audio)

# Save for later use
torch.save(speaker_embedding, "custom_speaker.pt")
```

### Batch Processing

```python
# Process multiple texts with same speaker
texts = ["First sentence", "Second sentence", "Third sentence"]
batch_tokens = model.batch_generate(
    texts=texts,
    speaker_embedding=speaker_embedding,
    num_inference_steps=20
)

# Convert all to audio
batch_audio = [vocoder.decode(tokens) for tokens in batch_tokens]
```

### Progressive Refinement

```python
# Start with more denoising steps for higher quality
high_quality_tokens = model.generate(
    text=text,
    speaker_embedding=speaker_embedding,
    num_inference_steps=50  # More steps = better quality
)

# Quick generation for prototyping
quick_tokens = model.generate(
    text=text,
    speaker_embedding=speaker_embedding,
    num_inference_steps=10  # Fewer steps = faster generation
)
```

## Training Process

### Model Architecture Modifications

PlayDiffusion starts with a pre-trained decoder-only transformer and makes key modifications:

1. **Non-Causal Masking**: Unlike GPT-style models, uses non-causal attention heads allowing tokens to attend to past, present, and future tokens

2. **Custom Tokenizer**: Uses BPE tokenizer with only 10,000 text tokens for English, reducing embedding table size and boosting speed

3. **Speaker Conditioning**: Incorporates speaker embeddings that map waveforms to fixed-size vectors capturing speaker characteristics

### Training Objective

Following MaskGCT approach:
- Randomly mask percentage of audio tokens during training
- Model learns to predict masked tokens based on:
  - Speaker embeddings
  - Text input  
  - Remaining unmasked audio tokens

### Loss Function

```
L_mask = -∑∑ m_{t,i} · log p_θ(x_i | X_t, C)
```

Where:
- `m_{t,i}` = 1 if token i is masked, 0 otherwise
- `C` = text condition
- `X_t` = tokens at timestep t

### Inference Process

1. **Start with fully masked sequence**
2. **Iterative refinement over T steps**:
   - Generate initial prediction X̂₀
   - Score token confidence  
   - Adaptively remask lowest-confidence tokens
   - Progressively reduce number of remasked tokens

## API Reference

### PlayDiffusionModel

```python
class PlayDiffusionModel:
    def load_from_checkpoint(checkpoint_path: str) -> PlayDiffusionModel
    def encode(audio: torch.Tensor) -> torch.Tensor
    def generate(text: str, speaker_embedding: torch.Tensor, 
                num_inference_steps: int = 20) -> torch.Tensor
    def edit(original_tokens: torch.Tensor, mask: torch.Tensor,
            text_condition: str, speaker_embedding: torch.Tensor,
            num_inference_steps: int = 20) -> torch.Tensor
```

### BigVGANDecoder

```python
class BigVGANDecoder:
    def load_from_checkpoint(checkpoint_path: str) -> BigVGANDecoder
    def decode(tokens: torch.Tensor) -> torch.Tensor
```

### SpeakerEncoder

```python
class SpeakerEncoder:
    def extract_embedding(audio: torch.Tensor) -> torch.Tensor
```

## Examples

### Example 1: Basic TTS

```python
import torch
from playdiffusion import PlayDiffusionModel, BigVGANDecoder

# Load models
model = PlayDiffusionModel.load_from_checkpoint("model.pt")
vocoder = BigVGANDecoder.load_from_checkpoint("bigvgan.pt")

# Load speaker
speaker_emb = torch.load("speaker.pt")

# Generate
text = "Welcome to PlayDiffusion, the future of speech synthesis."
tokens = model.generate(text, speaker_emb)
audio = vocoder.decode(tokens)

# Save output
import soundfile as sf
sf.write("output.wav", audio.cpu().numpy(), 22050)
```

### Example 2: Word Replacement

```python
# Original: "Hello world, my name is John"
# Goal: Replace "John" with "Alice"

original_audio = load_audio("original.wav")
tokens = model.encode(original_audio)

# Create mask for "John" (tokens 85-95 in this example)
mask = torch.zeros(len(tokens))
mask[85:95] = 1

# Edit
new_tokens = model.edit(
    original_tokens=tokens,
    mask=mask, 
    text_condition="Alice",
    speaker_embedding=speaker_emb
)

# Output
new_audio = vocoder.decode(new_tokens)
sf.write("edited.wav", new_audio.cpu().numpy(), 22050)
```

### Example 3: Emotion Transfer

```python
# Change emotional tone while preserving content
emotional_speaker = torch.load("happy_speaker.pt")

tokens = model.edit(
    original_tokens=original_tokens,
    mask=full_mask,  # Mask everything for complete resynthesis
    text_condition=original_text,
    speaker_embedding=emotional_speaker  # Different emotional style
)
```

## Troubleshooting

### Common Issues

**Issue: Low audio quality**
- Increase `num_inference_steps` (try 30-50)
- Check speaker embedding quality
- Ensure proper audio preprocessing

**Issue: Artifacts at edit boundaries**
- Adjust mask boundaries to align with phoneme boundaries
- Use gradual mask transitions instead of hard cuts
- Verify text-audio alignment

**Issue: Memory errors**
- Reduce batch size
- Use gradient checkpointing
- Process longer audio in chunks

**Issue: Slow generation**
- Reduce `num_inference_steps` for faster inference
- Use GPU acceleration
- Enable mixed precision training

### Performance Optimization

```python
# Enable mixed precision
model.half()  # Convert to FP16

# Use gradient checkpointing for memory efficiency
model.enable_gradient_checkpointing()

# Batch processing for efficiency
batch_size = 8
texts_batch = texts[:batch_size]
embeddings_batch = [speaker_emb] * batch_size
```

### Debugging Tips

1. **Visualize tokens**: Plot token sequences to understand masking
2. **Audio analysis**: Use spectrograms to identify artifacts
3. **Gradual testing**: Start with simple cases and increase complexity
4. **Speaker consistency**: Verify speaker embeddings are properly extracted

## Model Checkpoints and Weights

### Available Models

- **Base Model**: `playht/PlayDiffusion`
- **BigVGAN Vocoder**: `playht/bigvgan`

### Downloading Weights

```bash
# Using Hugging Face CLI
huggingface-cli download playht/PlayDiffusion model_weights.pt
huggingface-cli download playht/bigvgan pretrained.pt

# Using wget
wget https://huggingface.co/playht/PlayDiffusion/resolve/main/model_weights.pt
wget https://huggingface.co/playht/bigvgan/resolve/main/pretrained.pt
```

## Integration Examples

### FastAPI Server

```python
from fastapi import FastAPI, UploadFile
from playdiffusion import PlayDiffusionModel, BigVGANDecoder
import torch

app = FastAPI()

# Load models on startup
model = PlayDiffusionModel.load_from_checkpoint("model.pt")
vocoder = BigVGANDecoder.load_from_checkpoint("bigvgan.pt")

@app.post("/generate")
async def generate_speech(text: str, speaker_file: UploadFile):
    # Extract speaker embedding
    audio_data = await speaker_file.read()
    speaker_emb = extract_speaker_embedding(audio_data)
    
    # Generate speech
    tokens = model.generate(text, speaker_emb)
    audio = vocoder.decode(tokens)
    
    return {"audio": audio.tolist()}

@app.post("/edit")  
async def edit_speech(
    original_file: UploadFile,
    new_text: str,
    start_time: float,
    end_time: float
):
    # Load and encode original
    original_audio = load_audio_from_upload(original_file)
    tokens = model.encode(original_audio)
    
    # Create time-based mask
    mask = create_time_mask(tokens, start_time, end_time)
    
    # Edit
    edited_tokens = model.edit(tokens, mask, new_text, speaker_emb)
    edited_audio = vocoder.decode(edited_tokens)
    
    return {"edited_audio": edited_audio.tolist()}
```

### Gradio Interface

```python
import gradio as gr

def tts_interface(text, speaker_audio):
    speaker_emb = extract_speaker_embedding(speaker_audio)
    tokens = model.generate(text, speaker_emb)
    audio = vocoder.decode(tokens)
    return (22050, audio.cpu().numpy())

def edit_interface(original_audio, new_text, start_sec, end_sec):
    tokens = model.encode(torch.from_numpy(original_audio[1]))
    mask = create_time_mask(tokens, start_sec, end_sec)
    speaker_emb = extract_speaker_embedding(original_audio[1])
    
    edited_tokens = model.edit(tokens, mask, new_text, speaker_emb)
    edited_audio = vocoder.decode(edited_tokens)
    return (22050, edited_audio.cpu().numpy())

# Create Gradio interface
with gr.Blocks() as demo:
    with gr.Tab("Text-to-Speech"):
        text_input = gr.Textbox(label="Text to synthesize")
        speaker_input = gr.Audio(label="Speaker reference")
        tts_output = gr.Audio(label="Generated speech")
        tts_btn = gr.Button("Generate")
        tts_btn.click(tts_interface, [text_input, speaker_input], tts_output)
    
    with gr.Tab("Speech Editing"):
        orig_audio = gr.Audio(label="Original audio")
        edit_text = gr.Textbox(label="Replacement text")
        start_time = gr.Number(label="Start time (seconds)")
        end_time = gr.Number(label="End time (seconds)")
        edit_output = gr.Audio(label="Edited audio")
        edit_btn = gr.Button("Edit")
        edit_btn.click(edit_interface, 
                      [orig_audio, edit_text, start_time, end_time], 
                      edit_output)

demo.launch()
```

## References

1. **PlayDiffusion Paper**: [Meet PlayDiffusion – our newest voice model for inpainting](https://blog.play.ai/blog/play-diffusion)

2. **MaskGCT**: Yuancheng Wang et al. "Maskgct: Zero-shot text-to-speech with masked generative codec transformer." ICLR 2025.

3. **SoundStorm**: Zalán Borsos et al. "SoundStorm: Efficient parallel audio generation." arXiv 2023.

4. **Masked Audio Generation**: Alon Ziv et al. "Masked audio generation using a single non-autoregressive transformer." arXiv 2024.

5. **Hugging Face Hub**: [playht/PlayDiffusion](https://huggingface.co/playht/PlayDiffusion)

6. **GitHub Repository**: [github.com/playht/PlayDiffusion](https://github.com/playht/PlayDiffusion)

---

*This documentation is based on the open-source PlayDiffusion model released by Play.AI. For the latest updates and community contributions, visit the official repository and Hugging Face model page.* 