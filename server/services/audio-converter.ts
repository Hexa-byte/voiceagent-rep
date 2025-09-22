import { createLogger } from "./logger.js";

const logger = createLogger("audio-converter");

export class AudioConverter {
  /**
   * Convert Twilio's PCMU (μ-law) 8kHz audio to OpenAI's PCM16 24kHz format
   * @param pcmuData Base64 encoded PCMU audio data from Twilio
   * @returns Base64 encoded PCM16 audio data for OpenAI
   */
  static twilioToOpenAI(pcmuData: string): string {
    try {
      // Decode base64 to buffer
      const pcmuBuffer = Buffer.from(pcmuData, 'base64');
      
      // Convert μ-law to linear PCM16
      // μ-law is 8-bit samples, PCM16 is 16-bit samples
      const pcm16Buffer = this.muLawToPCM16(pcmuBuffer);
      
      // Resample from 8kHz to 24kHz for OpenAI
      const resampledBuffer = this.resample(pcm16Buffer, 8000, 24000);
      
      // Return as base64
      return resampledBuffer.toString('base64');
    } catch (error) {
      logger.error("Failed to convert Twilio audio to OpenAI format", { 
        error: (error as Error).message 
      });
      return "";
    }
  }

  /**
   * Convert OpenAI's PCM16 24kHz audio to Twilio's PCMU 8kHz format
   * @param pcm16Data Base64 encoded PCM16 audio data from OpenAI
   * @returns Base64 encoded PCMU audio data for Twilio
   */
  static openAIToTwilio(pcm16Data: string): string {
    try {
      // Decode base64 to buffer
      const pcm16Buffer = Buffer.from(pcm16Data, 'base64');
      
      // Resample from 24kHz to 8kHz for Twilio
      const resampledBuffer = this.resample(pcm16Buffer, 24000, 8000);
      
      // Convert PCM16 to μ-law
      const pcmuBuffer = this.pcm16ToMuLaw(resampledBuffer);
      
      // Return as base64
      return pcmuBuffer.toString('base64');
    } catch (error) {
      logger.error("Failed to convert OpenAI audio to Twilio format", { 
        error: (error as Error).message 
      });
      return "";
    }
  }

  /**
   * Convert μ-law encoded audio to linear PCM16
   * @param muLawBuffer Buffer containing μ-law encoded audio
   * @returns Buffer containing PCM16 audio
   */
  private static muLawToPCM16(muLawBuffer: Buffer): Buffer {
    const pcm16Buffer = Buffer.alloc(muLawBuffer.length * 2); // PCM16 is 2 bytes per sample
    
    for (let i = 0; i < muLawBuffer.length; i++) {
      const muLawSample = muLawBuffer[i];
      const pcm16Sample = this.muLawToLinear(muLawSample);
      pcm16Buffer.writeInt16LE(pcm16Sample, i * 2);
    }
    
    return pcm16Buffer;
  }

  /**
   * Convert linear PCM16 audio to μ-law
   * @param pcm16Buffer Buffer containing PCM16 audio
   * @returns Buffer containing μ-law encoded audio
   */
  private static pcm16ToMuLaw(pcm16Buffer: Buffer): Buffer {
    const muLawBuffer = Buffer.alloc(pcm16Buffer.length / 2); // μ-law is 1 byte per sample
    
    for (let i = 0; i < pcm16Buffer.length; i += 2) {
      const pcm16Sample = pcm16Buffer.readInt16LE(i);
      const muLawSample = this.linearToMuLaw(pcm16Sample);
      muLawBuffer[i / 2] = muLawSample;
    }
    
    return muLawBuffer;
  }

  /**
   * Simple resampling using linear interpolation
   * @param inputBuffer Input audio buffer
   * @param inputRate Input sample rate
   * @param outputRate Output sample rate
   * @returns Resampled audio buffer
   */
  private static resample(inputBuffer: Buffer, inputRate: number, outputRate: number): Buffer {
    if (inputRate === outputRate) {
      return inputBuffer;
    }

    const ratio = outputRate / inputRate;
    const inputSamples = inputBuffer.length / 2; // Assuming 16-bit samples
    const outputSamples = Math.floor(inputSamples * ratio);
    const outputBuffer = Buffer.alloc(outputSamples * 2);

    for (let i = 0; i < outputSamples; i++) {
      const inputIndex = i / ratio;
      const inputIndexFloor = Math.floor(inputIndex);
      const inputIndexCeil = Math.min(inputIndexFloor + 1, inputSamples - 1);
      
      const sample1 = inputBuffer.readInt16LE(inputIndexFloor * 2);
      const sample2 = inputBuffer.readInt16LE(inputIndexCeil * 2);
      
      // Linear interpolation
      const fraction = inputIndex - inputIndexFloor;
      const interpolatedSample = Math.round(sample1 + (sample2 - sample1) * fraction);
      
      outputBuffer.writeInt16LE(interpolatedSample, i * 2);
    }

    return outputBuffer;
  }

