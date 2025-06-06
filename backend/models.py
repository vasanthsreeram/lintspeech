"""
ML Models management for LintSpeech
Handles loading and initialization of Chatterbox TTS and PlayDiffusion models
"""

import logging
import torch
from pathlib import Path
from typing import Optional, Tuple
import torchaudio

logger = logging.getLogger(__name__)

class ModelManager:
    """Manages loading and access to ML models"""
    
    def __init__(self):
        self.tts_model = None
        self.pd_model = None
        self.vocoder = None
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        logger.info(f"Using device: {self.device}")
    
    async def load_models(self) -> None:
        """Load all ML models asynchronously"""
        try:
            await self._load_chatterbox()
            await self._load_playdiffusion()
            logger.info("All models loaded successfully")
        except Exception as e:
            logger.error(f"Error loading models: {e}")
            # Continue without models for development
    
    async def _load_chatterbox(self) -> None:
        """Load Chatterbox TTS model"""
        try:
            logger.info("Loading Chatterbox TTS model...")
            # Import here to avoid issues if not installed
            from chatterbox.tts import ChatterboxTTS
            
            self.tts_model = ChatterboxTTS.from_pretrained(device=self.device)
            logger.info("Chatterbox TTS loaded successfully")
            
        except ImportError:
            logger.warning("Chatterbox TTS not available - install from https://github.com/resemble-ai/chatterbox")
        except Exception as e:
            logger.error(f"Failed to load Chatterbox TTS: {e}")
    
    async def _load_playdiffusion(self) -> None:
        """Load PlayDiffusion models"""
        try:
            logger.info("Loading PlayDiffusion models...")
            
            # Check if model files exist
            pd_model_path = Path("/opt/checkpoints/pd/model.pt")
            vocoder_path = Path("/opt/checkpoints/pd/bigvgan.pt")
            
            if pd_model_path.exists() and vocoder_path.exists():
                # Import here to avoid issues if not installed
                from playdiffusion import PlayDiffusionModel, BigVGANDecoder
                
                self.pd_model = PlayDiffusionModel.load_from_checkpoint(str(pd_model_path))
                self.vocoder = BigVGANDecoder.load_from_checkpoint(str(vocoder_path))
                
                # Move to device
                self.pd_model = self.pd_model.to(self.device)
                self.vocoder = self.vocoder.to(self.device)
                
                logger.info("PlayDiffusion models loaded successfully")
            else:
                logger.warning("PlayDiffusion model files not found")
                
        except ImportError:
            logger.warning("PlayDiffusion not available - install from https://github.com/playht/PlayDiffusion")
        except Exception as e:
            logger.error(f"Failed to load PlayDiffusion: {e}")
    
    def is_tts_available(self) -> bool:
        """Check if TTS model is available"""
        return self.tts_model is not None
    
    def is_editing_available(self) -> bool:
        """Check if speech editing models are available"""
        return self.pd_model is not None and self.vocoder is not None
    
    def get_model_status(self) -> dict:
        """Get status of all models"""
        return {
            "tts_model": self.is_tts_available(),
            "pd_model": self.pd_model is not None,
            "vocoder": self.vocoder is not None,
            "device": self.device
        }
    
    async def generate_speech(
        self, 
        text: str, 
        speaker_embedding: Optional[torch.Tensor] = None,
        **kwargs
    ) -> Tuple[torch.Tensor, int]:
        """
        Generate speech using Chatterbox TTS
        
        Args:
            text: Text to synthesize
            speaker_embedding: Optional speaker embedding for voice cloning
            **kwargs: Additional parameters for TTS
            
        Returns:
            Tuple of (waveform, sample_rate)
        """
        if not self.is_tts_available():
            raise RuntimeError("TTS model not available")
        
        try:
            if speaker_embedding is not None:
                # Use voice cloning
                waveform = self.tts_model.generate(
                    text, 
                    audio_prompt_embedding=speaker_embedding,
                    **kwargs
                )
            else:
                # Use default voice
                waveform = self.tts_model.generate(text, **kwargs)
            
            return waveform, self.tts_model.sr
            
        except Exception as e:
            logger.error(f"Speech generation failed: {e}")
            raise
    
    async def edit_speech(
        self,
        original_tokens: torch.Tensor,
        mask: torch.Tensor,
        text_condition: str,
        speaker_embedding: torch.Tensor,
        **kwargs
    ) -> torch.Tensor:
        """
        Edit speech using PlayDiffusion
        
        Args:
            original_tokens: Original audio tokens
            mask: Mask indicating which tokens to edit
            text_condition: New text for masked regions
            speaker_embedding: Speaker embedding
            **kwargs: Additional parameters
            
        Returns:
            Edited audio waveform
        """
        if not self.is_editing_available():
            raise RuntimeError("Speech editing models not available")
        
        try:
            # Generate edited tokens
            edited_tokens = self.pd_model.edit(
                original_tokens=original_tokens,
                mask=mask,
                text_condition=text_condition,
                speaker_embedding=speaker_embedding,
                **kwargs
            )
            
            # Decode to audio
            edited_audio = self.vocoder.decode(edited_tokens)
            return edited_audio
            
        except Exception as e:
            logger.error(f"Speech editing failed: {e}")
            raise
    
    def extract_speaker_embedding(self, audio_path: str) -> torch.Tensor:
        """
        Extract speaker embedding from audio file
        
        Args:
            audio_path: Path to audio file
            
        Returns:
            Speaker embedding tensor
        """
        if not self.is_tts_available():
            # Return dummy embedding for development
            logger.warning("TTS model not available, returning dummy embedding")
            return torch.randn(256)
        
        try:
            # Load audio
            waveform, sample_rate = torchaudio.load(audio_path)
            
            # Resample if necessary
            if sample_rate != self.tts_model.sr:
                resampler = torchaudio.transforms.Resample(sample_rate, self.tts_model.sr)
                waveform = resampler(waveform)
            
            # Extract embedding (this would be model-specific)
            # For now, return a dummy embedding
            embedding = torch.randn(256)
            return embedding
            
        except Exception as e:
            logger.error(f"Speaker embedding extraction failed: {e}")
            # Return dummy embedding as fallback
            return torch.randn(256)

# Global model manager instance
model_manager = ModelManager() 