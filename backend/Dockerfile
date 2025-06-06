FROM nvidia/cuda:12.4.0-runtime-ubuntu22.04

# System dependencies
RUN apt-get update && apt-get install -y \
    git \
    python3.10 \
    python3-pip \
    python3.10-venv \
    ffmpeg \
    libsndfile1 \
    wget \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Upgrade pip
RUN python3 -m pip install --upgrade pip

# Set working directory
WORKDIR /app

# Copy backend requirements
COPY requirements.txt .

# Install Python dependencies
RUN pip install -r requirements.txt

# Create directories for models and checkpoints
RUN mkdir -p /opt/checkpoints/chatterbox \
    && mkdir -p /opt/checkpoints/pd \
    && mkdir -p /data/profiles \
    && mkdir -p /data/audio

# Clone and install Chatterbox TTS
RUN git clone https://github.com/resemble-ai/chatterbox.git /opt/chatterbox \
    && cd /opt/chatterbox \
    && pip install -e .

# Clone and install PlayDiffusion
RUN git clone https://github.com/playht/PlayDiffusion.git /opt/PlayDiffusion \
    && cd /opt/PlayDiffusion \
    && pip install -r requirements.txt

# Download PlayDiffusion model weights
RUN wget -q --no-check-certificate \
    https://huggingface.co/playht/PlayDiffusion/resolve/main/model_weights.pt \
    -O /opt/checkpoints/pd/model.pt \
    || echo "Warning: Could not download PlayDiffusion model weights"

RUN wget -q --no-check-certificate \
    https://huggingface.co/playht/bigvgan/resolve/main/pretrained.pt \
    -O /opt/checkpoints/pd/bigvgan.pt \
    || echo "Warning: Could not download BigVGAN weights"

# Copy application code
COPY main.py .

# Set Python path to include the ML libraries
ENV PYTHONPATH="/opt/chatterbox:/opt/PlayDiffusion"

# Create non-root user
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app /data /opt
USER appuser

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Run the application
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"] 