import { createManagedObjectURL } from './memoryUtils';

/**
 * Generates an in-browser sample MP4/WebM video (1280x720, 12 seconds)
 * with animated speaker face, motion elements, timestamps and synth audio
 */
export async function createDemoVideoBlob(): Promise<{ blob: Blob; url: string; file: File }> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  const duration = 10; // 10 seconds
  const fps = 30;
  const totalFrames = duration * fps;

  // Setup Web Audio synth for voice-like tones
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, audioCtx.currentTime);

  // Play a pleasant melodic sequence
  for (let t = 0; t < duration; t += 0.8) {
    const freq = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25][Math.floor((t * 2) % 6)];
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime + t);
  }

  gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
  osc.connect(gain);
  gain.connect(dest);
  osc.start();

  const canvasStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mimeType = MediaRecorder.isTypeSupported('video/mp4')
    ? 'video/mp4'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const recordingPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      osc.stop();
      audioCtx.close();
      const blob = new Blob(chunks, { type: mimeType });
      resolve(blob);
    };
  });

  recorder.start();

  // Render frames into canvas
  for (let frame = 0; frame < totalFrames; frame++) {
    const time = frame / fps;
    renderDemoFrame(ctx, canvas.width, canvas.height, time, duration);
    // Give time slice to encoder
    await new Promise((r) => setTimeout(r, 1000 / fps / 2));
  }

  recorder.stop();
  const blob = await recordingPromise;
  const fileName = 'clipforge_demo_presentation.mp4';
  const file = new File([blob], fileName, { type: mimeType });
  const url = createManagedObjectURL(blob);

  return { blob, url, file };
}

function renderDemoFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  totalDuration: number
) {
  // 1. Sleek studio background
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#0f172a');
  bgGrad.addColorStop(0.5, '#1e1b4b');
  bgGrad.addColorStop(1, '#09090b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Background subtle grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // 2. Moving subject (Speaker Podcast Head / Face)
  // Person moves smoothly around center to test face tracking & crop
  const speakerCenterX = w * 0.5 + Math.sin(time * 0.8) * 160;
  const speakerCenterY = h * 0.48 + Math.cos(time * 1.2) * 20;

  // Glowing backdrop behind speaker
  const glowGrad = ctx.createRadialGradient(speakerCenterX, speakerCenterY, 40, speakerCenterX, speakerCenterY, 260);
  glowGrad.addColorStop(0, 'rgba(147, 51, 234, 0.35)');
  glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(speakerCenterX, speakerCenterY, 260, 0, Math.PI * 2);
  ctx.fill();

  // Draw stylized presenter head (Face)
  // Head
  ctx.fillStyle = '#ffdfba';
  ctx.beginPath();
  ctx.ellipse(speakerCenterX, speakerCenterY, 80, 105, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#27272a';
  ctx.stroke();

  // Hair
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.arc(speakerCenterX, speakerCenterY - 35, 84, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyes (blinking periodically)
  const isBlink = (Math.floor(time * 3) % 8 === 0);
  ctx.fillStyle = '#0f172a';
  if (isBlink) {
    ctx.fillRect(speakerCenterX - 35, speakerCenterY - 10, 20, 3);
    ctx.fillRect(speakerCenterX + 15, speakerCenterY - 10, 20, 3);
  } else {
    ctx.beginPath();
    ctx.arc(speakerCenterX - 25, speakerCenterY - 10, 8, 0, Math.PI * 2);
    ctx.arc(speakerCenterX + 25, speakerCenterY - 10, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smile / Talking mouth (animated width/height based on time)
  const mouthOpen = 4 + Math.abs(Math.sin(time * 8)) * 14;
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.ellipse(speakerCenterX, speakerCenterY + 45, 20, mouthOpen, 0, 0, Math.PI * 2);
  ctx.fill();

  // Presenter label
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Alex Rivera • AI Keynote Speaker', speakerCenterX, speakerCenterY + 160);

  // 3. Side graphics (to demonstrate landscape 16:9 context vs 9:16 vertical crop)
  // Left side stat card
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.beginPath();
  ctx.roundRect(60, 200, 260, 300, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#a855f7';
  ctx.font = 'bold 16px -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ENGAGEMENT METRICS', 85, 240);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px -apple-system, sans-serif';
  ctx.fillText('+480%', 85, 300);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px -apple-system, sans-serif';
  ctx.fillText('Short-form reach vs landscape', 85, 340);
  ctx.fillText('ClipForge Auto-Reframing', 85, 370);

  // Right side quote card
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.roundRect(w - 320, 200, 260, 300, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 16px -apple-system, sans-serif';
  ctx.fillText('SMART HIGHLIGHT', w - 295, 240);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '16px -apple-system, sans-serif';
  ctx.fillText('"Vertical video is the', w - 295, 280);
  ctx.fillText('fastest growing format', w - 295, 305);
  ctx.fillText('for audience discovery."', w - 295, 330);

  // 4. Lower Third Bar & Timestamps
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(0, h - 70, w, 70);

  // ClipForge Logo Pill
  ctx.fillStyle = '#9333ea';
  ctx.beginPath();
  ctx.roundRect(40, h - 55, 140, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚡ ClipForge', 110, h - 30);

  // Time & Progress text
  ctx.fillStyle = '#f1f5f9';
  ctx.textAlign = 'right';
  ctx.font = 'bold 18px monospace';
  const timeStr = `${time.toFixed(2)}s / ${totalDuration.toFixed(0)}s`;
  ctx.fillText(timeStr, w - 40, h - 30);

  // Progress line
  ctx.fillStyle = '#a855f7';
  ctx.fillRect(0, h - 4, (time / totalDuration) * w, 4);
}