  /**
   * Convert μ-law sample to linear PCM16 sample
   * @param muLawSample μ-law encoded sample (0-255)
   * @returns Linear PCM16 sample (-32768 to 32767)
   */
  private static muLawToLinear(muLawSample: number): number {
    // μ-law decompression table
    const muLawTable = [
      -32124, -31100, -30076, -29052, -28028, -27004, -25980, -24956,
      -23932, -22908, -21884, -20860, -19836, -18812, -17788, -16764,
      -15996, -15484, -14972, -14460, -13948, -13436, -12924, -12412,
      -11900, -11388, -10876, -10364, -9852, -9340, -8828, -8316,
      -7932, -7676, -7420, -7164, -6908, -6652, -6396, -6140,
      -5884, -5628, -5372, -5116, -4860, -4604, -4348, -4092,
      -3900, -3772, -3644, -3516, -3388, -3260, -3132, -3004,
      -2876, -2748, -2620, -2492, -2364, -2236, -2108, -1980,
      -1884, -1820, -1756, -1692, -1628, -1564, -1500, -1436,
      -1372, -1308, -1244, -1180, -1116, -1052, -988, -924,
      -876, -844, -812, -780, -748, -716, -684, -652,
      -620, -588, -556, -524, -492, -460, -428, -396,
      -372, -356, -340, -324, -308, -292, -276, -260,
      -244, -228, -212, -196, -180, -164, -148, -132,
      -120, -112, -104, -96, -88, -80, -72, -64,
      -56, -48, -40, -32, -24, -16, -8, 0,
      32124, 31100, 30076, 29052, 28028, 27004, 25980, 24956,
      23932, 22908, 21884, 20860, 19836, 18812, 17788, 16764,
      15996, 15484, 14972, 14460, 13948, 13436, 12924, 12412,
      11900, 11388, 10876, 10364, 9852, 9340, 8828, 8316,
      7932, 7676, 7420, 7164, 6908, 6652, 6396, 6140,
      5884, 5628, 5372, 5116, 4860, 4604, 4348, 4092,
      3900, 3772, 3644, 3516, 3388, 3260, 3132, 3004,
      2876, 2748, 2620, 2492, 2364, 2236, 2108, 1980,
      1884, 1820, 1756, 1692, 1628, 1564, 1500, 1436,
      1372, 1308, 1244, 1180, 1116, 1052, 988, 924,
      876, 844, 812, 780, 748, 716, 684, 652,
      620, 588, 556, 524, 492, 460, 428, 396,
      372, 356, 340, 324, 308, 292, 276, 260,
      244, 228, 212, 196, 180, 164, 148, 132,
      120, 112, 104, 96, 88, 80, 72, 64,
      56, 48, 40, 32, 24, 16, 8, 0
    ];

    return muLawTable[muLawSample];
  }

  /**
   * Convert linear PCM16 sample to μ-law sample
   * @param linearSample Linear PCM16 sample (-32768 to 32767)
   * @returns μ-law encoded sample (0-255)
   */
  private static linearToMuLaw(linearSample: number): number {
    const BIAS = 0x84;
    const CLIP = 0x7F7F;

    let sample = linearSample;
    let sign = 0;

    if (sample < 0) {
      sample = -sample;
      sign = 0x80;
    }

    if (sample > CLIP) {
      sample = CLIP;
    }

    sample += BIAS;

    let exponent = 7;
    let expMask = 0x4000;
    for (let i = 0; i < 8; i++) {
      if ((sample & expMask) !== 0) break;
      exponent--;
      expMask >>= 1;
    }

    const mantissa = (sample >> (exponent + 3)) & 0x0F;
    const muLawByte = ~(sign | (exponent << 4) | mantissa);

    return muLawByte & 0xFF;
  }

  /**
   * Create 20ms audio frame for Twilio (160 bytes at 8kHz PCMU)
   * @param audioBuffer Full PCMU audio buffer
   * @param frameIndex Frame index (0, 1, 2, ...)
   * @returns 20ms frame buffer or null if no more frames
   */
  static createTwilioFrame(audioBuffer: Buffer, frameIndex: number): Buffer | null {
    const samplesPerFrame = 160; // 20ms at 8kHz
    const bytesPerFrame = samplesPerFrame; // PCMU is 8-bit (1 byte per sample)
    const startByte = frameIndex * bytesPerFrame;

    if (startByte >= audioBuffer.length) {
      return null; // No more frames
    }

    const endByte = Math.min(startByte + bytesPerFrame, audioBuffer.length);
    return audioBuffer.subarray(startByte, endByte);
  }
}